package com.technest.catalog;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.technest.catalog.CatalogDtos.VariantResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class AdminCatalogDtos {

	private AdminCatalogDtos() {
	}

	public record CreateProduct(
			@NotBlank @Size(max = 160) @Pattern(regexp = "[a-z0-9]+(?:-[a-z0-9]+)*") String slug,
			@NotNull @Valid ProductInput product) {
	}

	public record ProductInput(@NotBlank @Size(max = 200) String name,
			@NotBlank @Size(max = 60) String brand, @NotBlank @Size(max = 60) String category,
			@NotNull @Size(max = 10000) String description,
			@NotNull @Size(max = 50) Map<@NotBlank @Size(max = 100) String, Object> specs,
			@NotNull @Size(max = 20) List<@NotBlank @Size(max = 2048) String> images) {
	}

	public record VariantInput(@NotBlank @Size(max = 60) String sku, @NotBlank @Size(max = 120) String name,
			@NotNull @Size(max = 20) Map<@NotBlank @Size(max = 60) String, @NotBlank @Size(max = 120) String> attributes,
			@NotNull @Positive @Max(10_000_000_000_000L) @Digits(integer = 14, fraction = 0) BigDecimal price,
			@Schema(nullable = true, requiredMode = Schema.RequiredMode.NOT_REQUIRED)
			@Positive @Max(10_000_000_000_000L) @Digits(integer = 14, fraction = 0) BigDecimal compareAtPrice) {
	}

	public record AdjustStock(@NotNull @Min(Integer.MIN_VALUE) @Max(Integer.MAX_VALUE)
			@Digits(integer = 10, fraction = 0) BigDecimal delta, @NotNull UUID clientRequestId) {
	}

	public record StockAdjustment(int stock) {
	}

	public record ProductSummary(long id, String slug, String name, String brand, String category,
			boolean archived, int variantCount, long stock) {
	}

	public record AdminProductPage(List<ProductSummary> items, int page, int totalPages) {
	}

	public record AdminProduct(long id, String slug, boolean archived, ProductInput product,
			List<VariantResponse> variants) {
	}

	public record CatalogOption(String slug, String name) {
	}

	public record CatalogOptions(List<CatalogOption> brands, List<CatalogOption> categories) {
	}

	public record VariantOption(long id, long productId, String productName, String name, String sku, long price,
			int stock) {
	}

	public record VariantOptionPage(List<VariantOption> items, int page, int totalPages) {
	}
}
