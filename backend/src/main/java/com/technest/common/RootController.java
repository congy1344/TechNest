package com.technest.common;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoint trạng thái gốc phục vụ health check HTTP (ví dụ Hugging Face Spaces) và điều hướng tài liệu API.
 */
@RestController
public class RootController {

	@GetMapping("/")
	public Map<String, String> root() {
		return Map.of(
				"service", "TechNest API",
				"status", "UP",
				"docs", "/swagger-ui.html");
	}

}
