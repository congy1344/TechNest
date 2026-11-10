package com.technest.catalog;

import java.util.Map;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "product_variants")
public class ProductVariant {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id", nullable = false)
	private Product product;

	@Column(nullable = false, unique = true, length = 60)
	private String sku;

	@Column(nullable = false, length = 120)
	private String name;

	@JdbcTypeCode(SqlTypes.JSON)
	@Column(nullable = false, columnDefinition = "jsonb")
	private Map<String, String> attributes;

	@Column(nullable = false)
	private long price;

	@Column(name = "compare_at_price")
	private Long compareAtPrice;

	@Column(nullable = false)
	private int stock;

	protected ProductVariant() {
	}

	public Long getId() {
		return id;
	}

	public Product getProduct() {
		return product;
	}

	public String getSku() {
		return sku;
	}

	public String getName() {
		return name;
	}

	public Map<String, String> getAttributes() {
		return attributes;
	}

	public long getPrice() {
		return price;
	}

	public Long getCompareAtPrice() {
		return compareAtPrice;
	}

	public int getStock() {
		return stock;
	}

}
