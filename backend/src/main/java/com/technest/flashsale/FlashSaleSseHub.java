package com.technest.flashsale;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.technest.flashsale.FlashSaleDtos.FlashSale;
import com.technest.flashsale.FlashSaleDtos.FlashSaleStockEvent;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Trung tâm phát sự kiện Server-Sent Events (SSE) cập nhật số suất flash sale theo thời gian thực.
 * Lưu danh sách kết nối mở và phát bất đồng bộ sau khi giao dịch DB đã commit.
 */
@Service
public class FlashSaleSseHub {

	private final Set<SseEmitter> emitters = ConcurrentHashMap.newKeySet();
	private final ExecutorService broadcaster = Executors.newSingleThreadExecutor(runnable -> {
		Thread thread = new Thread(runnable, "flash-sale-sse");
		thread.setDaemon(true);
		return thread;
	});
	private final MeterRegistry meterRegistry;
	private final long timeoutMs;

	public FlashSaleSseHub(MeterRegistry meterRegistry,
			@Value("${app.flash-sale.sse.timeout-ms:300000}") long timeoutMs) {
		this.meterRegistry = meterRegistry;
		this.timeoutMs = timeoutMs;
		meterRegistry.gauge("technest.flash_sale.sse.connections", emitters, Set::size);
	}

	public boolean hasSubscribers() {
		return !emitters.isEmpty();
	}

	public SseEmitter subscribe(List<FlashSale> initialSnapshot) {
		SseEmitter emitter = new SseEmitter(timeoutMs);
		emitter.onCompletion(() -> emitters.remove(emitter));
		emitter.onTimeout(() -> {
			emitters.remove(emitter);
			emitter.complete();
		});
		emitter.onError(ex -> emitters.remove(emitter));
		emitters.add(emitter);
		try {
			emitter.send(SseEmitter.event().name("snapshot").data(initialSnapshot, MediaType.APPLICATION_JSON));
		}
		catch (IOException | IllegalStateException ex) {
			emitters.remove(emitter);
			emitter.complete();
		}
		return emitter;
	}

	public void publishStockUpdate(long itemId, int sold, int quota) {
		if (emitters.isEmpty()) {
			return;
		}
		FlashSaleStockEvent event = new FlashSaleStockEvent(itemId, sold, quota, Math.max(0, quota - sold));
		broadcaster.submit(() -> {
			for (SseEmitter emitter : emitters) {
				try {
					emitter.send(SseEmitter.event().name("stock_update").data(event, MediaType.APPLICATION_JSON));
				}
				catch (IOException | IllegalStateException ex) {
					emitters.remove(emitter);
					emitter.complete();
				}
			}
			meterRegistry.counter("technest.flash_sale.sse.events", "type", "stock_update").increment();
		});
	}

	public void publishSnapshot(List<FlashSale> snapshot) {
		if (emitters.isEmpty()) {
			return;
		}
		broadcaster.submit(() -> {
			for (SseEmitter emitter : emitters) {
				try {
					emitter.send(SseEmitter.event().name("snapshot").data(snapshot, MediaType.APPLICATION_JSON));
				}
				catch (IOException | IllegalStateException ex) {
					emitters.remove(emitter);
					emitter.complete();
				}
			}
			meterRegistry.counter("technest.flash_sale.sse.events", "type", "snapshot").increment();
		});
	}

	@Scheduled(fixedDelay = 25_000L)
	public void heartbeat() {
		if (emitters.isEmpty()) {
			return;
		}
		broadcaster.submit(() -> {
			for (SseEmitter emitter : emitters) {
				try {
					emitter.send(SseEmitter.event().comment("keepalive"));
				}
				catch (IOException | IllegalStateException ex) {
					emitters.remove(emitter);
					emitter.complete();
				}
			}
		});
	}

	@EventListener(ContextClosedEvent.class)
	public void completeAllEmitters() {
		for (SseEmitter emitter : emitters) {
			try {
				emitter.complete();
			}
			catch (RuntimeException ignored) {
			}
		}
		emitters.clear();
	}

	@PreDestroy
	public void shutdown() {
		completeAllEmitters();
		broadcaster.shutdownNow();
	}

}
