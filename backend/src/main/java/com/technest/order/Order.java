package com.technest.order;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.technest.common.ApiException;
import com.technest.user.User;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.springframework.http.HttpStatus;

@Entity
@Table(name = "orders")
public class Order {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 10)
	private String code;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private OrderStatus status;

	@Enumerated(EnumType.STRING)
	@Column(name = "payment_method", nullable = false, length = 10)
	private PaymentMethod paymentMethod;

	@Column(nullable = false)
	private long subtotal;

	@Column(name = "shipping_fee", nullable = false)
	private long shippingFee;

	@Column(nullable = false)
	private long total;

	@Column(name = "recipient_name", nullable = false, length = 100)
	private String recipientName;

	@Column(nullable = false, length = 10)
	private String phone;

	@Column(nullable = false, length = 100)
	private String province;

	@Column(nullable = false, length = 100)
	private String ward;

	@Column(name = "address_line", nullable = false, length = 200)
	private String addressLine;

	@Column(length = 500)
	private String note;

	@Column(name = "client_request_id", nullable = false)
	private UUID clientRequestId;

	@Version
	@Column(nullable = false)
	private long version;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	@Column(name = "paid_at")
	private Instant paidAt;

	@Column(name = "payment_expires_at")
	private Instant paymentExpiresAt;

	@Column(name = "payment_transaction_no", length = 20)
	private String paymentTransactionNo;

	@Column(name = "shipped_at")
	private Instant shippedAt;

	@Column(name = "delivered_at")
	private Instant deliveredAt;

	@Column(name = "cancelled_at")
	private Instant cancelledAt;

	@OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
	@OrderBy("id")
	private List<OrderItem> items = new ArrayList<>();

	protected Order() {
	}

	public Order(String code, User user, OrderStatus status, PaymentMethod paymentMethod, long subtotal,
			long shippingFee, String recipientName, String phone, String province, String ward, String addressLine,
			String note, UUID clientRequestId, Instant createdAt, Instant paymentExpiresAt) {
		this.code = code;
		this.user = user;
		this.status = status;
		this.paymentMethod = paymentMethod;
		this.subtotal = subtotal;
		this.shippingFee = shippingFee;
		this.total = subtotal + shippingFee;
		this.recipientName = recipientName;
		this.phone = phone;
		this.province = province;
		this.ward = ward;
		this.addressLine = addressLine;
		this.note = note;
		this.clientRequestId = clientRequestId;
		this.createdAt = createdAt;
		this.paymentExpiresAt = paymentExpiresAt;
	}

	public void transitionTo(OrderStatus target, Instant now) {
		if (!status.canTransitionTo(target)) {
			throw new ApiException(HttpStatus.CONFLICT, "Không thể chuyển đơn hàng sang trạng thái này");
		}
		status = target;
		switch (target) {
			case PAID -> paidAt = now;
			case SHIPPING -> shippedAt = now;
			case DELIVERED -> deliveredAt = now;
			case CANCELLED -> cancelledAt = now;
			default -> { }
		}
	}

	public void markPaid(String transactionNo, Instant now) {
		transitionTo(OrderStatus.PAID, now);
		paymentTransactionNo = transactionNo;
	}

	public void addItem(OrderItem item) {
		item.setOrder(this);
		items.add(item);
	}

	public Long getId() {
		return id;
	}

	public String getCode() {
		return code;
	}

	public User getUser() {
		return user;
	}

	public OrderStatus getStatus() {
		return status;
	}

	public PaymentMethod getPaymentMethod() {
		return paymentMethod;
	}

	public long getSubtotal() {
		return subtotal;
	}

	public long getShippingFee() {
		return shippingFee;
	}

	public long getTotal() {
		return total;
	}

	public String getRecipientName() {
		return recipientName;
	}

	public String getPhone() {
		return phone;
	}

	public String getProvince() {
		return province;
	}

	public String getWard() {
		return ward;
	}

	public String getAddressLine() {
		return addressLine;
	}

	public String getNote() {
		return note;
	}

	public UUID getClientRequestId() {
		return clientRequestId;
	}

	public long getVersion() {
		return version;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Instant getPaidAt() {
		return paidAt;
	}

	public Instant getPaymentExpiresAt() {
		return paymentExpiresAt;
	}

	public String getPaymentTransactionNo() {
		return paymentTransactionNo;
	}

	public Instant getShippedAt() {
		return shippedAt;
	}

	public Instant getDeliveredAt() {
		return deliveredAt;
	}

	public Instant getCancelledAt() {
		return cancelledAt;
	}

	public List<OrderItem> getItems() {
		return items;
	}

}
