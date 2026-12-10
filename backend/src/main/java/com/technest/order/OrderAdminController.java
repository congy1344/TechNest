package com.technest.order;

import com.technest.order.OrderDtos.AdminOrderPage;
import com.technest.order.OrderDtos.OrderDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OrderAdminController {

	private final OrderService orders;

	public OrderAdminController(OrderService orders) {
		this.orders = orders;
	}

	@GetMapping("/api/admin/orders")
	public AdminOrderPage list(@RequestParam(defaultValue = "0") int page,
			@RequestParam(required = false) OrderStatus status) {
		return orders.listForAdmin(page, status);
	}

	@GetMapping("/api/admin/orders/{code}")
	public OrderDetail get(@PathVariable String code) {
		return orders.getForAdmin(code);
	}

	@PatchMapping("/api/admin/orders/{code}/status")
	public OrderDetail transition(@PathVariable String code, @RequestBody StatusRequest request) {
		return orders.adminTransition(code, request.status());
	}

	public record StatusRequest(OrderStatus status) {
	}

}
