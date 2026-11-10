package com.technest.catalog;

import java.util.List;

import com.technest.catalog.CatalogDtos.CategoryResponse;
import com.technest.catalog.CatalogDtos.ProductDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {

	private final CategoryRepository categories;
	private final ProductDetailService productDetails;

	public CatalogController(CategoryRepository categories, ProductDetailService productDetails) {
		this.categories = categories;
		this.productDetails = productDetails;
	}

	@GetMapping("/categories")
	public List<CategoryResponse> categories() {
		return categories.findAllWithProductCount();
	}

	@GetMapping("/products/{slug}")
	public ProductDetail detail(@PathVariable String slug) {
		return productDetails.findBySlug(slug);
	}

}
