package com.technest.review;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class ReviewTest {

	private final String slug = "review-" + UUID.randomUUID();
	private final String publicPath = "/api/catalog/products/" + slug + "/reviews";
	private final String writePath = "/api/reviews/" + slug;

	@Autowired RestTestClient client;
	@Autowired JdbcClient jdbc;

	private AuthResponse buyer;
	private AuthResponse other;
	private long productId;
	private long variantId;

	@BeforeEach
	void setUp() {
		buyer = register();
		other = register();
		productId = jdbc.sql("""
				insert into products (slug, name, brand_id, category_id, description)
				select :slug, 'Sản phẩm kiểm thử', brand_id, category_id, '' from products limit 1
				returning id
				""").param("slug", slug).query(Long.class).single();
		variantId = jdbc.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Bản tiêu chuẩn', '{}', 100000, 5) returning id
				""").param("product", productId).param("sku", slug).query(Long.class).single();
	}

	@AfterEach
	void cleanUp() {
		jdbc.sql("delete from product_reviews where product_id = :product").param("product", productId).update();
		for (AuthResponse customer : new AuthResponse[] {buyer, other}) {
			if (customer != null) {
				jdbc.sql("delete from orders where user_id = :user").param("user", customer.user().id()).update();
				jdbc.sql("delete from users where id = :user").param("user", customer.user().id()).update();
			}
		}
		jdbc.sql("delete from products where id = :product").param("product", productId).update();
	}

	@Test
	void requiresDeliveryOfTheSameProductAndAuthorization() {
		client.get().uri(publicPath).exchange().expectStatus().isOk().expectBody()
				.jsonPath("$.total").isEqualTo(0).jsonPath("$.items").isEmpty();
		client.get().uri(writePath + "/eligibility").exchange().expectStatus().isUnauthorized();
		post(null, Map.of("rating", 5)).expectStatus().isUnauthorized();
		order(buyer, "SHIPPING", variantId);
		order(buyer, "CANCELLED", variantId);
		order(other, "DELIVERED", variantId);
		long unrelatedVariant = jdbc.sql("select id from product_variants where product_id <> :product limit 1")
				.param("product", productId).query(Long.class).single();
		order(buyer, "DELIVERED", unrelatedVariant);
		eligibility(buyer, "DELIVERY_REQUIRED");
		post(buyer, Map.of("rating", 5)).expectStatus().isForbidden();
		eligibility(other, "ELIGIBLE");
		client.get().uri(publicPath + "?page=-1").exchange().expectStatus().isBadRequest();
		jdbc.sql("update products set archived = true where id = :id").param("id", productId).update();
		client.get().uri(publicPath).exchange().expectStatus().isNotFound();
		post(other, Map.of("rating", 5)).expectStatus().isNotFound();
	}

	@Test
	void validatesInputAndPublishesOnlyReviewDetails() {
		order(buyer, "DELIVERED", variantId);
		order(other, "DELIVERED", variantId);
		eligibility(buyer, "ELIGIBLE");
		for (Object rating : new Object[] {0, 6, 3.5}) {
			post(buyer, Map.of("rating", rating)).expectStatus().isBadRequest();
		}
		post(buyer, Map.of("comment", "Thiếu số sao")).expectStatus().isBadRequest();
		post(buyer, Map.of("rating", 5, "comment", "a".repeat(1001))).expectStatus().isBadRequest();
		post(buyer, Map.of("rating", 5, "comment", "a\u0000b")).expectStatus().isBadRequest();
		post(buyer, Map.of("rating", 5, "comment", "  Chất lượng tốt  ")).expectStatus().isCreated()
				.expectBody().jsonPath("$.comment").isEqualTo("Chất lượng tốt");
		eligibility(buyer, "ALREADY_REVIEWED");
		post(buyer, Map.of("rating", 1)).expectStatus().isEqualTo(409);
		post(other, Map.of("rating", 4, "comment", "   ")).expectStatus().isCreated()
				.expectBody().jsonPath("$.comment").isEmpty();
		client.get().uri(publicPath).exchange().expectStatus().isOk().expectBody()
				.jsonPath("$.total").isEqualTo(2).jsonPath("$.averageRating").isEqualTo(4.5)
				.jsonPath("$.items[0].rating").isEqualTo(4)
				.jsonPath("$.items[1].comment").isEqualTo("Chất lượng tốt")
				.jsonPath("$.items[1].userId").doesNotHaveJsonPath()
				.jsonPath("$.items[1].createdAt").isNotEmpty();
		client.get().uri(publicPath + "?page=1").exchange().expectStatus().isOk().expectBody()
				.jsonPath("$.items").isEmpty().jsonPath("$.total").isEqualTo(2);
	}

	@Test
	void simultaneousSubmissionsWriteOneReview() throws Exception {
		order(buyer, "DELIVERED", variantId);
		order(buyer, "DELIVERED", variantId);
		var ready = new CountDownLatch(2);
		try (var executor = Executors.newFixedThreadPool(2)) {
			Callable<Integer> submit = () -> {
				ready.countDown();
				assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
				return post(buyer, Map.of("rating", 5)).returnResult(String.class).getStatus().value();
			};
			var first = executor.submit(submit);
			var second = executor.submit(submit);
			assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
					.containsExactlyInAnyOrder(201, 409);
		}
		client.get().uri(publicPath).exchange().expectStatus().isOk().expectBody().jsonPath("$.total").isEqualTo(1);
	}

	private AuthResponse register() {
		return client.post().uri("/api/auth/register")
				.body(Map.of("email", UUID.randomUUID() + "@example.test", "password", "Password@123", "fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
	}

	private void eligibility(AuthResponse customer, String status) {
		client.get().uri(writePath + "/eligibility").headers(h -> h.setBearerAuth(customer.accessToken()))
				.exchange().expectStatus().isOk().expectBody().jsonPath("$.status").isEqualTo(status);
	}

	private RestTestClient.ResponseSpec post(AuthResponse customer, Map<String, ?> input) {
		return client.post().uri(writePath)
				.headers(headers -> {
					if (customer != null) headers.setBearerAuth(customer.accessToken());
				}).body(input).exchange();
	}

	private void order(AuthResponse customer, String status, long variant) {
		UUID request = UUID.randomUUID();
		long orderId = jdbc.sql("""
				insert into orders (code, user_id, status, payment_method, subtotal, shipping_fee, total,
					recipient_name, phone, province, ward, address_line, client_request_id, delivered_at)
				values (:code, :user, :status, 'COD', 100000, 0, 100000, 'Nguyễn An', '0912345678',
					'Hà Nội', 'Ba Đình', '12 Phố Mới', :request, case when :status = 'DELIVERED' then now() end)
				returning id
				""").param("code", "TN" + request.toString().substring(0, 8)).param("user", customer.user().id())
				.param("status", status).param("request", request).query(Long.class).single();
		jdbc.sql("""
				insert into order_items (order_id, variant_id, product_slug, product_name, variant_name, sku, unit_price, quantity)
				select :orderId, v.id, p.slug, p.name, v.name, v.sku, v.price, 1
				from product_variants v join products p on p.id = v.product_id where v.id = :variant
				""").param("orderId", orderId).param("variant", variant).update();
	}
}
