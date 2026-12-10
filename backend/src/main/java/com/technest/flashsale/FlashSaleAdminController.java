package com.technest.flashsale;

import com.technest.flashsale.FlashSaleDtos.AdminFlashSale;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSalePage;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSaleStatus;
import com.technest.flashsale.FlashSaleDtos.CreateFlashSale;
import com.technest.flashsale.FlashSaleDtos.FlashSale;
import com.technest.flashsale.FlashSaleDtos.RenameFlashSale;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FlashSaleAdminController {

	private final FlashSaleService flashSales;

	public FlashSaleAdminController(FlashSaleService flashSales) {
		this.flashSales = flashSales;
	}

	@GetMapping("/api/admin/flash-sales")
	public AdminFlashSalePage list(@RequestParam(defaultValue = "0") int page,
			@RequestParam(required = false) AdminFlashSaleStatus status) {
		return flashSales.listForAdmin(page, status);
	}

	@GetMapping("/api/admin/flash-sales/{id}")
	public AdminFlashSale get(@PathVariable long id) {
		return flashSales.getForAdmin(id);
	}

	@PatchMapping("/api/admin/flash-sales/{id}")
	public AdminFlashSale rename(@PathVariable long id, @Valid @RequestBody RenameFlashSale request) {
		return flashSales.rename(id, request.name());
	}

	@PostMapping("/api/admin/flash-sales")
	@ResponseStatus(HttpStatus.CREATED)
	public FlashSale create(@Valid @RequestBody CreateFlashSale request) {
		return flashSales.create(request);
	}

}
