package com.technest.cart;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public final class CartDtos {

	public static final int MAX_PER_LINE = 10;
	public static final String QUANTITY_MESSAGE = "Số lượng phải từ 1 đến 10";

	private CartDtos() {
	}

	public record SetQuantityRequest(
			@Min(value = 1, message = QUANTITY_MESSAGE)
			@Max(value = MAX_PER_LINE, message = QUANTITY_MESSAGE) int quantity) {
	}

	public record CartLine(long variantId,
			@Min(value = 1, message = QUANTITY_MESSAGE)
			@Max(value = MAX_PER_LINE, message = QUANTITY_MESSAGE) int quantity) {
	}

	public record CartRequest(
			@NotNull(message = "Vui lòng gửi danh sách sản phẩm") List<@NotNull @Valid CartLine> items) {
	}

	public record Cart(List<CartItem> items, long subtotal, int totalQuantity, boolean hasIssues) {
	}

	public record CartItem(long variantId, String sku, String productSlug, String productName, String variantName,
			@Schema(nullable = true) String thumbnailUrl, long price,
			@Schema(nullable = true) Long compareAtPrice, int quantity, int stock, int maxQuantity,
			@Schema(nullable = true) CartIssue issue) {
	}

	public enum CartIssue {
		OUT_OF_STOCK, INSUFFICIENT_STOCK
	}

}
