package com.technest.order;

import com.technest.order.OrderDtos.CheckoutSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OrderController {

	private final OrderService orders;

	public OrderController(OrderService orders) {
		this.orders = orders;
	}

	@GetMapping("/api/checkout")
	public CheckoutSummary checkoutSummary(@AuthenticationPrincipal Jwt jwt) {
		return orders.checkoutSummary(Long.parseLong(jwt.getSubject()));
	}

	@PostMapping("/api/orders")
	public ResponseEntity<OrderDetail> place(@AuthenticationPrincipal Jwt jwt,
			@Valid @RequestBody PlaceOrderRequest request) {
		OrderService.PlaceResult result = orders.place(Long.parseLong(jwt.getSubject()), request);
		return ResponseEntity.status(result.created() ? 201 : 200).body(result.order());
	}

}
