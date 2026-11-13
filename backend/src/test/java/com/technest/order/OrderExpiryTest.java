package com.technest.order;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.payment.VnpayProperties;
import com.technest.payment.VnpaySigner;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class OrderExpiryTest {

	private static final long PRICE = 123_456L;
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	OrderService orders;

	@Autowired
	VnpayProperties properties;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String token;
	private long productId;
	private long variantId;

	@BeforeEach
	void setUp() {
		token = register();
		productId = jdbcClient.sql("select id from products where slug = 'macbook-air-13-m3'")
				.query(Long.class).single();
		variantId = createVariant();
	}

	@AfterEach
	void cleanUp() {
		if (!userIds.isEmpty()) {
			jdbcClient.sql("delete from orders where user_id in (:ids)").param("ids", userIds).update();
			jdbcClient.sql("delete from users where id in (:ids)").param("ids", userIds).update();
		}
		if (!variantIds.isEmpty()) {
			jdbcClient.sql("delete from product_variants where id in (:ids)").param("ids", variantIds).update();
		}
	}

	@Test
	void cancelsOnlyExpiredPendingOrders() {
		OrderDetail expired = place(PaymentMethod.VNPAY, variantId);
		long pendingVariant = createVariant();
		OrderDetail pending = place(PaymentMethod.VNPAY, pendingVariant);
		long codVariant = createVariant();
		OrderDetail cod = place(PaymentMethod.COD, codVariant);
		Instant now = Instant.now();
		setPaymentExpiresAt(expired.code(), now.minus(Duration.ofMinutes(10)));
		assertThat(stock(variantId)).isEqualTo(98);

		assertThat(orders.cancelExpired(now.minus(Duration.ofMinutes(5)))).isEqualTo(1);

		OrderDetail cancelled = get(expired.code());
		assertThat(cancelled.status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(cancelled.cancelledAt()).isNotNull();
		assertThat(stock(variantId)).isEqualTo(100);
		assertThat(get(pending.code())).isEqualTo(pending);
		assertThat(get(cod.code())).isEqualTo(cod);
		assertThat(stock(pendingVariant)).isEqualTo(98);
		assertThat(stock(codVariant)).isEqualTo(98);
	}

	@Test
	void runningTwiceRestocksOnce() {
		OrderDetail order = place(PaymentMethod.VNPAY, variantId);
		Instant now = Instant.now();
		setPaymentExpiresAt(order.code(), now.minus(Duration.ofMinutes(10)));
		Instant cutoff = now.minus(Duration.ofMinutes(5));
		assertThat(stock(variantId)).isEqualTo(98);

		assertThat(orders.cancelExpired(cutoff)).isEqualTo(1);
		OrderDetail cancelled = get(order.code());
		assertThat(cancelled.status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(stock(variantId)).isEqualTo(100);
		assertThat(orders.cancelExpired(cutoff)).isZero();
		assertThat(get(order.code())).isEqualTo(cancelled);
		assertThat(stock(variantId)).isEqualTo(100);
	}

	@Test
	void graceKeepsLatePaymentPossible() {
		OrderDetail order = place(PaymentMethod.VNPAY, variantId);
		Instant now = Instant.now();
		setPaymentExpiresAt(order.code(), now.minus(Duration.ofMinutes(2)));

		assertThat(orders.cancelExpired(now.minus(Duration.ofMinutes(5)))).isZero();
		assertThat(get(order.code()).status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		restTestClient.get().uri(builder -> {
			builder.path("/api/payments/vnpay/ipn");
			params.forEach(builder::queryParam);
			return builder.build();
		}).exchange().expectStatus().isOk().expectBody().jsonPath("$.RspCode").isEqualTo("00");
		OrderDetail paid = get(order.code());
		assertThat(paid.status()).isEqualTo(OrderStatus.PAID);
		assertThat(paid.paidAt()).isNotNull();
		assertThat(paid.cancelledAt()).isNull();
		assertThat(stock(variantId)).isEqualTo(98);
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "order-expiry+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Order expiry test variant', '{}'::jsonb, :price, 100) returning id
				""").param("product", productId).param("sku", "order-expiry-test-" + UUID.randomUUID())
				.param("price", PRICE).query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private OrderDetail place(PaymentMethod method, long itemVariantId) {
		restTestClient.put().uri("/api/cart/items/{id}", itemVariantId).header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).body(Map.of("quantity", 2)).exchange().expectStatus().isOk();
		PlaceOrderRequest request = new PlaceOrderRequest(UUID.randomUUID(), method, ADDRESS, null, PRICE * 2 + 30_000L);
		OrderDetail order = restTestClient.post().uri("/api/orders").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).body(request).exchange().expectStatus().isCreated()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private OrderDetail get(String code) {
		OrderDetail order = restTestClient.get().uri("/api/orders/{code}", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isOk()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private int stock(long itemVariantId) {
		return jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", itemVariantId).query(Integer.class).single();
	}

	private void setPaymentExpiresAt(String code, Instant expiresAt) {
		jdbcClient.sql("update orders set payment_expires_at = :expiresAt where code = :code")
				.param("expiresAt", Timestamp.from(expiresAt)).param("code", code).update();
	}

	private Map<String, String> signedCallback(String code, long amount, String responseCode, String transactionStatus) {
		Map<String, String> params = new HashMap<>(Map.of("vnp_TxnRef", code + "-" + Instant.now().getEpochSecond(),
				"vnp_Amount", Long.toString(amount), "vnp_ResponseCode", responseCode,
				"vnp_TransactionStatus", transactionStatus, "vnp_TransactionNo", "123456789",
				"vnp_TmnCode", properties.getTmnCode()));
		params.put("vnp_SecureHash", new VnpaySigner(properties.getHashSecret()).sign(params));
		return params;
	}

}
