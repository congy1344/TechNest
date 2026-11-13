package com.technest.order;

import java.time.Clock;
import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.vnpay.expiry-job.enabled", havingValue = "true", matchIfMissing = true)
public class OrderExpiryJob {

	private static final Logger log = LoggerFactory.getLogger(OrderExpiryJob.class);

	private final OrderService orders;
	private final Clock clock;

	public OrderExpiryJob(OrderService orders, Clock clock) {
		this.orders = orders;
		this.clock = clock;
	}

	@Scheduled(fixedDelayString = "PT60S")
	public void run() {
		int cancelled = orders.cancelExpired(clock.instant().minus(Duration.ofMinutes(5)));
		if (cancelled > 0) {
			log.info("Cancelled {} orders with expired payments", cancelled);
		}
	}

}
