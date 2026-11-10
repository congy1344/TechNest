package com.technest.config;

import java.util.Map;

import io.swagger.v3.oas.models.media.Schema;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

	// Nullable DTO properties stay optional in generated clients.
	@Bean
	OpenApiCustomizer allPropertiesRequired() {
		return openApi -> {
			for (Schema<?> schema : openApi.getComponents().getSchemas().values()) {
				if (schema.getProperties() != null && !schema.getProperties().containsKey("detail")) {
					schema.setRequired(schema.getProperties().entrySet().stream()
							.filter(property -> !Boolean.TRUE.equals(property.getValue().getNullable()))
							.map(Map.Entry::getKey).toList());
				}
			}
		};
	}

}
