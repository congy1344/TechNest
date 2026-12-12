package com.technest.flashsale;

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
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.ShippingAddress;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
class FlashSaleRedisGateTest {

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
			redis.delete(List.of(FlashSaleRedisGate.metaKey(itemId), FlashSaleRedisGate.usersKey(itemId)));
		}
		for (Long variantId : variantIds) {
			redis.delete(FlashSaleRedisGate.variantItemsKey(variantId));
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
	void soldOutRejectedAtRedisAndCountersMatch() {
		long variantId = createVariant();
		long itemId = createSale(variantId, 2, 1);
		Buyer buyer1 = registerBuyer();
		Buyer buyer2 = registerBuyer();
		Buyer buyer3 = registerBuyer();

		postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated();
		postOrder(buyer2.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated();

		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("0");
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.usersKey(itemId), String.valueOf(buyer1.id())))
				.isEqualTo("1");
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.usersKey(itemId), String.valueOf(buyer2.id())))
				.isEqualTo("1");

		postOrder(buyer3.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.detail").isEqualTo("Đã hết suất flash sale");

		assertThat(jdbcClient.sql("select sold from flash_sale_items where id = :id").param("id", itemId)
				.query(Integer.class).single()).isEqualTo(2);
	}

	@Test
	void staleTotalReleasesRedisReservation() {
		long variantId = createVariant();
		long itemId = createSale(variantId, 2, 1);
		Buyer buyer = registerBuyer();
		UUID requestId = UUID.randomUUID();

		postOrder(buyer.token(), orderRequest(itemId, 1, SALE_PRICE + 30_001L, requestId))
				.expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.detail").isEqualTo("Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng");

		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("2");
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.usersKey(itemId), String.valueOf(buyer.id()))).isNull();
		assertThat(redis.hasKey(FlashSaleRedisGate.reqKey(buyer.id(), requestId))).isFalse();

		postOrder(buyer.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, requestId))
				.expectStatus().isCreated();
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("1");
	}

	@Test
	void cancelRestoresRedisCountersAndEvictionRecoversFromPostgres() {
		long variantId = createVariant();
		long itemId = createSale(variantId, 5, 1);
		Buyer buyer1 = registerBuyer();
		Buyer buyer2 = registerBuyer();

		OrderDetail order = postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated().expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("4");

		postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.detail").isEqualTo("Bạn chỉ được mua tối đa 1 sản phẩm trong flash sale này");

		restTestClient.post().uri("/api/orders/{code}/cancel", order.code())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + buyer1.token()).exchange()
				.expectStatus().isOk();

		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("5");
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.usersKey(itemId), String.valueOf(buyer1.id()))).isNull();

		postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated();
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("4");

		// Simulate Redis eviction/restart mid-sale and verify re-seeding from PostgreSQL preserves usage limits.
		redis.delete(List.of(FlashSaleRedisGate.metaKey(itemId), FlashSaleRedisGate.usersKey(itemId)));

		postOrder(buyer1.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.detail").isEqualTo("Bạn chỉ được mua tối đa 1 sản phẩm trong flash sale này");

		postOrder(buyer2.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
				.expectStatus().isCreated();
		assertThat(redis.opsForHash().get(FlashSaleRedisGate.metaKey(itemId), "quotaRemaining")).isEqualTo("3");
	}

	private Buyer registerBuyer() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "redis-fs+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return new Buyer(auth.user().id(), auth.accessToken());
	}

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				select id, :sku, 'Redis gate test variant', '{}'::jsonb, :price, 50
				from products where slug = 'macbook-air-13-m3' returning id
				""").param("sku", "redis-fs-" + UUID.randomUUID()).param("price", PRICE)
				.query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private long createSale(long variantId, int quota, int perUserLimit) {
		Instant now = clock.instant();
		FlashSale sale = restTestClient.post().uri("/api/admin/flash-sales")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("name", "Redis gate test", "startsAt", now.minusSeconds(60).toString(),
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
