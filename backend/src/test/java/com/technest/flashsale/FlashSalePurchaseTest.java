package com.technest.flashsale;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartIssue;
import com.technest.flashsale.FlashSaleDtos.FlashSale;
import com.technest.order.OrderDtos.CheckoutSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.order.OrderService;
import com.technest.order.OrderStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
class FlashSalePurchaseTest {

	private static final long PRICE = 123_456L;
	private static final long SALE_PRICE = 100_000L;
	private static final String LIMIT_MESSAGE = "Bạn chỉ được mua tối đa 2 sản phẩm trong flash sale này";
	private static final String QUOTA_MESSAGE = "Đã hết suất flash sale";
	private static final String STOCK_MESSAGE = "Sản phẩm đã hết hàng";
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	Clock clock;

	@Autowired
	OrderService orders;

	@Value("${app.admin.email}")
	String adminEmail;

	@Value("${app.admin.password}")
	String adminPassword;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String adminToken;
	private String token;
	private long variantId;
	private long itemId;

	@BeforeEach
	void setUp() {
		AuthResponse admin = restTestClient.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", adminEmail, "password", adminPassword)).exchange().expectStatus().isOk()
				.expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(admin).isNotNull();
		adminToken = admin.accessToken();
		token = register();
		variantId = createVariant();
		itemId = createSale(clock.instant().minusSeconds(60), clock.instant().plusSeconds(3600));
	}

	@AfterEach
	void cleanUp() {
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
	void buysAtSalePriceWithoutTouchingCart() {
		long otherVariant = createVariant();
		restTestClient.put().uri("/api/cart/items/{id}", otherVariant)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", 2)).exchange().expectStatus().isOk();
		Cart before = cart();
		OrderDetail order = buy(1);
		assertThat(order.items()).hasSize(1);
		assertThat(order.items().getFirst().variantId()).isEqualTo(variantId);
		assertThat(order.items().getFirst().unitPrice()).isEqualTo(SALE_PRICE);
		assertThat(order.total()).isEqualTo(SALE_PRICE + 30_000L);
		assertThat(jdbcClient.sql("""
				select flash_sale_item_id from order_items
				where order_id = (select id from orders where code = :code)
				""")
				.param("code", order.code()).query(Long.class).single()).isEqualTo(itemId);
		assertCounters(1, 49, 1, 1);
		assertThat(cart()).isEqualTo(before);
	}

	@Test
	void checkoutSummaryForFlashItem() {
		CheckoutSummary initial = summary(2);
		assertThat(initial.cart().items()).hasSize(1);
		var item = initial.cart().items().getFirst();
		assertThat(item.variantId()).isEqualTo(variantId);
		assertThat(item.price()).isEqualTo(SALE_PRICE);
		assertThat(item.compareAtPrice()).isEqualTo(PRICE);
		assertThat(item.quantity()).isEqualTo(2);
		assertThat(item.maxQuantity()).isEqualTo(2);
		assertThat(item.issue()).isNull();
		assertThat(initial.cart().subtotal()).isEqualTo(SALE_PRICE * 2);
		assertThat(initial.cart().totalQuantity()).isEqualTo(2);
		assertThat(initial.cart().hasIssues()).isFalse();
		assertThat(initial.total()).isEqualTo(SALE_PRICE * 2 + 30_000L);
		assertThat(initial.defaultAddress()).isNull();
		assertCounters(0, 50, 0, 0);
		buy(1);
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isEqualTo(1);
		assertThat(summary(1).defaultAddress()).isEqualTo(ADDRESS);
		buy(1);
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isZero();
		assertThat(summary(1).cart().hasIssues()).isTrue();
	}

	@Test
	void checkoutSummaryCapsQuantityByQuotaAndStock() {
		jdbcClient.sql("update flash_sale_items set sold = 9 where id = :id").param("id", itemId).update();
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isEqualTo(1);
		jdbcClient.sql("update flash_sale_items set sold = 10 where id = :id").param("id", itemId).update();
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isZero();
		assertThat(summary(1).cart().items().getFirst().issue()).isNotNull();
		jdbcClient.sql("update flash_sale_items set sold = 0 where id = :id").param("id", itemId).update();
		setStock(1);
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isEqualTo(1);
		setStock(0);
		assertThat(summary(1).cart().items().getFirst().maxQuantity()).isZero();
		assertThat(summary(1).cart().items().getFirst().issue()).isEqualTo(CartIssue.OUT_OF_STOCK);
	}

	@Test
	void twoHundredBuyersTenSlots() throws Exception {
		List<Response> responses = parallelBuyers(200);
		assertResults(responses, 10, QUOTA_MESSAGE);
		assertCounters(10, 40, 10, 10);
	}

	@Test
	void oneUserManyTabs() throws Exception {
		List<Callable<Response>> requests = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			Map<String, Object> request = request(1);
			requests.add(() -> response(post(token, request)));
		}
		assertResults(parallel(requests), 2, LIMIT_MESSAGE);
		assertCounters(2, 48, 2, 2);
	}

	@Test
	void stockBindsBeforeQuota() throws Exception {
		setStock(3);
		assertResults(parallelBuyers(20), 3, STOCK_MESSAGE);
		assertCounters(3, 0, 3, 3);
	}

	@Test
	void outsideWindowIs409() {
		jdbcClient.sql("""
				update flash_sales set starts_at = now() + interval '1 hour', ends_at = now() + interval '2 hours'
				where id = (select flash_sale_id from flash_sale_items where id = :id)
				""")
				.param("id", itemId).update();
		expectProblem(post(token, request(1)), 409, "Flash sale chưa bắt đầu hoặc đã kết thúc");
		restTestClient.get().uri("/api/checkout?flashSaleItemId={id}&quantity=1", itemId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isEqualTo(409);
		jdbcClient.sql("""
				update flash_sales set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'
				where id = (select flash_sale_id from flash_sale_items where id = :id)
				""")
				.param("id", itemId).update();
		expectProblem(post(token, request(1)), 409, "Flash sale chưa bắt đầu hoặc đã kết thúc");
		assertCounters(0, 50, 0, 0);
	}

	@Test
	void limitAndQuantityValidation() {
		expectProblem(post(token, request(3)), 409, LIMIT_MESSAGE);
		post(token, request(0)).expectStatus().isBadRequest();
		post(token, request(-1)).expectStatus().isBadRequest();
		Map<String, Object> missingQuantity = request(1);
		missingQuantity.remove("quantity");
		post(token, missingQuantity).expectStatus().isBadRequest();
		missingQuantity.put("quantity", null);
		post(token, missingQuantity).expectStatus().isBadRequest();
		restTestClient.get().uri("/api/checkout?flashSaleItemId={id}", itemId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isBadRequest();
		restTestClient.get().uri("/api/checkout?flashSaleItemId={id}&quantity=0", itemId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isBadRequest();
		assertCounters(0, 50, 0, 0);
	}

	@Test
	void missingItemAndStaleTotalDoNotChangeCounters() {
		Map<String, Object> missing = request(1);
		missing.put("flashSaleItemId", Long.MAX_VALUE);
		expectProblem(post(token, missing), 404, "Không tìm thấy sản phẩm flash sale");
		Map<String, Object> stale = request(1);
		stale.put("expectedTotal", SALE_PRICE + 30_001L);
		expectProblem(post(token, stale), 409, "Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng");
		assertCounters(0, 50, 0, 0);
	}

	@Test
	void cancelReturnsSlotOnce() {
		OrderDetail first = buy(1);
		buy(1);
		expectProblem(post(token, request(1)), 409, LIMIT_MESSAGE);
		assertCounters(2, 48, 2, 2);
		cancel(first.code()).expectStatus().isOk();
		assertCounters(1, 49, 1, 2);
		cancel(first.code()).expectStatus().isEqualTo(409);
		assertCounters(1, 49, 1, 2);
		buy(1);
		assertCounters(2, 48, 2, 3);
	}

	@Test
	void adminCancellationRestoresWholeQuantityOnce() {
		OrderDetail order = buy(2);
		assertCounters(2, 48, 2, 1);
		adminCancel(order.code()).expectStatus().isOk();
		assertCounters(0, 50, 0, 1);
		adminCancel(order.code()).expectStatus().isEqualTo(409);
		assertCounters(0, 50, 0, 1);
		buy(2);
		assertCounters(2, 48, 2, 2);
	}

	@Test
	void expiredVnpayFlashOrderReturnsSlot() {
		Map<String, Object> request = request(2);
		request.put("paymentMethod", "VNPAY");
		OrderDetail order = post(token, request).expectStatus().isCreated().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(order).isNotNull();
		assertThat(order.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
		assertThat(order.paymentExpiresAt()).isEqualTo(order.createdAt().plusSeconds(900));
		assertCounters(2, 48, 2, 1);
		jdbcClient.sql("update orders set payment_expires_at = now() - interval '1 minute' where code = :code")
				.param("code", order.code()).update();
		orders.cancelExpired(clock.instant());
		assertCounters(0, 50, 0, 1);
		orders.cancelExpired(clock.instant());
		assertCounters(0, 50, 0, 1);
		cancel(order.code()).expectStatus().isEqualTo(409);
		buy(2);
		assertCounters(2, 48, 2, 2);
	}

	@Test
	void replayedRequestDoesNotDoubleCount() throws Exception {
		Map<String, Object> request = request(1);
		List<Response> responses = parallel(List.of(
				() -> response(post(token, request)), () -> response(post(token, request))));
		assertThat(responses).extracting(Response::status).containsExactlyInAnyOrder(201, 200);
		assertThat(responses.getFirst().body()).isEqualTo(responses.getLast().body());
		assertCounters(1, 49, 1, 1);
		// Replays must succeed even after the sale ends and the request's flash fields change.
		jdbcClient.sql("""
				update flash_sales set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'
				where id = (select flash_sale_id from flash_sale_items where id = :id)
				""").param("id", itemId).update();
		request.put("flashSaleItemId", Long.MAX_VALUE);
		request.remove("quantity");
		post(token, request).expectStatus().isOk().expectBody()
				.jsonPath("$.code").isEqualTo(responses.getFirst().body().get("code"));
		assertCounters(1, 49, 1, 1);
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "flash-purchase+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				select id, :sku, 'Flash purchase test variant', '{}'::jsonb, :price, 50
				from products where slug = 'macbook-air-13-m3' returning id
				""").param("sku", "flash-purchase-test-" + UUID.randomUUID()).param("price", PRICE)
				.query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private long createSale(Instant start, Instant end) {
		FlashSale sale = restTestClient.post().uri("/api/admin/flash-sales")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("name", "Giờ vàng công nghệ", "startsAt", start.toString(), "endsAt", end.toString(),
						"items", List.of(Map.of("variantId", variantId, "salePrice", SALE_PRICE, "quota", 10, "perUserLimit", 2))))
				.exchange().expectStatus().isCreated().expectBody(FlashSale.class).returnResult().getResponseBody();
		assertThat(sale).isNotNull();
		return sale.items().getFirst().id();
	}

	private Map<String, Object> request(int quantity) {
		return new HashMap<>(Map.of("clientRequestId", UUID.randomUUID(), "paymentMethod", "COD",
				"shippingAddress", ADDRESS, "expectedTotal", SALE_PRICE * quantity + 30_000L,
				"flashSaleItemId", itemId, "quantity", quantity));
	}

	private OrderDetail buy(int quantity) {
		OrderDetail order = post(token, request(quantity)).expectStatus().isCreated().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private RestTestClient.ResponseSpec post(String accessToken, Map<String, Object> request) {
		return restTestClient.post().uri("/api/orders").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
				.contentType(MediaType.APPLICATION_JSON).body(request).exchange();
	}

	private RestTestClient.ResponseSpec cancel(String code) {
		return restTestClient.post().uri("/api/orders/{code}/cancel", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange();
	}

	private RestTestClient.ResponseSpec adminCancel(String code) {
		return restTestClient.patch().uri("/api/admin/orders/{code}/status", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("status", "CANCELLED")).exchange();
	}

	private CheckoutSummary summary(int quantity) {
		CheckoutSummary summary = restTestClient.get().uri("/api/checkout?flashSaleItemId={id}&quantity={q}", itemId, quantity)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isOk()
				.expectBody(CheckoutSummary.class).returnResult().getResponseBody();
		assertThat(summary).isNotNull();
		return summary;
	}

	private Cart cart() {
		Cart cart = restTestClient.get().uri("/api/cart").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.exchange().expectStatus().isOk().expectBody(Cart.class).returnResult().getResponseBody();
		assertThat(cart).isNotNull();
		return cart;
	}

	private void setStock(int stock) {
		jdbcClient.sql("update product_variants set stock = :stock where id = :id")
				.param("stock", stock).param("id", variantId).update();
	}

	private void assertCounters(int sold, int stock, int usage, int orderCount) {
		assertThat(jdbcClient.sql("select sold from flash_sale_items where id = :id")
				.param("id", itemId).query(Integer.class).single()).isEqualTo(sold);
		assertThat(jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", variantId).query(Integer.class).single()).isEqualTo(stock);
		assertThat(jdbcClient.sql("select coalesce(sum(quantity), 0) from flash_sale_usages where flash_sale_item_id = :id")
				.param("id", itemId).query(Long.class).single()).isEqualTo((long) usage);
		assertThat(jdbcClient.sql("select count(*) from orders where user_id in (:ids)")
				.param("ids", userIds).query(Long.class).single()).isEqualTo((long) orderCount);
	}

	private void expectProblem(RestTestClient.ResponseSpec response, int status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo(detail);
	}

	private Response response(RestTestClient.ResponseSpec response) {
		var result = response.expectBody(Map.class).returnResult();
		assertThat(result.getResponseBody()).isNotNull();
		return new Response(result.getStatus().value(), result.getResponseBody());
	}

	private void assertResults(List<Response> responses, int successes, String detail) {
		assertThat(responses).extracting(Response::status).containsOnly(201, 409);
		assertThat(responses.stream().filter(response -> response.status() == 201).count()).isEqualTo(successes);
		assertThat(responses.stream().filter(response -> response.status() == 409).count()).isEqualTo(responses.size() - successes);
		responses.stream().filter(response -> response.status() == 409)
				.forEach(response -> assertThat(response.body().get("detail")).isEqualTo(detail));
	}

	private List<Response> parallelBuyers(int count) throws Exception {
		// Registration happens before the start gate so only purchases contend for the sale.
		List<String> tokens = new ArrayList<>();
		tokens.add(token);
		for (int i = 1; i < count; i++) {
			tokens.add(register());
		}
		List<Callable<Response>> requests = new ArrayList<>();
		for (String accessToken : tokens) {
			Map<String, Object> request = request(1);
			requests.add(() -> response(post(accessToken, request)));
		}
		return parallel(requests);
	}

	private List<Response> parallel(List<Callable<Response>> requests) throws Exception {
		var executor = Executors.newFixedThreadPool(requests.size());
		CountDownLatch ready = new CountDownLatch(requests.size());
		CountDownLatch start = new CountDownLatch(1);
		List<Future<Response>> futures = new ArrayList<>();
		try {
			for (Callable<Response> request : requests) {
				futures.add(executor.submit(() -> {
					ready.countDown();
					assertThat(start.await(30, TimeUnit.SECONDS)).isTrue();
					return request.call();
				}));
			}
			assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			List<Response> responses = new ArrayList<>();
			for (Future<Response> future : futures) {
				responses.add(future.get(60, TimeUnit.SECONDS));
			}
			return responses;
		}
		finally {
			start.countDown();
			executor.shutdownNow();
			assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
		}
	}

	private record Response(int status, Map<?, ?> body) {
	}

}
