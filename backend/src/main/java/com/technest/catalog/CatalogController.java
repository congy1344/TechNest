package com.technest.catalog;

import java.util.List;

import com.technest.catalog.CatalogDtos.CategoryResponse;
import com.technest.catalog.CatalogDtos.Facets;
import com.technest.catalog.CatalogDtos.ProductDetail;
import com.technest.catalog.CatalogDtos.ProductPage;
import com.technest.catalog.CatalogDtos.ProductSuggestion;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {

	private final CategoryRepository categories;
	private final ProductDetailService productDetails;
	private final ProductSearchService productSearch;

	public CatalogController(CategoryRepository categories, ProductDetailService productDetails,
			ProductSearchService productSearch) {
		this.categories = categories;
		this.productDetails = productDetails;
		this.productSearch = productSearch;
	}

	@GetMapping("/categories")
	public List<CategoryResponse> categories() {
		return categories.findAllWithProductCount();
	}

	@GetMapping("/products")
	public ProductPage products(@RequestParam MultiValueMap<String, String> params) {
		return productSearch.list(ProductQuery.from(params));
	}

	@GetMapping("/products/facets")
	public Facets facets(@RequestParam(required = false) String category, @RequestParam(required = false) String q) {
		return productSearch.facets(category, q);
	}

	@GetMapping("/products/suggest")
	public List<ProductSuggestion> suggest(@RequestParam(required = false) String q) {
		return productSearch.suggest(q);
	}

	@GetMapping("/products/{slug}")
	public ProductDetail detail(@PathVariable String slug) {
		return productDetails.findBySlug(slug);
	}

}
