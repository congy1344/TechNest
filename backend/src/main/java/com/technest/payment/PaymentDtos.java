package com.technest.payment;

import com.fasterxml.jackson.annotation.JsonProperty;

public final class PaymentDtos {

	private PaymentDtos() {
	}

	public record PaymentUrl(String paymentUrl) {
	}

	public record IpnResponse(@JsonProperty("RspCode") String rspCode, @JsonProperty("Message") String message) {
	}

	public record PaymentResult(String orderCode, boolean paid, String message) {
	}

}
