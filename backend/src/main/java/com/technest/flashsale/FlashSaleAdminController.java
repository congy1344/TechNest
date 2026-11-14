package com.technest.flashsale;

import com.technest.flashsale.FlashSaleDtos.CreateFlashSale;
import com.technest.flashsale.FlashSaleDtos.FlashSale;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FlashSaleAdminController {

	private final FlashSaleService flashSales;

	public FlashSaleAdminController(FlashSaleService flashSales) {
		this.flashSales = flashSales;
	}

	@PostMapping("/api/admin/flash-sales")
	@ResponseStatus(HttpStatus.CREATED)
	public FlashSale create(@Valid @RequestBody CreateFlashSale request) {
		return flashSales.create(request);
	}

}
