package com.technest.config;

import java.util.List;
import java.util.Map;
import java.util.Set;

import io.swagger.v3.oas.models.media.JsonSchema;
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
				if (schema.getProperties() != null) {
					// springdoc emits {"type":"null","$ref":…} for a nullable reference; clients need oneOf to see "| null".
					schema.getProperties().replaceAll((name, property) -> property.get$ref() != null
							&& property.getTypes() != null && property.getTypes().contains("null")
									? new JsonSchema().oneOf(List.of(new JsonSchema().$ref(property.get$ref()),
											new JsonSchema().types(Set.of("null"))))
									: property);
				}
				if (schema.getProperties() != null && !schema.getProperties().containsKey("detail")) {
					schema.setRequired(schema.getProperties().entrySet().stream()
							.filter(property -> !Boolean.TRUE.equals(property.getValue().getNullable()))
							.map(Map.Entry::getKey).toList());
				}
			}
		};
	}

}
