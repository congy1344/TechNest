package com.technest.order;

import io.swagger.v3.oas.annotations.media.Schema;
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
@Table(name = "order_items")
public class OrderItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "order_id", nullable = false)
	private Order order;

	@Column(name = "variant_id", nullable = false)
	private long variantId;

	@Schema(nullable = true)
	@Column(name = "flash_sale_item_id")
	private Long flashSaleItemId;

	@Column(name = "product_slug", nullable = false, length = 160)
	private String productSlug;

	@Column(name = "product_name", nullable = false, length = 200)
	private String productName;

	@Column(name = "variant_name", nullable = false, length = 120)
	private String variantName;

	@Column(nullable = false, length = 60)
	private String sku;

	@Column(name = "thumbnail_url", columnDefinition = "text")
	private String thumbnailUrl;

	@Column(name = "unit_price", nullable = false)
	private long unitPrice;

	@Column(nullable = false)
	private int quantity;

	protected OrderItem() {
	}

	public OrderItem(long variantId, String productSlug, String productName, String variantName, String sku,
			String thumbnailUrl, long unitPrice, int quantity, Long flashSaleItemId) {
		this.variantId = variantId;
		this.flashSaleItemId = flashSaleItemId;
		this.productSlug = productSlug;
		this.productName = productName;
		this.variantName = variantName;
		this.sku = sku;
		this.thumbnailUrl = thumbnailUrl;
		this.unitPrice = unitPrice;
		this.quantity = quantity;
	}

	void setOrder(Order order) {
		this.order = order;
	}

	public Long getId() {
		return id;
	}

	public long getVariantId() {
		return variantId;
	}

	public Long getFlashSaleItemId() {
		return flashSaleItemId;
	}

	public String getProductSlug() {
		return productSlug;
	}

	public String getProductName() {
		return productName;
	}

	public String getVariantName() {
		return variantName;
	}

	public String getSku() {
		return sku;
	}

	public String getThumbnailUrl() {
		return thumbnailUrl;
	}

	public long getUnitPrice() {
		return unitPrice;
	}

	public int getQuantity() {
		return quantity;
	}

}
