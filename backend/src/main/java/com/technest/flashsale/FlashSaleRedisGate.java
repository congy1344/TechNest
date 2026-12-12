package com.technest.flashsale;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import com.technest.common.ApiException;
import com.technest.flashsale.FlashSaleService.GateSeed;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Cổng kiểm soát tranh mua flash sale bằng Redis Lua nguyên tử.
 * Chặn yêu cầu vượt hạn mức hoặc hết suất trước khi mở transaction PostgreSQL.
 */
@Service
public class FlashSaleRedisGate {

	private static final Logger log = LoggerFactory.getLogger(FlashSaleRedisGate.class);
	private static final long REQ_TTL_SECONDS = 86_400L;
	private static final long MIN_META_TTL_SECONDS = 60L;
	private static final long META_TTL_BUFFER_SECONDS = 600L;

	private final StringRedisTemplate redis;
	private final FlashSaleService flashSales;
	private final Clock clock;
	private final MeterRegistry meterRegistry;
	private final boolean enabled;
	private final DefaultRedisScript<Long> seedScript;
	@SuppressWarnings("rawtypes")
	private final DefaultRedisScript<List> reserveScript;
	private final DefaultRedisScript<Long> releaseScript;
	private final ConcurrentHashMap<Long, Object> seedLocks = new ConcurrentHashMap<>();

	public FlashSaleRedisGate(StringRedisTemplate redis, FlashSaleService flashSales, Clock clock,
			MeterRegistry meterRegistry,
			@Value("${app.flash-sale.redis-gate.enabled:true}") boolean enabled) {
		this.redis = redis;
		this.flashSales = flashSales;
		this.clock = clock;
		this.meterRegistry = meterRegistry;
		this.enabled = enabled;
		this.seedScript = script("redis/flash_sale_seed.lua", Long.class);
		this.reserveScript = script("redis/flash_sale_reserve.lua", List.class);
		this.releaseScript = script("redis/flash_sale_release.lua", Long.class);
	}

	public ReserveOutcome tryReserve(long itemId, long userId, int quantity, UUID clientRequestId) {
		if (!enabled) {
			recordDecision("bypassed");
			return ReserveOutcome.BYPASSED;
		}
		try {
			Instant now = clock.instant();
			List<?> result = executeReserve(itemId, userId, quantity, clientRequestId, now);
			long code = result == null || result.isEmpty() ? Long.MIN_VALUE : toLong(result.getFirst());
			if (code == -1L) {
				ensureSeeded(itemId, now);
				now = clock.instant();
				result = executeReserve(itemId, userId, quantity, clientRequestId, now);
				code = result == null || result.isEmpty() ? Long.MIN_VALUE : toLong(result.getFirst());
			}
			long perUserLimit = result != null && result.size() > 1 ? toLong(result.get(1)) : 0L;
			return switch ((int) code) {
				case 1 -> {
					recordDecision("reserved");
					yield ReserveOutcome.RESERVED;
				}
				case 2 -> {
					recordDecision("replay");
					yield ReserveOutcome.REPLAY;
				}
				case -2 -> {
					recordDecision("rejected_limit");
					throw new ApiException(HttpStatus.CONFLICT,
							"Bạn chỉ được mua tối đa " + perUserLimit + " sản phẩm trong flash sale này");
				}
				case -3 -> {
					recordDecision("rejected_quota");
					throw new ApiException(HttpStatus.CONFLICT, "Đã hết suất flash sale");
				}
				case -4 -> {
					recordDecision("rejected_window");
					throw new ApiException(HttpStatus.CONFLICT, "Flash sale chưa bắt đầu hoặc đã kết thúc");
				}
				case -5 -> {
					recordDecision("rejected_stock");
					throw new ApiException(HttpStatus.CONFLICT, "Sản phẩm đã hết hàng");
				}
				default -> {
					log.warn("Unexpected flash sale Redis Lua result {} for item {}, falling back to PostgreSQL",
							code, itemId);
					recordDecision("bypassed");
					yield ReserveOutcome.BYPASSED;
				}
			};
		}
		catch (DataAccessException ex) {
			// Fallback về PostgreSQL làm nguồn chân lý khi Redis tạm thời không khả dụng.
			log.warn("Redis unavailable in flash sale gate for item {}, falling back to PostgreSQL", itemId, ex);
			recordDecision("fallback_error");
			return ReserveOutcome.BYPASSED;
		}
	}

	private void recordDecision(String outcome) {
		meterRegistry.counter("technest.flash_sale.gate.decisions", "outcome", outcome).increment();
	}

	public void releaseOnRollback(long itemId, long userId, int quantity, UUID clientRequestId,
			boolean deleteRequestKey) {
		if (!enabled) {
			return;
		}
		try {
			redis.execute(releaseScript,
					List.of(metaKey(itemId), usersKey(itemId), reqKey(userId, clientRequestId)),
					String.valueOf(userId),
					String.valueOf(quantity),
					deleteRequestKey ? "1" : "0");
		}
		catch (DataAccessException ex) {
			log.warn("Failed to release Redis flash sale reservation on rollback for item {}", itemId, ex);
		}
	}

	public void releaseOnCancel(long itemId, long userId, int quantity) {
		if (!enabled) {
			return;
		}
		try {
			redis.execute(releaseScript,
					List.of(metaKey(itemId), usersKey(itemId), ""),
					String.valueOf(userId),
					String.valueOf(quantity),
					"0");
		}
		catch (DataAccessException ex) {
			log.warn("Failed to restore Redis flash sale counters on cancel for item {}", itemId, ex);
		}
	}

	public void evictVariant(long variantId) {
		if (!enabled) {
			return;
		}
		try {
			String variantKey = variantItemsKey(variantId);
			Set<String> itemIds = redis.opsForSet().members(variantKey);
			if (itemIds != null && !itemIds.isEmpty()) {
				List<String> keysToDelete = new ArrayList<>(itemIds.size() * 2 + 1);
				for (String rawId : itemIds) {
					long itemId = Long.parseLong(rawId);
					keysToDelete.add(metaKey(itemId));
					keysToDelete.add(usersKey(itemId));
				}
				keysToDelete.add(variantKey);
				redis.delete(keysToDelete);
			}
			else {
				redis.delete(variantKey);
			}
		}
		catch (DataAccessException ex) {
			log.warn("Failed to evict Redis flash sale cache for variant {}", variantId, ex);
		}
	}

	private List<?> executeReserve(long itemId, long userId, int quantity, UUID clientRequestId, Instant now) {
		return redis.execute(reserveScript,
				List.of(metaKey(itemId), usersKey(itemId), reqKey(userId, clientRequestId)),
				String.valueOf(userId),
				String.valueOf(quantity),
				String.valueOf(now.toEpochMilli()),
				String.valueOf(REQ_TTL_SECONDS));
	}

	private void ensureSeeded(long itemId, Instant now) {
		Object lock = seedLocks.computeIfAbsent(itemId, ignored -> new Object());
		synchronized (lock) {
			if (Boolean.TRUE.equals(redis.hasKey(metaKey(itemId)))) {
				return;
			}
			GateSeed seed = flashSales.loadGateSeed(itemId, now);
			long ttlSeconds = Math.max(MIN_META_TTL_SECONDS,
					Duration.between(now, seed.endsAt()).getSeconds() + META_TTL_BUFFER_SECONDS);
			List<String> args = new ArrayList<>(7 + seed.userUsages().size() * 2);
			args.add(String.valueOf(seed.quotaRemaining()));
			args.add(String.valueOf(seed.stockRemaining()));
			args.add(String.valueOf(seed.perUserLimit()));
			args.add(String.valueOf(seed.startsAt().toEpochMilli()));
			args.add(String.valueOf(seed.endsAt().toEpochMilli()));
			args.add(String.valueOf(ttlSeconds));
			args.add(String.valueOf(seed.itemId()));
			for (Map.Entry<Long, Integer> entry : seed.userUsages().entrySet()) {
				args.add(String.valueOf(entry.getKey()));
				args.add(String.valueOf(entry.getValue()));
			}
			redis.execute(seedScript,
					List.of(metaKey(itemId), usersKey(itemId), variantItemsKey(seed.variantId())),
					args.toArray());
		}
	}

	private static <T> DefaultRedisScript<T> script(String path, Class<T> resultType) {
		DefaultRedisScript<T> script = new DefaultRedisScript<>();
		script.setLocation(new ClassPathResource(path));
		script.setResultType(resultType);
		return script;
	}

	private static long toLong(Object value) {
		if (value instanceof Number number) {
			return number.longValue();
		}
		return Long.parseLong(String.valueOf(value));
	}

	static String metaKey(long itemId) {
		return "technest:fs:item:" + itemId + ":meta";
	}

	static String usersKey(long itemId) {
		return "technest:fs:item:" + itemId + ":users";
	}

	static String variantItemsKey(long variantId) {
		return "technest:fs:variant:" + variantId + ":items";
	}

	static String reqKey(long userId, UUID clientRequestId) {
		return "technest:fs:req:" + userId + ":" + clientRequestId;
	}

	public enum ReserveOutcome {
		RESERVED, REPLAY, BYPASSED
	}

}
