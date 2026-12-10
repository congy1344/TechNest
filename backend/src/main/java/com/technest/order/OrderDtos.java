package com.technest.order;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.technest.cart.CartDtos.Cart;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public final class OrderDtos {

	public static final long SHIPPING_FEE = 30_000L;
	public static final Duration PAYMENT_TTL = Duration.ofMinutes(15);

	private OrderDtos() {
	}

	public record ShippingAddress(
			@NotBlank(message = "Vui lòng nhập tên người nhận")
			@Size(min = 2, max = 100, message = "Tên người nhận phải từ 2 đến 100 ký tự") String recipientName,
			@NotBlank(message = "Số điện thoại không hợp lệ")
			@Pattern(regexp = "^0\\d{9}$", message = "Số điện thoại không hợp lệ") String phone,
			@NotBlank(message = "Vui lòng nhập tỉnh/thành")
			@Size(min = 1, max = 100, message = "Tỉnh/thành phải từ 1 đến 100 ký tự") String province,
			@NotBlank(message = "Vui lòng nhập phường/xã")
			@Size(min = 1, max = 100, message = "Phường/xã phải từ 1 đến 100 ký tự") String ward,
			@NotBlank(message = "Vui lòng nhập địa chỉ")
			@Size(min = 5, max = 200, message = "Địa chỉ phải từ 5 đến 200 ký tự") String addressLine) {
	}

	public record CheckoutSummary(Cart cart, long shippingFee, long total,
			@Schema(nullable = true) ShippingAddress defaultAddress) {
	}

	public record PlaceOrderRequest(
			@NotNull(message = "Vui lòng gửi mã yêu cầu đặt hàng") UUID clientRequestId,
			@NotNull(message = "Vui lòng chọn phương thức thanh toán") PaymentMethod paymentMethod,
			@NotNull(message = "Vui lòng nhập địa chỉ giao hàng") @Valid ShippingAddress shippingAddress,
			@Schema(nullable = true)
			@Size(max = 500, message = "Ghi chú tối đa 500 ký tự") String note,
			@NotNull(message = "Vui lòng gửi tổng tiền đơn hàng")
			@PositiveOrZero(message = "Tổng tiền đơn hàng không hợp lệ") Long expectedTotal,
			@Schema(nullable = true) Long flashSaleItemId,
			@Schema(nullable = true) Integer quantity) {

		public PlaceOrderRequest(UUID clientRequestId, PaymentMethod paymentMethod, ShippingAddress shippingAddress,
				String note, Long expectedTotal) {
			this(clientRequestId, paymentMethod, shippingAddress, note, expectedTotal, null, null);
		}
	}

	public record OrderItem(long variantId, String productSlug, String productName, String variantName, String sku,
			@Schema(nullable = true) String thumbnailUrl, long unitPrice, int quantity, long lineTotal) {
	}

	public record OrderDetail(String code, OrderStatus status, PaymentMethod paymentMethod, List<OrderItem> items,
			long subtotal, long shippingFee, long total, ShippingAddress shippingAddress,
			@Schema(nullable = true) String note, Instant createdAt, @Schema(nullable = true) Instant paidAt,
			@Schema(nullable = true) Instant shippedAt, @Schema(nullable = true) Instant deliveredAt,
			@Schema(nullable = true) Instant cancelledAt, @Schema(nullable = true) Instant paymentExpiresAt,
			boolean cancellable) {
	}

	public record OrderSummary(String code, OrderStatus status, long total, int itemCount,
			@Schema(nullable = true) String thumbnailUrl, Instant createdAt) {
	}

	public record OrderPage(List<OrderSummary> items, int page, int totalPages) {
	}

	public record AdminOrderSummary(String code, OrderStatus status, PaymentMethod paymentMethod,
			long total, Instant createdAt) {
	}

	public record AdminOrderPage(List<AdminOrderSummary> items, int page, int totalPages) {
	}

	public static OrderDetail detail(Order order) {
		List<OrderItem> items = order.getItems().stream()
				.map(item -> new OrderItem(item.getVariantId(), item.getProductSlug(), item.getProductName(),
						item.getVariantName(), item.getSku(), item.getThumbnailUrl(), item.getUnitPrice(),
						item.getQuantity(), item.getUnitPrice() * item.getQuantity()))
				.toList();
		return new OrderDetail(order.getCode(), order.getStatus(), order.getPaymentMethod(), items,
				order.getSubtotal(), order.getShippingFee(), order.getTotal(), address(order), order.getNote(),
				order.getCreatedAt(), order.getPaidAt(), order.getShippedAt(), order.getDeliveredAt(),
				order.getCancelledAt(), order.getPaymentExpiresAt(), order.getStatus().customerCancellable());
	}

	static ShippingAddress address(Order order) {
		return new ShippingAddress(order.getRecipientName(), order.getPhone(), order.getProvince(),
				order.getWard(), order.getAddressLine());
	}

}
