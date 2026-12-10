package com.technest.catalog;

import com.technest.catalog.AdminCatalogDtos.*;
import com.technest.catalog.CatalogDtos.VariantResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/products")
public class AdminCatalogController {

	private final AdminCatalogService catalog;

	public AdminCatalogController(AdminCatalogService catalog) {
		this.catalog = catalog;
	}

	@GetMapping
	public AdminProductPage list(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "") String q) {
		return catalog.list(page, q);
	}

	@GetMapping("/options")
	public CatalogOptions options() {
		return catalog.options();
	}

	@GetMapping("/variants/search")
	public VariantOptionPage searchVariants(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "") String q) {
		return catalog.searchVariants(page, q);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public AdminProduct create(@Valid @RequestBody CreateProduct request) {
		return catalog.create(request);
	}

	@GetMapping("/{id}")
	public AdminProduct get(@PathVariable long id) {
		return catalog.get(id);
	}

	@PatchMapping("/{id}")
	public AdminProduct update(@PathVariable long id, @Valid @RequestBody ProductInput request) {
		return catalog.update(id, request);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void archive(@PathVariable long id) {
		catalog.archive(id);
	}

	@PostMapping("/{id}/variants")
	@ResponseStatus(HttpStatus.CREATED)
	public VariantResponse createVariant(@PathVariable long id, @Valid @RequestBody VariantInput request) {
		return catalog.saveVariant(id, null, request);
	}

	@PatchMapping("/{id}/variants/{variantId}")
	public VariantResponse updateVariant(@PathVariable long id, @PathVariable long variantId,
			@Valid @RequestBody VariantInput request) {
		return catalog.saveVariant(id, variantId, request);
	}

	@PostMapping("/{id}/variants/{variantId}/stock-adjustments")
	public StockAdjustment adjust(@PathVariable long id, @PathVariable long variantId,
			@Valid @RequestBody AdjustStock request) {
		return catalog.adjust(id, variantId, request);
	}
}
