package com.technest.flashsale;

import java.time.Instant;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class FlashSaleDtos {

	private FlashSaleDtos() {
	}

	public record CreateFlashSale(
			@NotBlank(message = "Vui lòng nhập tên chiến dịch")
			@Size(max = 100, message = "Tên chiến dịch tối đa 100 ký tự") String name,
			@NotNull(message = "Vui lòng nhập thời gian bắt đầu") Instant startsAt,
			@NotNull(message = "Vui lòng nhập thời gian kết thúc") Instant endsAt,
			@NotNull(message = "Vui lòng gửi danh sách sản phẩm flash sale")
			@Size(min = 1, max = 20, message = "Chiến dịch phải có từ 1 đến 20 sản phẩm")
			List<@NotNull(message = "Sản phẩm flash sale không được để trống") @Valid CreateFlashSaleItem> items) {
	}

	public record CreateFlashSaleItem(
			@Positive(message = "Mã biến thể sản phẩm phải lớn hơn 0") long variantId,
			@Positive(message = "Giá flash sale phải lớn hơn 0") long salePrice,
			@Min(value = 1, message = "Số suất flash sale phải từ 1 trở lên") int quota,
			@Min(value = 1, message = "Giới hạn mỗi người phải từ 1 đến 5")
			@Max(value = 5, message = "Giới hạn mỗi người phải từ 1 đến 5") int perUserLimit) {
	}

	public record FlashSale(long id, String name, Instant startsAt, Instant endsAt, FlashSaleStatus status,
			List<FlashSaleItem> items) {
	}

	public enum FlashSaleStatus {
		ACTIVE, UPCOMING
	}

	public enum AdminFlashSaleStatus {
		UPCOMING, ACTIVE, ENDED
	}

	public record AdminFlashSale(long id, String name, Instant startsAt, Instant endsAt,
			AdminFlashSaleStatus status, List<AdminFlashSaleItem> items) {
	}

	public record AdminFlashSaleItem(FlashSaleItem item, String sku, int stock, boolean archived) {
	}

	public record AdminFlashSalePage(List<AdminFlashSale> items, int page, int totalPages) {
	}

	public record RenameFlashSale(@NotBlank(message = "Vui lòng nhập tên chiến dịch")
			@Size(max = 100, message = "Tên chiến dịch tối đa 100 ký tự") String name) {
	}

	public record FlashSaleItem(long id, long variantId, String productSlug, String productName, String variantName,
			@Schema(nullable = true) String thumbnailUrl, long originalPrice, long salePrice, int quota, int sold,
			int perUserLimit) {
	}

	public record ActiveItem(long itemId, long variantId, long salePrice, long originalPrice, int quota, int sold,
			int perUserLimit) {
	}

	public record FlashSaleStockEvent(long itemId, int sold, int quota, int remaining) {
	}

}
