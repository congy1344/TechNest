package com.technest.catalog;

import java.util.List;
import java.util.Map;

import io.swagger.v3.oas.annotations.media.Schema;

public final class CatalogDtos {

	private CatalogDtos() {
	}

	public record CategoryResponse(String slug, String name, long productCount) {
	}

	public record ProductCard(long id, String slug, String name, String brandName, String thumbnailUrl,
			long priceFrom,
			@Schema(requiredMode = Schema.RequiredMode.NOT_REQUIRED, nullable = true) Long compareAtPrice,
			boolean inStock, boolean hasPriceRange) {
	}

	public record ProductPage(List<ProductCard> items, int page, int size, long totalItems, int totalPages) {
	}

	public record ProductSuggestion(String slug, String name, String thumbnailUrl, long priceFrom) {
	}

	public record BrandResponse(String slug, String name) {
	}

	public record ProductCategoryResponse(String slug, String name) {
	}

	public record SpecResponse(String key, String label, String value) {
	}

	public record VariantResponse(long id, String sku, String name, Map<String, String> attributes, long price,
			@Schema(requiredMode = Schema.RequiredMode.NOT_REQUIRED, nullable = true) Long compareAtPrice,
			int stock) {
	}

	public record ProductDetail(long id, String slug, String name, BrandResponse brand, ProductCategoryResponse category,
			String description, List<SpecResponse> specs, List<String> images, List<VariantResponse> variants) {
	}

	public record BrandFacet(String slug, String name, long count) {
	}

	public record SpecValue(String value, long count) {
	}

	public record SpecFacet(String key, String label, List<SpecValue> values) {
	}

	public record Facets(List<BrandFacet> brands, List<SpecFacet> specs, long priceMin, long priceMax) {
	}

}
