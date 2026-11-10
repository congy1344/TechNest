package com.technest.cart;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartItem;
import com.technest.cart.CartDtos.CartLine;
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
class CartApiTest {

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String token;
	private long seedVariant;
	private long seedProduct;
	private long seedPrice;
	private long lowStockVariant;
	private long outOfStockVariant;

	@BeforeEach
	void setUp() {
		token = register();
		seedVariant = jdbcClient.sql("""
				select v.id from product_variants v join products p on p.id = v.product_id
				where v.stock >= 10 and p.slug = 'macbook-air-13-m3' order by v.id limit 1
				""").query(Long.class).single();
		seedProduct = jdbcClient.sql("select product_id from product_variants where id = :id")
				.param("id", seedVariant).query(Long.class).single();
		seedPrice = jdbcClient.sql("select price from product_variants where id = :id")
				.param("id", seedVariant).query(Long.class).single();
		lowStockVariant = createVariant(2);
		outOfStockVariant = createVariant(0);
	}

	@AfterEach
	void cleanUp() {
		if (!userIds.isEmpty()) {
			jdbcClient.sql("delete from users where id in (:ids)").param("ids", userIds).update();
		}
		if (!variantIds.isEmpty()) {
			jdbcClient.sql("delete from product_variants where id in (:ids)").param("ids", variantIds).update();
		}
	}

	@Test
	void requiresAuth() {
		restTestClient.get().uri("/api/cart").exchange().expectStatus().isUnauthorized();
		putWithoutToken(seedVariant, 1).expectStatus().isUnauthorized();
		restTestClient.delete().uri("/api/cart/items/{id}", seedVariant).exchange()
				.expectStatus().isUnauthorized();
		restTestClient.post().uri("/api/cart/merge").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("items", List.of())).exchange().expectStatus().isUnauthorized();
	}

	@Test
	void setGetRemove() {
		Cart cart = cart(put(seedVariant, 2));
		assertThat(cart.totalQuantity()).isEqualTo(2);
		assertThat(cart.subtotal()).isEqualTo(seedPrice * 2);
		assertThat(cart.hasIssues()).isFalse();
		assertThat(cart.items()).hasSize(1);
		assertThat(cart.items().getFirst().issue()).isNull();
		assertThat(cart.items().getFirst().maxQuantity()).isEqualTo(10);
		assertThat(get(token)).isEqualTo(cart);

		cart = cart(put(seedVariant, 3));
		assertThat(cart.items()).hasSize(1);
		assertThat(cart.items().getFirst().quantity()).isEqualTo(3);
		assertThat(cart.totalQuantity()).isEqualTo(3);
		assertThat(cart.subtotal()).isEqualTo(seedPrice * 3);

		cart = cart(remove(seedVariant));
		assertThat(cart.items()).isEmpty();
		assertThat(cart.totalQuantity()).isZero();
		assertThat(cart.subtotal()).isZero();
		assertThat(cart.hasIssues()).isFalse();
		assertThat(cart(remove(seedVariant)).items()).isEmpty();
		assertThat(get(token).items()).isEmpty();
	}

	@Test
	void validation() {
		for (int quantity : new int[] { 0, 11 }) {
			expectProblem(put(seedVariant, quantity), 400, "Số lượng phải từ 1 đến 10");
		}
		expectProblem(put(999999999L, 1), 404, "Không tìm thấy sản phẩm");
		expectProblem(put(outOfStockVariant, 1), 409, "Sản phẩm đã hết hàng");
		expectProblem(put(lowStockVariant, 3), 409, "Chỉ còn 2 sản phẩm");
		assertThat(get(token).items()).isEmpty();
	}

	@Test
	void nestedQuantityValidation() {
		for (int quantity : new int[] { 0, 11 }) {
			List<CartLine> lines = List.of(new CartLine(seedVariant, quantity));
			expectProblem(merge(lines), 400, "Số lượng phải từ 1 đến 10");
			expectProblem(preview(lines), 400, "Số lượng phải từ 1 đến 10");
		}
	}

	@Test
	void pricesComeFromDatabase() {
		Cart cart = cart(restTestClient.put().uri("/api/cart/items/{id}", seedVariant)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", 1, "price", 1)).exchange());
		assertThat(cart.items().getFirst().price()).isEqualTo(seedPrice);
		assertThat(cart.subtotal()).isEqualTo(seedPrice);
	}

	@Test
	void concurrentAddsDoNotFail() throws Exception {
		ExecutorService executor = Executors.newFixedThreadPool(10);
		CountDownLatch ready = new CountDownLatch(10);
		CountDownLatch start = new CountDownLatch(1);
		List<Future<?>> requests = new ArrayList<>();
		try {
			for (int i = 0; i < 10; i++) {
				requests.add(executor.submit(() -> {
					ready.countDown();
					assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
					put(seedVariant, 1).expectStatus().isOk();
					return null;
				}));
			}
			assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			for (Future<?> request : requests) {
				request.get(30, TimeUnit.SECONDS);
			}
		}
		finally {
			start.countDown();
			executor.shutdownNow();
			assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
		}
		Cart cart = get(token);
		assertThat(cart.items()).hasSize(1);
		assertThat(cart.items().getFirst().quantity()).isEqualTo(1);
		assertThat(cart.totalQuantity()).isEqualTo(1);
	}

	@Test
	void mergeSumsAndCaps() {
		put(seedVariant, 4).expectStatus().isOk();
		Cart cart = cart(merge(List.of(new CartLine(seedVariant, 9), new CartLine(lowStockVariant, 5),
				new CartLine(999999999L, 1), new CartLine(outOfStockVariant, 1))));
		assertThat(cart.items()).extracting(CartItem::variantId)
				.containsExactly(lowStockVariant, seedVariant);
		assertThat(cart.items().getFirst().quantity()).isEqualTo(2);
		assertThat(cart.items().getFirst().maxQuantity()).isEqualTo(2);
		assertThat(cart.items().getLast().quantity()).isEqualTo(10);
		assertThat(cart.totalQuantity()).isEqualTo(12);
		assertThat(cart.hasIssues()).isFalse();
		assertThat(get(token)).isEqualTo(cart);
	}

	@Test
	void stockDropFlagsIssue() {
		put(lowStockVariant, 2).expectStatus().isOk();
		put(seedVariant, 1).expectStatus().isOk();
		jdbcClient.sql("update product_variants set stock = 1 where id = :id")
				.param("id", lowStockVariant).update();
		Cart cart = get(token);
		CartItem affected = cart.items().stream().filter(item -> item.variantId() == lowStockVariant)
				.findFirst().orElseThrow();
		assertThat(affected.issue()).hasToString("INSUFFICIENT_STOCK");
		assertThat(affected.quantity()).isEqualTo(2);
		assertThat(affected.stock()).isEqualTo(1);
		assertThat(affected.maxQuantity()).isEqualTo(1);
		assertThat(cart.hasIssues()).isTrue();
		assertThat(cart.totalQuantity()).isEqualTo(3);
		assertThat(cart.subtotal()).isEqualTo(seedPrice);

		jdbcClient.sql("update product_variants set stock = 0 where id = :id")
				.param("id", lowStockVariant).update();
		assertThat(get(token).items().stream().filter(item -> item.variantId() == lowStockVariant)
				.findFirst().orElseThrow().issue()).hasToString("OUT_OF_STOCK");
	}

	@Test
	void cartsAreIsolated() {
		put(seedVariant, 2).expectStatus().isOk();
		String otherToken = register();
		assertThat(get(otherToken).items()).isEmpty();
		restTestClient.delete().uri("/api/cart/items/{id}", seedVariant)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken).exchange().expectStatus().isOk();
		assertThat(get(token).totalQuantity()).isEqualTo(2);
	}

	@Test
	void previewIsPublic() {
		Cart cart = cart(preview(List.of(new CartLine(seedVariant, 2), new CartLine(999999999L, 1),
				new CartLine(outOfStockVariant, 1))));
		assertThat(cart.items()).extracting(CartItem::variantId).containsExactly(seedVariant, outOfStockVariant);
		assertThat(cart.items().getFirst().issue()).isNull();
		assertThat(cart.items().getLast().issue()).hasToString("OUT_OF_STOCK");
		assertThat(cart.items().getLast().maxQuantity()).isZero();
		assertThat(cart.items().getLast().compareAtPrice()).isNull();
		assertThat(cart.hasIssues()).isTrue();
		assertThat(cart.totalQuantity()).isEqualTo(3);
		assertThat(cart.subtotal()).isEqualTo(seedPrice * 2);
		assertThat(get(token).items()).isEmpty();
		Cart reversed = cart(preview(List.of(new CartLine(outOfStockVariant, 1), new CartLine(seedVariant, 2))));
		assertThat(reversed.items()).extracting(CartItem::variantId).containsExactly(outOfStockVariant, seedVariant);
		assertThat(cart(preview(List.of())).items()).isEmpty();
	}

	@Test
	void updatesKeepOriginalOrder() {
		put(seedVariant, 1).expectStatus().isOk();
		put(lowStockVariant, 1).expectStatus().isOk();
		Cart cart = cart(put(seedVariant, 2));
		assertThat(cart.items()).extracting(CartItem::variantId).containsExactly(lowStockVariant, seedVariant);
	}

	@Test
	void lineLimitAndMergeRollback() {
		List<CartLine> lines = new ArrayList<>();
		for (int i = 0; i < 50; i++) {
			lines.add(new CartLine(createVariant(2), 1));
		}
		assertThat(cart(merge(lines)).items()).hasSize(50);
		expectProblem(put(seedVariant, 1), 409, "Giỏ hàng tối đa 50 sản phẩm");
		assertThat(cart(put(lines.getFirst().variantId(), 2)).items()).hasSize(50);
		expectProblem(merge(List.of(new CartLine(lines.getLast().variantId(), 1), new CartLine(seedVariant, 1))),
				409, "Giỏ hàng tối đa 50 sản phẩm");
		Cart cart = get(token);
		assertThat(cart.items()).hasSize(50);
		assertThat(cart.items().stream().filter(item -> item.variantId() == lines.getLast().variantId())
				.findFirst().orElseThrow().quantity()).isEqualTo(1);
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "cart+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private long createVariant(int stock) {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Cart test variant', '{}'::jsonb, 123456, :stock) returning id
				""").param("product", seedProduct).param("sku", "cart-test-" + UUID.randomUUID())
				.param("stock", stock).query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private RestTestClient.ResponseSpec putWithoutToken(long variantId, int quantity) {
		return restTestClient.put().uri("/api/cart/items/{id}", variantId).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", quantity)).exchange();
	}

	private RestTestClient.ResponseSpec put(long variantId, int quantity) {
		return restTestClient.put().uri("/api/cart/items/{id}", variantId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("quantity", quantity)).exchange();
	}

	private RestTestClient.ResponseSpec remove(long variantId) {
		return restTestClient.delete().uri("/api/cart/items/{id}", variantId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange();
	}

	private RestTestClient.ResponseSpec merge(List<CartLine> lines) {
		return restTestClient.post().uri("/api/cart/merge").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).body(Map.of("items", lines)).exchange();
	}

	private RestTestClient.ResponseSpec preview(List<CartLine> lines) {
		return restTestClient.post().uri("/api/catalog/cart/preview").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("items", lines)).exchange();
	}

	private Cart get(String accessToken) {
		return cart(restTestClient.get().uri("/api/cart")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange());
	}

	private Cart cart(RestTestClient.ResponseSpec response) {
		Cart cart = response.expectStatus().isOk().expectBody(Cart.class).returnResult().getResponseBody();
		assertThat(cart).isNotNull();
		return cart;
	}

	private void expectProblem(RestTestClient.ResponseSpec response, int status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo(detail);
	}

}
