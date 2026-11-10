package com.technest.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "product_images")
public class ProductImage {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id", nullable = false)
	private Product product;

	@Column(nullable = false, columnDefinition = "text")
	private String url;

	@Column(nullable = false)
	private int position;

	protected ProductImage() {
	}

	public Long getId() {
		return id;
	}

	public Product getProduct() {
		return product;
	}

	public String getUrl() {
		return url;
	}

	public int getPosition() {
		return position;
	}

}
