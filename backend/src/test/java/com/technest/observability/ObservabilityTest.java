package com.technest.observability;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.flashsale.FlashSaleDtos.FlashSale;
import com.technest.order.OrderDtos.ShippingAddress;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
@AutoConfigureMetrics
class ObservabilityTest {

	private static final long PRICE = 200_000L;
	private static final long SALE_PRICE = 150_000L;
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	StringRedisTemplate redis;

	@Autowired
	Clock clock;

	@Value("${app.admin.email}")
	String adminEmail;

	@Value("${app.admin.password}")
	String adminPassword;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private final List<Long> itemIds = new ArrayList<>();
	private String adminToken;

	@BeforeEach
	void setUp() {
		AuthResponse admin = restTestClient.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", adminEmail, "password", adminPassword)).exchange().expectStatus().isOk()
				.expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(admin).isNotNull();
		adminToken = admin.accessToken();
	}

	@AfterEach
	void cleanUp() {
		for (Long itemId : itemIds) {
			redis.delete(List.of("technest:fs:item:" + itemId + ":meta", "technest:fs:item:" + itemId + ":users"));
		}
		for (Long variantId : variantIds) {
			redis.delete("technest:fs:variant:" + variantId + ":items");
		}
		for (Long userId : userIds) {
			Set<String> reqKeys = redis.keys("technest:fs:req:" + userId + ":*");
			if (reqKeys != null && !reqKeys.isEmpty()) {
				redis.delete(reqKeys);
			}
		}
		if (!userIds.isEmpty()) {
			jdbcClient.sql("delete from orders where user_id in (:ids)").param("ids", userIds).update();
		}
		if (!variantIds.isEmpty()) {
			jdbcClient.sql("""
					delete from flash_sales where id in
					(select flash_sale_id from flash_sale_items where variant_id in (:ids))
					""").param("ids", variantIds).update();
		}
		if (!userIds.isEmpty()) {
			jdbcClient.sql("delete from users where id in (:ids)").param("ids", userIds).update();
		}
		if (!variantIds.isEmpty()) {
			jdbcClient.sql("delete from product_variants where id in (:ids)").param("ids", variantIds).update();
		}
	}

	@Test
	void prometheusEndpointExposesHttpHikariAndJvmMetrics() {
		restTestClient.get().uri("/api/catalog/products").exchange().expectStatus().isOk();

		String scrape = restTestClient.get().uri("/actuator/prometheus").exchange()
				.expectStatus().isOk()
				.expectHeader().contentTypeCompatibleWith(MediaType.TEXT_PLAIN)
				.expectBody(String.class).returnResult().getResponseBody();

		assertThat(scrape).isNotNull();
		assertThat(scrape).contains("http_server_requests_seconds_bucket");
		assertThat(scrape).contains("hikaricp_connections_active");
		assertThat(scrape).contains("jvm_memory_used_bytes");
	}

	@Test
	void flashSaleAndOrderMetricsAreExported() {
		long variantId = createVariant();
		long itemId = createSale(variantId, 1, 1);
		Buyer buyer1 = registerBuyer();
		Buyer buyer2 = registerBuyer();

		postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated();
		postOrder(buyer2.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isEqualTo(409);

		String scrape = restTestClient.get().uri("/actuator/prometheus").exchange()
				.expectStatus().isOk()
				.expectBody(String.class).returnResult().getResponseBody();

		assertThat(scrape).isNotNull();
		assertThat(scrape).contains("technest_flash_sale_gate_decisions_total");
		assertThat(scrape).contains("outcome=\"reserved\"");
		assertThat(scrape).contains("outcome=\"rejected_quota\"");
		assertThat(scrape).contains("technest_orders_place_total");
		assertThat(scrape).contains("channel=\"flash_sale\"");
		assertThat(scrape).contains("outcome=\"created\"");
		assertThat(scrape).contains("outcome=\"conflict\"");
	}

	private Buyer registerBuyer() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "obs+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return new Buyer(auth.user().id(), auth.accessToken());
	}

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				select id, :sku, 'Observability test variant', '{}'::jsonb, :price, 50
				from products where slug = 'macbook-air-13-m3' returning id
				""").param("sku", "obs-" + UUID.randomUUID()).param("price", PRICE)
				.query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private long createSale(long variantId, int quota, int perUserLimit) {
		Instant now = clock.instant();
		FlashSale sale = restTestClient.post().uri("/api/admin/flash-sales")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("name", "Observability test", "startsAt", now.minusSeconds(60).toString(),
						"endsAt", now.plusSeconds(3600).toString(),
						"items", List.of(Map.of("variantId", variantId, "salePrice", SALE_PRICE,
								"quota", quota, "perUserLimit", perUserLimit))))
				.exchange().expectStatus().isCreated().expectBody(FlashSale.class).returnResult().getResponseBody();
		assertThat(sale).isNotNull();
		long id = sale.items().getFirst().id();
		itemIds.add(id);
		return id;
	}

	private Map<String, Object> orderRequest(long itemId, int quantity, long expectedTotal, UUID requestId) {
		return new HashMap<>(Map.of("clientRequestId", requestId, "paymentMethod", "COD",
				"shippingAddress", ADDRESS, "expectedTotal", expectedTotal,
				"flashSaleItemId", itemId, "quantity", quantity));
	}

	private RestTestClient.ResponseSpec postOrder(String token, Map<String, Object> request) {
		return restTestClient.post().uri("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.body(request)
				.exchange();
	}

	private record Buyer(long id, String token) {
	}

}
