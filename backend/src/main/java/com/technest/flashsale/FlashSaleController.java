package com.technest.flashsale;

import java.util.List;

import com.technest.flashsale.FlashSaleDtos.FlashSale;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FlashSaleController {

	private final FlashSaleService flashSales;

	public FlashSaleController(FlashSaleService flashSales) {
		this.flashSales = flashSales;
	}

	@GetMapping("/api/catalog/flash-sales")
	public List<FlashSale> list() {
		return flashSales.listCurrent();
	}

}
