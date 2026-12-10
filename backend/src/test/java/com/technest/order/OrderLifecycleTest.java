package com.technest.order;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.order.OrderDtos.AdminOrderPage;
import com.technest.order.OrderDtos.AdminOrderSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.OrderPage;
import com.technest.order.OrderDtos.OrderSummary;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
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
class OrderLifecycleTest {

	private static final long PRICE = 123_456L;
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");
	private static final String NOT_FOUND_MESSAGE = "Không tìm thấy đơn hàng";
	private static final String TRANSITION_MESSAGE = "Không thể chuyển đơn hàng sang trạng thái này";
	private static final String CONFLICT_MESSAGE = "Đơn hàng vừa được cập nhật, vui lòng tải lại";

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Value("${app.admin.email}")
	String adminEmail;

	@Value("${app.admin.password}")
	String adminPassword;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String token;
	private long productId;
	private long firstVariant;
	private long secondVariant;

	@BeforeEach
	void setUp() {
		token = register();
		productId = jdbcClient.sql("select id from products where slug = 'macbook-air-13-m3'")
				.query(Long.class).single();
		firstVariant = createVariant(100);
		secondVariant = createVariant(100);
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
	void listsOwnOrdersNewestFirst() {
		OrderDetail first = place(1, 0);
		OrderDetail second = place(2, 3);
		OrderDetail third = place(3, 0);

		OrderPage page = list(token, 0);
		assertThat(page.page()).isZero();
		assertThat(page.totalPages()).isEqualTo(1);
		assertThat(page.items()).extracting(OrderSummary::code)
				.containsExactly(third.code(), second.code(), first.code());
		assertThat(page.items()).extracting(OrderSummary::itemCount).containsExactly(3, 5, 1);
		assertThat(page.items().get(1)).isEqualTo(new OrderSummary(second.code(), second.status(), second.total(),
				5, second.items().getFirst().thumbnailUrl(), second.createdAt()));
		assertThat(get(token, second.code())).usingRecursiveComparison().ignoringCollectionOrder().isEqualTo(second);
		OrderPage otherPage = list(register(), 0);
		assertThat(otherPage.items()).isEmpty();
		assertThat(otherPage.totalPages()).isZero();
	}

	@Test
	void paginatesTenOrdersWithNewestIdBreakingTimestampTies() {
		List<String> codes = new ArrayList<>();
		for (int i = 0; i < 11; i++) {
			codes.add(place(1, 0).code());
		}
		jdbcClient.sql("update orders set created_at = '2026-11-11T00:00:00Z' where user_id = :id")
				.param("id", userIds.getFirst()).update();
		Collections.reverse(codes);

		OrderPage first = list(token, 0);
		assertThat(first.page()).isZero();
		assertThat(first.totalPages()).isEqualTo(2);
		assertThat(first.items()).extracting(OrderSummary::code).containsExactlyElementsOf(codes.subList(0, 10));
		OrderPage second = list(token, 1);
		assertThat(second.page()).isEqualTo(1);
		assertThat(second.totalPages()).isEqualTo(2);
		assertThat(second.items()).extracting(OrderSummary::code).containsExactly(codes.getLast());
		assertThat(list(token, 2).items()).isEmpty();
	}

	@Test
	void otherUsersOrderIs404() {
		OrderDetail order = place(2, 0);
		String otherToken = register();
		expectProblem(fetch(otherToken, order.code()), 404, NOT_FOUND_MESSAGE);
		expectProblem(fetch(otherToken, "TNZZZZZZZZ"), 404, NOT_FOUND_MESSAGE);
		expectProblem(cancel(otherToken, order.code()), 404, NOT_FOUND_MESSAGE);
		expectProblem(cancel(otherToken, "TNZZZZZZZZ"), 404, NOT_FOUND_MESSAGE);
		assertThat(get(token, order.code()).status()).isEqualTo(OrderStatus.CONFIRMED);
		assertThat(stock(firstVariant)).isEqualTo(98);
	}

	@Test
	void adminListsOrdersAcrossCustomersWithPaginationAndStatusFilter() {
		String admin = adminToken();
		OrderDetail first = place(1, 0);
		token = register();
		List<String> codes = new ArrayList<>();
		codes.add(first.code());
		for (int i = 0; i < 20; i++) {
			codes.add(place(1, 0).code());
		}
		jdbcClient.sql("update orders set created_at = '2026-11-11T00:00:00Z' where user_id in (:ids)")
				.param("ids", userIds).update();
		Collections.reverse(codes);

		transition(admin, first.code(), "SHIPPING").expectStatus().isOk();
		var firstPage = adminList(admin, "");
		assertThat(firstPage.page()).isZero();
		assertThat(firstPage.totalPages()).isEqualTo(2);
		assertThat(firstPage.items()).extracting(AdminOrderSummary::code)
				.containsExactlyElementsOf(codes.subList(0, 20));
		var secondPage = adminList(admin, "?page=1");
		assertThat(secondPage.page()).isEqualTo(1);
		assertThat(secondPage.items()).extracting(AdminOrderSummary::code).containsExactly(first.code());
		assertThat(adminList(admin, "?page=2").items()).isEmpty();
		var shipping = adminList(admin, "?status=SHIPPING");
		assertThat(shipping.totalPages()).isEqualTo(1);
		assertThat(shipping.items()).containsExactly(new AdminOrderSummary(first.code(), OrderStatus.SHIPPING,
				PaymentMethod.COD, first.total(), Instant.parse("2026-11-11T00:00:00Z")));

		adminGet(admin, "/api/admin/orders/" + first.code()).expectStatus().isOk()
				.expectBody().jsonPath("$.shippingAddress.phone").isEqualTo(ADDRESS.phone())
				.jsonPath("$.status").isEqualTo("SHIPPING");
		adminGet(admin, "/api/admin/orders/" + codes.getFirst()).expectStatus().isOk();
		adminGet(admin, "/api/admin/orders?status=SHIPPING").expectStatus().isOk()
				.expectBody().jsonPath("$.items[0].shippingAddress").doesNotExist();
		adminGet(admin, "/api/admin/orders?status=UNKNOWN").expectStatus().isBadRequest();
		adminGet(admin, "/api/admin/orders?page=-1").expectStatus().isBadRequest();
		adminGet(admin, "/api/admin/orders?page=2147483647").expectStatus().isBadRequest();
		adminGet(admin, "/api/admin/orders/TNZZZZZZZZ").expectStatus().isNotFound();
	}

	@Test
	void adminOrderReadsRequireAdminRole() {
		String code = place(1, 0).code();
		for (String uri : List.of("/api/admin/orders", "/api/admin/orders/" + code)) {
			restTestClient.get().uri(uri).exchange().expectStatus().isUnauthorized();
			adminGet(token, uri).expectStatus().isForbidden();
		}
	}

	@Test
	void cancelRestoresStock() {
		int firstStock = stock(firstVariant);
		int secondStock = stock(secondVariant);
		OrderDetail order = place(2, 3);
		assertThat(stock(firstVariant)).isEqualTo(firstStock - 2);
		assertThat(stock(secondVariant)).isEqualTo(secondStock - 3);

		OrderDetail cancelled = cancel(token, order.code()).expectStatus().isOk().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(cancelled).isNotNull();
		assertThat(cancelled.status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(cancelled.cancelledAt()).isNotNull();
		assertThat(cancelled.cancellable()).isFalse();
		assertThat(get(token, order.code()).status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(get(token, order.code()).cancelledAt()).isNotNull();
		assertThat(stock(firstVariant)).isEqualTo(firstStock);
		assertThat(stock(secondVariant)).isEqualTo(secondStock);
	}

	@Test
	void cancelTwiceIs409AndRestocksOnce() {
		OrderDetail order = place(2, 3);
		cancel(token, order.code()).expectStatus().isOk();
		expectProblem(cancel(token, order.code()), 409, TRANSITION_MESSAGE);
		assertThat(stock(firstVariant)).isEqualTo(100);
		assertThat(stock(secondVariant)).isEqualTo(100);
	}

	@Test
	void adminFlowToDelivered() {
		String adminToken = adminToken();
		OrderDetail order = place(2, 0);
		OrderDetail shipping = transition(adminToken, order.code(), "SHIPPING").expectStatus().isOk()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(shipping).isNotNull();
		assertThat(shipping.status()).isEqualTo(OrderStatus.SHIPPING);
		assertThat(shipping.shippedAt()).isNotNull();
		assertThat(shipping.deliveredAt()).isNull();
		assertThat(shipping.cancellable()).isFalse();
		expectProblem(cancel(token, order.code()), 409, TRANSITION_MESSAGE);

		OrderDetail delivered = transition(adminToken, order.code(), "DELIVERED").expectStatus().isOk()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(delivered).isNotNull();
		assertThat(delivered.status()).isEqualTo(OrderStatus.DELIVERED);
		assertThat(delivered.shippedAt()).isNotNull();
		assertThat(delivered.deliveredAt()).isNotNull();
		assertThat(delivered.cancellable()).isFalse();
		OrderDetail persisted = get(token, order.code());
		assertThat(persisted.status()).isEqualTo(OrderStatus.DELIVERED);
		assertThat(persisted.shippedAt()).isNotNull();
		assertThat(persisted.deliveredAt()).isNotNull();
		expectProblem(cancel(token, order.code()), 409, TRANSITION_MESSAGE);
		assertThat(stock(firstVariant)).isEqualTo(98);
	}

	@Test
	void adminRejectsSkippingStates() {
		String adminToken = adminToken();
		OrderDetail order = place(2, 0);
		expectProblem(transition(adminToken, order.code(), "DELIVERED"), 409, TRANSITION_MESSAGE);
		for (String status : List.of("PAID", "PENDING_PAYMENT", "CONFIRMED")) {
			expectProblem(transition(adminToken, order.code(), status), 400, "Trạng thái không hợp lệ");
		}
		assertThat(get(token, order.code()).status()).isEqualTo(OrderStatus.CONFIRMED);
		assertThat(stock(firstVariant)).isEqualTo(98);
	}

	@Test
	void adminCancelRestoresStockOnce() {
		String adminToken = adminToken();
		OrderDetail order = place(2, 3);
		OrderDetail cancelled = transition(adminToken, order.code(), "CANCELLED").expectStatus().isOk()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(cancelled).isNotNull();
		assertThat(cancelled.status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(cancelled.cancelledAt()).isNotNull();
		assertThat(cancelled.cancellable()).isFalse();
		expectProblem(transition(adminToken, order.code(), "CANCELLED"), 409, TRANSITION_MESSAGE);
		expectProblem(cancel(token, order.code()), 409, TRANSITION_MESSAGE);
		assertThat(stock(firstVariant)).isEqualTo(100);
		assertThat(stock(secondVariant)).isEqualTo(100);
	}

	@Test
	void customerCannotUseAdminEndpoint() {
		OrderDetail order = place(2, 0);
		transition(token, order.code(), "SHIPPING").expectStatus().isForbidden();
		assertThat(get(token, order.code()).status()).isEqualTo(OrderStatus.CONFIRMED);
	}

	@Test
	void concurrentCancelAndShip() throws Exception {
		String adminToken = adminToken();
		for (int i = 0; i < 5; i++) {
			int firstStock = stock(firstVariant);
			int secondStock = stock(secondVariant);
			OrderDetail order = place(2, 3);
			List<OrderResponse> responses = parallel(List.of(
					() -> response(cancel(token, order.code())),
					() -> response(transition(adminToken, order.code(), "SHIPPING"))));
			assertThat(responses).extracting(OrderResponse::status).containsExactlyInAnyOrder(200, 409);
			OrderResponse failure = responses.stream().filter(result -> result.status() == 409).findFirst().orElseThrow();
			assertThat(failure.body().get("detail")).isIn(TRANSITION_MESSAGE, CONFLICT_MESSAGE);
			OrderResponse winner = responses.stream().filter(result -> result.status() == 200).findFirst().orElseThrow();
			OrderDetail persisted = get(token, order.code());
			assertThat(persisted.status().name()).isEqualTo(winner.body().get("status"));
			if (persisted.status() == OrderStatus.CANCELLED) {
				assertThat(persisted.cancelledAt()).isNotNull();
				assertThat(persisted.shippedAt()).isNull();
				assertThat(stock(firstVariant)).isEqualTo(firstStock);
				assertThat(stock(secondVariant)).isEqualTo(secondStock);
			}
			else {
				assertThat(persisted.status()).isEqualTo(OrderStatus.SHIPPING);
				assertThat(persisted.shippedAt()).isNotNull();
				assertThat(persisted.cancelledAt()).isNull();
				assertThat(stock(firstVariant)).isEqualTo(firstStock - 2);
				assertThat(stock(secondVariant)).isEqualTo(secondStock - 3);
			}
		}
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "order-lifecycle+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private String adminToken() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", adminEmail, "password", adminPassword)).exchange().expectStatus().isOk()
				.expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		return auth.accessToken();
	}

	private long createVariant(int stock) {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Order lifecycle test variant', '{}'::jsonb, :price, :stock) returning id
				""").param("product", productId).param("sku", "order-lifecycle-test-" + UUID.randomUUID())
				.param("price", PRICE).param("stock", stock).query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private int stock(long variantId) {
		return jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", variantId).query(Integer.class).single();
	}

	private void put(String accessToken, long variantId, int quantity) {
		restTestClient.put().uri("/api/cart/items/{id}", variantId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", quantity)).exchange().expectStatus().isOk();
	}

	private OrderDetail place(int firstQuantity, int secondQuantity) {
		put(token, firstVariant, firstQuantity);
		if (secondQuantity > 0) {
			put(token, secondVariant, secondQuantity);
		}
		PlaceOrderRequest request = new PlaceOrderRequest(UUID.randomUUID(), PaymentMethod.COD, ADDRESS, null,
				PRICE * (firstQuantity + secondQuantity) + 30_000L);
		OrderDetail order = restTestClient.post().uri("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.body(request).exchange().expectStatus().isCreated().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private OrderPage list(String accessToken, int page) {
		OrderPage orders = restTestClient.get().uri("/api/orders?page={page}", page)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange().expectStatus().isOk()
				.expectBody(OrderPage.class).returnResult().getResponseBody();
		assertThat(orders).isNotNull();
		return orders;
	}

	private AdminOrderPage adminList(String accessToken, String query) {
		return adminGet(accessToken, "/api/admin/orders" + query).expectStatus().isOk()
				.expectBody(AdminOrderPage.class).returnResult().getResponseBody();
	}

	private RestTestClient.ResponseSpec adminGet(String accessToken, String uri) {
		return restTestClient.get().uri(uri).header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange();
	}

	private OrderDetail get(String accessToken, String code) {
		OrderDetail order = fetch(accessToken, code).expectStatus().isOk().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private RestTestClient.ResponseSpec fetch(String accessToken, String code) {
		return restTestClient.get().uri("/api/orders/{code}", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange();
	}

	private RestTestClient.ResponseSpec cancel(String accessToken, String code) {
		return restTestClient.post().uri("/api/orders/{code}/cancel", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange();
	}

	private RestTestClient.ResponseSpec transition(String accessToken, String code, String status) {
		return restTestClient.patch().uri("/api/admin/orders/{code}/status", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("status", status)).exchange();
	}

	private void expectProblem(RestTestClient.ResponseSpec response, int status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo(detail);
	}

	private OrderResponse response(RestTestClient.ResponseSpec response) {
		var result = response.expectBody(Map.class).returnResult();
		assertThat(result.getResponseBody()).isNotNull();
		return new OrderResponse(result.getStatus().value(), result.getResponseBody());
	}

	private List<OrderResponse> parallel(List<Callable<OrderResponse>> requests) throws Exception {
		ExecutorService executor = Executors.newFixedThreadPool(requests.size());
		CountDownLatch ready = new CountDownLatch(requests.size());
		CountDownLatch start = new CountDownLatch(1);
		List<Future<OrderResponse>> futures = new ArrayList<>();
		try {
			for (Callable<OrderResponse> request : requests) {
				futures.add(executor.submit(() -> {
					ready.countDown();
					assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
					return request.call();
				}));
			}
			assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			List<OrderResponse> responses = new ArrayList<>();
			for (Future<OrderResponse> future : futures) {
				responses.add(future.get(30, TimeUnit.SECONDS));
			}
			return responses;
		}
		finally {
			start.countDown();
			executor.shutdownNow();
			assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
		}
	}

	private record OrderResponse(int status, Map<?, ?> body) {
	}

}
