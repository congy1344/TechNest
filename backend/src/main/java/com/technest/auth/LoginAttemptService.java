package com.technest.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

import com.technest.common.ApiException;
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
 * Giới hạn số lần đăng nhập thất bại theo email và IP bằng Redis Lua phân tán,
 * tự động fallback về bộ nhớ cục bộ nếu Redis tạm thời gián đoạn.
 */
@Service
public class LoginAttemptService {

	private static final Logger log = LoggerFactory.getLogger(LoginAttemptService.class);
	private static final int MAX_FAILURES = 5;
	private static final Duration WINDOW = Duration.ofMinutes(15);

	private final StringRedisTemplate redis;
	private final Clock clock;
	private final boolean redisEnabled;
	private final DefaultRedisScript<Long> incrementScript;
	private final ConcurrentHashMap<String, Attempts> attempts = new ConcurrentHashMap<>();

	public LoginAttemptService(StringRedisTemplate redis, Clock clock,
			@Value("${app.auth.redis-rate-limit.enabled:true}") boolean redisEnabled) {
		this.redis = redis;
		this.clock = clock;
		this.redisEnabled = redisEnabled;
		this.incrementScript = new DefaultRedisScript<>();
		this.incrementScript.setLocation(new ClassPathResource("redis/rate_limit_increment.lua"));
		this.incrementScript.setResultType(Long.class);
	}

	public void check(String key) {
		if (redisEnabled) {
			try {
				String rawCount = redis.opsForValue().get(redisKey(key));
				if (rawCount != null && Long.parseLong(rawCount) >= MAX_FAILURES) {
					throw tooManyRequests();
				}
				return;
			}
			catch (DataAccessException ex) {
				log.warn("Redis unavailable during login rate-limit check, falling back to in-memory state", ex);
			}
		}
		checkInMemory(key);
	}

	public void onFailure(String key) {
		if (redisEnabled) {
			try {
				redis.execute(incrementScript, List.of(redisKey(key)), String.valueOf(WINDOW.toMillis()));
				return;
			}
			catch (DataAccessException ex) {
				log.warn("Redis unavailable during login rate-limit increment, falling back to in-memory state", ex);
			}
		}
		onFailureInMemory(key);
	}

	public void onSuccess(String key) {
		if (redisEnabled) {
			try {
				redis.delete(redisKey(key));
			}
			catch (DataAccessException ex) {
				log.warn("Redis unavailable during login rate-limit reset", ex);
			}
		}
		attempts.remove(key);
	}

	private void checkInMemory(String key) {
		Instant now = clock.instant();
		Attempts current = attempts.computeIfPresent(key,
				(ignored, value) -> now.isBefore(value.expiresAt()) ? value : null);
		if (current != null && current.failures() >= MAX_FAILURES) {
			throw tooManyRequests();
		}
	}

	private void onFailureInMemory(String key) {
		Instant now = clock.instant();
		attempts.compute(key, (ignored, current) -> current == null || !now.isBefore(current.expiresAt())
				? new Attempts(1, now.plus(WINDOW))
				: new Attempts(Math.min(current.failures() + 1, MAX_FAILURES), current.expiresAt()));
	}

	private ApiException tooManyRequests() {
		return new ApiException(HttpStatus.TOO_MANY_REQUESTS,
				"Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.");
	}

	static String redisKey(String key) {
		return "technest:auth:login-fail:" + key;
	}

	private record Attempts(int failures, Instant expiresAt) {
	}

}
