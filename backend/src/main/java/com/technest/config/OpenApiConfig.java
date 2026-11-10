package com.technest.config;

import java.util.ArrayList;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

	// ponytail: every DTO field is required so generated TS types have no `?`; mark fields
	// with @Schema(requiredMode = NOT_REQUIRED) and skip them here once a DTO gets optional fields.
	@Bean
	OpenApiCustomizer allPropertiesRequired() {
		return openApi -> openApi.getComponents().getSchemas().values().forEach(schema -> {
			if (schema.getProperties() != null && !schema.getProperties().containsKey("detail")) {
				schema.setRequired(new ArrayList<>(schema.getProperties().keySet()));
			}
		});
	}

}
