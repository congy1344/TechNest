package com.technest.order;

import java.time.Instant;
import java.util.UUID;

import com.technest.common.ApiException;
import com.technest.user.Role;
import com.technest.user.User;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderStatusTest {

	@Test
	void allowedTransitions() {
		OrderStatus[] statuses = {OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, OrderStatus.CONFIRMED,
				OrderStatus.SHIPPING, OrderStatus.DELIVERED, OrderStatus.CANCELLED};
		boolean[][] allowed = {
				{false, true, false, false, false, true},
				{false, false, false, true, false, false},
				{false, false, false, true, false, true},
				{false, false, false, false, true, false},
				{false, false, false, false, false, false},
				{false, false, false, false, false, false}
		};
		for (int from = 0; from < statuses.length; from++) {
			for (int to = 0; to < statuses.length; to++) {
				assertThat(statuses[from].canTransitionTo(statuses[to]))
						.as("%s -> %s", statuses[from], statuses[to]).isEqualTo(allowed[from][to]);
			}
		}
	}

	@Test
	void customerCancellableOnlyBeforeShippingAndUnpaid() {
		assertThat(OrderStatus.PENDING_PAYMENT.customerCancellable()).isTrue();
		assertThat(OrderStatus.CONFIRMED.customerCancellable()).isTrue();
		assertThat(OrderStatus.PAID.customerCancellable()).isFalse();
		assertThat(OrderStatus.SHIPPING.customerCancellable()).isFalse();
		assertThat(OrderStatus.DELIVERED.customerCancellable()).isFalse();
		assertThat(OrderStatus.CANCELLED.customerCancellable()).isFalse();
	}

	@Test
	void transitionSetsTimestamp() {
		Instant now = Instant.parse("2026-11-11T03:00:00Z");
		Order shipping = order(OrderStatus.CONFIRMED);
		shipping.transitionTo(OrderStatus.SHIPPING, now);
		assertThat(shipping.getStatus()).isEqualTo(OrderStatus.SHIPPING);
		assertThat(shipping.getShippedAt()).isEqualTo(now);
		assertThat(shipping.getPaidAt()).isNull();
		assertThat(shipping.getDeliveredAt()).isNull();
		assertThat(shipping.getCancelledAt()).isNull();

		shipping.transitionTo(OrderStatus.DELIVERED, now.plusSeconds(60));
		assertThat(shipping.getStatus()).isEqualTo(OrderStatus.DELIVERED);
		assertThat(shipping.getDeliveredAt()).isEqualTo(now.plusSeconds(60));
		assertThat(shipping.getShippedAt()).isEqualTo(now);

		Order cancelled = order(OrderStatus.CONFIRMED);
		cancelled.transitionTo(OrderStatus.CANCELLED, now);
		assertThat(cancelled.getStatus()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(cancelled.getCancelledAt()).isEqualTo(now);
		assertThat(cancelled.getShippedAt()).isNull();
		assertThat(cancelled.getDeliveredAt()).isNull();
		assertThat(cancelled.getPaidAt()).isNull();

		Order paid = order(OrderStatus.PENDING_PAYMENT);
		paid.markPaid("123456789", now);
		assertThat(paid.getStatus()).isEqualTo(OrderStatus.PAID);
		assertThat(paid.getPaidAt()).isEqualTo(now);
		assertThat(paid.getPaymentTransactionNo()).isEqualTo("123456789");
		assertThatThrownBy(() -> paid.markPaid("987654321", now.plusSeconds(60)))
				.isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.getStatus().value()).isEqualTo(409));
		assertThat(paid.getPaymentTransactionNo()).isEqualTo("123456789");
		assertThat(paid.getPaidAt()).isEqualTo(now);
	}

	@Test
	void invalidTransitionThrows409() {
		Order order = order(OrderStatus.CONFIRMED);
		Instant shippedAt = Instant.parse("2026-11-11T03:00:00Z");
		Instant deliveredAt = shippedAt.plusSeconds(60);
		order.transitionTo(OrderStatus.SHIPPING, shippedAt);
		order.transitionTo(OrderStatus.DELIVERED, deliveredAt);

		assertThatThrownBy(() -> order.transitionTo(OrderStatus.CANCELLED, deliveredAt.plusSeconds(60)))
				.isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.getStatus().value()).isEqualTo(409))
				.hasMessage("Không thể chuyển đơn hàng sang trạng thái này");
		assertThat(order.getStatus()).isEqualTo(OrderStatus.DELIVERED);
		assertThat(order.getShippedAt()).isEqualTo(shippedAt);
		assertThat(order.getDeliveredAt()).isEqualTo(deliveredAt);
		assertThat(order.getCancelledAt()).isNull();
	}

	private Order order(OrderStatus status) {
		User user = new User("customer@example.com", "Khách hàng", "password-hash", Role.CUSTOMER);
		return new Order("TN23456789", user, status, PaymentMethod.COD, 100_000, 30_000,
				"Nguyễn Văn An", "0912345678", "Hà Nội", "Ba Đình", "12 Nguyễn Thái Học", null,
				UUID.randomUUID(), Instant.parse("2026-11-11T02:00:00Z"), null);
	}

}
