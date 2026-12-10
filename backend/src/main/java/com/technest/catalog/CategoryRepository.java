package com.technest.catalog;

import java.util.List;

import com.technest.catalog.CatalogDtos.CategoryResponse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CategoryRepository extends JpaRepository<Category, Long> {

	@Query("""
			select new com.technest.catalog.CatalogDtos$CategoryResponse(c.slug, c.name, count(p.id))
			from Category c left join Product p on p.category = c and p.archived = false
			group by c.id, c.slug, c.name, c.position
			order by c.position, c.id
			""")
	List<CategoryResponse> findAllWithProductCount();

}
