package com.technest.flashsale;

import java.util.List;

import com.technest.flashsale.FlashSaleDtos.FlashSale;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
public class FlashSaleController {

	private final FlashSaleService flashSales;
	private final FlashSaleSseHub sseHub;

	public FlashSaleController(FlashSaleService flashSales, FlashSaleSseHub sseHub) {
		this.flashSales = flashSales;
		this.sseHub = sseHub;
	}

	@GetMapping("/api/catalog/flash-sales")
	public List<FlashSale> list() {
		return flashSales.listCurrent();
	}

	@GetMapping(value = "/api/catalog/flash-sales/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	public SseEmitter stream(HttpServletResponse response) {
		response.setHeader("Cache-Control", "no-cache");
		response.setHeader("X-Accel-Buffering", "no");
		return sseHub.subscribe(flashSales.listCurrent());
	}

}
