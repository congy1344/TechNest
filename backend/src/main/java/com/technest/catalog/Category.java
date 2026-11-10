package com.technest.catalog;

import java.util.List;
import java.util.Map;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "categories")
public class Category {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 60)
	private String slug;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(nullable = false)
	private int position;

	@JdbcTypeCode(SqlTypes.JSON)
	@Column(name = "filterable_specs", nullable = false, columnDefinition = "jsonb")
	private List<Map<String, String>> filterableSpecs;

	protected Category() {
	}

	public Long getId() {
		return id;
	}

	public String getSlug() {
		return slug;
	}

	public String getName() {
		return name;
	}

	public int getPosition() {
		return position;
	}

	public List<Map<String, String>> getFilterableSpecs() {
		return filterableSpecs;
	}

}
