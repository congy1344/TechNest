package com.technest.order;

import java.util.ArrayList;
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
import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartItem;
import com.technest.order.OrderDtos.CheckoutSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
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
class CheckoutTest {

	private static final long PRICE = 123_456L;
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");
	private static final String STOCK_MESSAGE = "Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ";

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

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
	void placesCodOrderAndClearsCart() {
		put(token, firstVariant, 2);
		put(token, secondVariant, 3);
		Cart cart = cart(token);
		PlaceOrderRequest request = request(UUID.randomUUID(), cart.subtotal() + 30_000L);

		OrderDetail order = post(token, request).expectStatus().isCreated().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(order).isNotNull();
		assertThat(order.code()).matches("^TN[2-9A-HJKMNP-Z]{8}$");
		assertThat(order.status()).isEqualTo(OrderStatus.CONFIRMED);
		assertThat(order.paymentMethod()).isEqualTo(PaymentMethod.COD);
		assertThat(order.subtotal()).isEqualTo(cart.subtotal());
		assertThat(order.shippingFee()).isEqualTo(30_000L);
		assertThat(order.total()).isEqualTo(cart.subtotal() + 30_000L);
		assertThat(order.shippingAddress()).isEqualTo(ADDRESS);
		assertThat(order.note()).isEqualTo(request.note());
		assertThat(order.createdAt()).isNotNull();
		assertThat(order.paidAt()).isNull();
		assertThat(order.paymentExpiresAt()).isNull();
		assertThat(order.shippedAt()).isNull();
		assertThat(order.deliveredAt()).isNull();
		assertThat(order.cancelledAt()).isNull();
		assertThat(order.cancellable()).isTrue();
		assertThat(order.items()).hasSize(2);
		for (CartItem item : cart.items()) {
			assertThat(order.items()).contains(new OrderDtos.OrderItem(item.variantId(), item.productSlug(),
					item.productName(), item.variantName(), item.sku(), item.thumbnailUrl(), item.price(),
					item.quantity(), item.price() * item.quantity()));
		}
		assertThat(stock(firstVariant)).isEqualTo(98);
		assertThat(stock(secondVariant)).isEqualTo(97);
		assertThat(cart(token).items()).isEmpty();
		assertThat(orderCount()).isEqualTo(1);

		jdbcClient.sql("update product_variants set price = price + 1, name = 'Changed' where id = :id")
				.param("id", firstVariant).update();
		OrderDetail replay = post(token, request).expectStatus().isOk().expectBody(OrderDetail.class)
				.returnResult().getResponseBody();
		assertThat(replay).usingRecursiveComparison().ignoringCollectionOrder().isEqualTo(order);
	}

	@Test
	void checkoutSummaryPrefillsLatestAddress() {
		CheckoutSummary initial = summary(token);
		assertThat(initial.defaultAddress()).isNull();
		assertThat(initial.cart().items()).isEmpty();
		assertThat(initial.shippingFee()).isEqualTo(30_000L);
		assertThat(initial.total()).isEqualTo(initial.cart().subtotal() + initial.shippingFee());
		put(token, firstVariant, 2);
		CheckoutSummary filled = summary(token);
		assertThat(filled.cart()).isEqualTo(cart(token));
		assertThat(filled.total()).isEqualTo(PRICE * 2 + 30_000L);
		post(token, request(UUID.randomUUID(), filled.total())).expectStatus().isCreated();
		assertThat(summary(token).defaultAddress()).isEqualTo(ADDRESS);

		ShippingAddress latest = new ShippingAddress("Trần Bình", "0987654321", "Đà Nẵng",
				"Phường Hải Châu", "34 Bạch Đằng");
		put(token, secondVariant, 1);
		post(token, new PlaceOrderRequest(UUID.randomUUID(), PaymentMethod.COD, latest, null,
				PRICE + 30_000L)).expectStatus().isCreated();
		assertThat(summary(token).defaultAddress()).isEqualTo(latest);
		assertThat(summary(register()).defaultAddress()).isNull();
	}

	@Test
	void sameClientRequestIdReturnsSameOrder() throws Exception {
		put(token, firstVariant, 2);
		PlaceOrderRequest request = request(UUID.randomUUID(), PRICE * 2 + 30_000L);
		List<OrderResponse> responses = parallel(List.of(
				() -> response(post(token, request)), () -> response(post(token, request))));
		assertThat(responses).extracting(OrderResponse::status).containsExactlyInAnyOrder(201, 200);
		assertThat(responses.getFirst().body().get("code")).isNotNull();
		assertThat(responses.getFirst().body()).isEqualTo(responses.getLast().body());
		assertThat(orderCount()).isEqualTo(1);
		assertThat(stock(firstVariant)).isEqualTo(98);
		assertThat(cart(token).items()).isEmpty();
	}

	@Test
	void lastUnitSoldOnce() throws Exception {
		setStock(firstVariant, 1);
		List<String> tokens = new ArrayList<>();
		tokens.add(token);
		for (int i = 1; i < 20; i++) {
			tokens.add(register());
		}
		List<Callable<OrderResponse>> requests = new ArrayList<>();
		for (String accessToken : tokens) {
			put(accessToken, firstVariant, 1);
			PlaceOrderRequest request = request(UUID.randomUUID(), PRICE + 30_000L);
			requests.add(() -> response(post(accessToken, request)));
		}
		List<OrderResponse> responses = parallel(requests);
		assertThat(responses).extracting(OrderResponse::status).containsOnly(201, 409);
		assertThat(responses.stream().filter(result -> result.status() == 201).count()).isEqualTo(1);
		assertThat(responses.stream().filter(result -> result.status() == 409).count()).isEqualTo(19);
		assertThat(stock(firstVariant)).isZero();
		assertThat(orderCount()).isEqualTo(1);
		for (int i = 0; i < responses.size(); i++) {
			Cart remaining = cart(tokens.get(i));
			if (responses.get(i).status() == 409) {
				assertThat(responses.get(i).body().get("detail")).isEqualTo(STOCK_MESSAGE);
				assertThat(remaining.items()).extracting(CartItem::variantId).containsExactly(firstVariant);
				assertThat(remaining.items().getFirst().quantity()).isEqualTo(1);
			}
			else {
				assertThat(remaining.items()).isEmpty();
			}
		}
	}

	@Test
	void overlappingOrdersDoNotDeadlock() throws Exception {
		String otherToken = register();
		for (int i = 0; i < 10; i++) {
			put(token, firstVariant, 1);
			put(token, secondVariant, 1);
			put(otherToken, secondVariant, 1);
			put(otherToken, firstVariant, 1);
			assertThat(cart(token).items()).extracting(CartItem::variantId)
					.containsExactly(secondVariant, firstVariant);
			assertThat(cart(otherToken).items()).extracting(CartItem::variantId)
					.containsExactly(firstVariant, secondVariant);
			List<OrderResponse> responses = parallel(List.of(
					() -> response(post(token, request(UUID.randomUUID(), PRICE * 2 + 30_000L))),
					() -> response(post(otherToken, request(UUID.randomUUID(), PRICE * 2 + 30_000L)))));
			assertThat(responses).extracting(OrderResponse::status).containsExactly(201, 201);
		}
		assertThat(orderCount()).isEqualTo(20);
		assertThat(stock(firstVariant)).isEqualTo(80);
		assertThat(stock(secondVariant)).isEqualTo(80);
		assertThat(cart(token).items()).isEmpty();
		assertThat(cart(otherToken).items()).isEmpty();
	}

	@Test
	void rejectsStaleTotal() {
		put(token, firstVariant, 2);
		put(token, secondVariant, 1);
		Cart before = cart(token);
		expectProblem(post(token, request(UUID.randomUUID(), before.subtotal() + 30_001L)),
				409, "Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng");
		assertThat(cart(token)).isEqualTo(before);
		assertThat(stock(firstVariant)).isEqualTo(100);
		assertThat(stock(secondVariant)).isEqualTo(100);
		assertThat(orderCount()).isZero();
	}

	@Test
	void rejectsCartWithIssues() {
		put(token, firstVariant, 2);
		put(token, secondVariant, 1);
		setStock(firstVariant, 1);
		Cart before = cart(token);
		expectProblem(post(token, request(UUID.randomUUID(), PRICE * 3 + 30_000L)), 409, STOCK_MESSAGE);
		assertThat(cart(token)).isEqualTo(before);
		assertThat(stock(firstVariant)).isEqualTo(1);
		assertThat(stock(secondVariant)).isEqualTo(100);
		assertThat(orderCount()).isZero();
	}

	@Test
	void rejectsEmptyCart() {
		expectProblem(post(token, request(UUID.randomUUID(), 30_000L)), 409, "Giỏ hàng đang trống");
		assertThat(orderCount()).isZero();
	}

	@Test
	void validatesAddress() {
		put(token, firstVariant, 1);
		ShippingAddress invalid = new ShippingAddress(ADDRESS.recipientName(), "12345", ADDRESS.province(),
				ADDRESS.ward(), ADDRESS.addressLine());
		expectProblem(post(token, new PlaceOrderRequest(UUID.randomUUID(), PaymentMethod.COD, invalid, null,
				PRICE + 30_000L)), 400, "Số điện thoại không hợp lệ");
		assertThat(stock(firstVariant)).isEqualTo(100);
		assertThat(cart(token).totalQuantity()).isEqualTo(1);
		assertThat(orderCount()).isZero();
	}

	@Test
	void vnpayOrderAwaitsPayment() {
		put(token, firstVariant, 1);
		OrderDetail order = post(token, new PlaceOrderRequest(UUID.randomUUID(), PaymentMethod.VNPAY, ADDRESS, null,
				PRICE + 30_000L)).expectStatus().isCreated().expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		assertThat(order.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
		assertThat(order.paymentMethod()).isEqualTo(PaymentMethod.VNPAY);
		assertThat(order.paymentExpiresAt()).isEqualTo(order.createdAt().plusSeconds(15 * 60));
		assertThat(order.cancellable()).isTrue();
		assertThat(stock(firstVariant)).isEqualTo(99);
		assertThat(cart(token).items()).isEmpty();
		assertThat(orderCount()).isEqualTo(1);
	}

	@Test
	void requiresLogin() {
		restTestClient.get().uri("/api/checkout").exchange().expectStatus().isUnauthorized();
		restTestClient.post().uri("/api/orders").contentType(MediaType.APPLICATION_JSON)
				.body(request(UUID.randomUUID(), 30_000L)).exchange().expectStatus().isUnauthorized();
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "checkout+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private long createVariant(int stock) {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Checkout test variant', '{}'::jsonb, :price, :stock) returning id
				""").param("product", productId).param("sku", "checkout-test-" + UUID.randomUUID())
				.param("price", PRICE).param("stock", stock).query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private int stock(long variantId) {
		return jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", variantId).query(Integer.class).single();
	}

	private void setStock(long variantId, int stock) {
		jdbcClient.sql("update product_variants set stock = :stock where id = :id")
				.param("id", variantId).param("stock", stock).update();
	}

	private long orderCount() {
		return jdbcClient.sql("select count(*) from orders where user_id in (:ids)")
				.param("ids", userIds).query(Long.class).single();
	}

	private void put(String accessToken, long variantId, int quantity) {
		restTestClient.put().uri("/api/cart/items/{id}", variantId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", quantity)).exchange().expectStatus().isOk();
	}

	private Cart cart(String accessToken) {
		Cart cart = restTestClient.get().uri("/api/cart").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
				.exchange().expectStatus().isOk().expectBody(Cart.class).returnResult().getResponseBody();
		assertThat(cart).isNotNull();
		return cart;
	}

	private CheckoutSummary summary(String accessToken) {
		CheckoutSummary summary = restTestClient.get().uri("/api/checkout")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange().expectStatus().isOk()
				.expectBody(CheckoutSummary.class).returnResult().getResponseBody();
		assertThat(summary).isNotNull();
		return summary;
	}

	private PlaceOrderRequest request(UUID clientRequestId, long expectedTotal) {
		return new PlaceOrderRequest(clientRequestId, PaymentMethod.COD, ADDRESS, "Giao giờ hành chính", expectedTotal);
	}

	private RestTestClient.ResponseSpec post(String accessToken, PlaceOrderRequest request) {
		return restTestClient.post().uri("/api/orders").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
				.contentType(MediaType.APPLICATION_JSON).body(request).exchange();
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
