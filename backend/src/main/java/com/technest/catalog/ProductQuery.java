package com.technest.catalog;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;

public record ProductQuery(String category, List<String> brands, Long minPrice, Long maxPrice, String q,
		Map<String, List<String>> specs, String sort, int page, int size) {

	private static final Set<String> SORTS = Set.of("relevance", "newest", "price_asc", "price_desc");
	private static final String INVALID_PRICE = "Khoảng giá không hợp lệ";

	public ProductQuery {
		category = clean(category);
		q = clean(q);
		sort = sort == null ? "relevance" : sort;
		if (!SORTS.contains(sort)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Cách sắp xếp không hợp lệ");
		}
		if ((minPrice != null && minPrice < 0) || (maxPrice != null && maxPrice < 0)
				|| (minPrice != null && maxPrice != null && minPrice > maxPrice)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_PRICE);
		}
		if (page < 0 || size < 1) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Phân trang không hợp lệ");
		}
		size = Math.min(size, 48);
		brands = List.copyOf(brands);
		Map<String, List<String>> copiedSpecs = new LinkedHashMap<>();
		specs.forEach((key, values) -> copiedSpecs.put(key, List.copyOf(values)));
		specs = Collections.unmodifiableMap(copiedSpecs);
	}

	public static ProductQuery from(MultiValueMap<String, String> params) {
		Map<String, List<String>> specs = new LinkedHashMap<>();
		params.forEach((key, values) -> {
			if (key.startsWith("spec.")) {
				specs.put(key.substring(5), split(values));
			}
		});
		return new ProductQuery(params.getFirst("category"), split(params.get("brand")),
				price(params.getFirst("minPrice")), price(params.getFirst("maxPrice")), params.getFirst("q"),
				specs, params.getFirst("sort"), integer(params.getFirst("page"), 0),
				integer(params.getFirst("size"), 24));
	}

	private static List<String> split(List<String> values) {
		return values == null ? List.of() : values.stream().flatMap(value -> Arrays.stream(value.split(",")))
				.map(String::trim).filter(value -> !value.isEmpty()).distinct().toList();
	}

	private static String clean(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static Long price(String value) {
		try {
			return value == null ? null : Long.valueOf(value.trim());
		}
		catch (NumberFormatException ex) {
			throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_PRICE);
		}
	}

	private static int integer(String value, int fallback) {
		try {
			return value == null ? fallback : Integer.parseInt(value.trim());
		}
		catch (NumberFormatException ex) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Phân trang không hợp lệ");
		}
	}

}
