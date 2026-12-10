package com.technest.catalog;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.technest.catalog.CatalogDtos.BrandResponse;
import com.technest.catalog.CatalogDtos.ProductCategoryResponse;
import com.technest.catalog.CatalogDtos.ProductDetail;
import com.technest.catalog.CatalogDtos.SpecResponse;
import com.technest.catalog.CatalogDtos.VariantResponse;
import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductDetailService {

	private final ProductRepository products;

	public ProductDetailService(ProductRepository products) {
		this.products = products;
	}

	@Transactional(readOnly = true)
	public ProductDetail findBySlug(String slug) {
		Product product = products.findBySlugAndArchivedFalse(slug)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm"));
		Brand brand = product.getBrand();
		Category category = product.getCategory();
		Map<String, String> labels = new LinkedHashMap<>();
		category.getFilterableSpecs().forEach(spec -> labels.put(spec.get("key"), spec.getOrDefault("label", spec.get("key"))));
		product.getSpecs().keySet().stream().sorted().forEach(key -> labels.putIfAbsent(key, key));
		List<SpecResponse> specs = labels.entrySet().stream()
				.filter(entry -> product.getSpecs().containsKey(entry.getKey()))
				.map(entry -> new SpecResponse(entry.getKey(), entry.getValue(),
						String.valueOf(product.getSpecs().get(entry.getKey()))))
				.toList();
		List<String> images = product.getImages().stream()
				.sorted(Comparator.comparingInt(ProductImage::getPosition))
				.map(ProductImage::getUrl).toList();
		List<VariantResponse> variants = product.getVariants().stream()
				.sorted(Comparator.comparingLong(ProductVariant::getPrice).thenComparing(ProductVariant::getId))
				.map(variant -> new VariantResponse(variant.getId(), variant.getSku(), variant.getName(),
						variant.getAttributes(), variant.getPrice(), variant.getCompareAtPrice(), variant.getStock()))
				.toList();
		return new ProductDetail(product.getId(), product.getSlug(), product.getName(),
				new BrandResponse(brand.getSlug(), brand.getName()),
				new ProductCategoryResponse(category.getSlug(), category.getName()),
				product.getDescription(), specs, images, variants);
	}

}
