package com.technest.order;

public enum OrderStatus {
	PENDING_PAYMENT, PAID, CONFIRMED, SHIPPING, DELIVERED, CANCELLED;

	public boolean canTransitionTo(OrderStatus target) {
		return switch (this) {
			case PENDING_PAYMENT -> target == PAID || target == CANCELLED;
			case PAID -> target == SHIPPING;
			case CONFIRMED -> target == SHIPPING || target == CANCELLED;
			case SHIPPING -> target == DELIVERED;
			case DELIVERED, CANCELLED -> false;
		};
	}

	public boolean customerCancellable() {
		return this == CONFIRMED || this == PENDING_PAYMENT;
	}

}
