package com.technest.catalog;

import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductRepository extends JpaRepository<Product, Long> {

	@EntityGraph(attributePaths = {"brand", "category", "images", "variants"})
	Optional<Product> findBySlugAndArchivedFalse(String slug);

}
