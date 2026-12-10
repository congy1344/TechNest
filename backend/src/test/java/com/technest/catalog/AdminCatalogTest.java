package com.technest.catalog;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.catalog.AdminCatalogDtos.*;
import com.technest.catalog.CatalogDtos.CategoryResponse;
import com.technest.catalog.CatalogDtos.VariantResponse;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.order.PaymentMethod;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class AdminCatalogTest {

	private static final String ROOT = "/api/admin/products";
	private static final long PRICE = 100_000;
	private static final ShippingAddress ADDRESS = new ShippingAddress("Nguyễn An", "0912345678", "Hà Nội", "Ba Đình", "12 Phố Mới");
	private final String slug = "product-admin-" + UUID.randomUUID();
	private final String sku = "CAT-" + UUID.randomUUID();
	private final String name = "Bàn phím thử " + slug.substring(slug.length() - 12);

	@Autowired RestTestClient client;
	@Autowired JdbcClient jdbc;
	@Value("${app.admin.email}") String adminEmail;
	@Value("${app.admin.password}") String adminPassword;

	private AuthResponse customer;
	private String admin;

	@BeforeEach
	void authenticate() {
		admin = call(HttpMethod.POST, "/api/auth/login", null, Map.of("email", adminEmail, "password", adminPassword))
				.expectStatus().isOk().expectBody(AuthResponse.class).returnResult().getResponseBody().accessToken();
		customer = call(HttpMethod.POST, "/api/auth/register", null,
				Map.of("email", slug + "@example.test", "password", "Password@123", "fullName", "Nguyễn An"))
				.expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
	}

	@AfterEach
	void clean() {
		if (customer != null) {
			jdbc.sql("delete from orders where user_id = :id").param("id", customer.user().id()).update();
			jdbc.sql("delete from users where id = :id").param("id", customer.user().id()).update();
		}
		jdbc.sql("delete from flash_sales where name = :name").param("name", slug).update();
		jdbc.sql("""
				delete from stock_adjustments where variant_id in (select v.id from product_variants v
				join products p on p.id = v.product_id where p.slug = :slug)
				""").param("slug", slug).update();
		jdbc.sql("delete from products where slug = :slug").param("slug", slug).update();
	}

	@Test
	void validatesAdminProductAndVariantWritesAndFindsByNameOrSku() {
		call(HttpMethod.GET, ROOT, null, null).expectStatus().isUnauthorized();
		call(HttpMethod.POST, ROOT, customer.accessToken(), new CreateProduct(slug, input(name))).expectStatus().isForbidden();
		call(HttpMethod.GET, ROOT + "/options", admin, null).expectStatus().isOk().expectBody()
				.jsonPath("$.brands[0].slug").exists().jsonPath("$.categories[0].slug").exists();
		AdminProduct created = createProduct();
		call(HttpMethod.POST, ROOT, admin, new CreateProduct(slug, input(name))).expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.errors.slug").exists();
		VariantResponse first = createVariant(created.id());
		call(HttpMethod.POST, product(created.id()) + "/variants", admin, variant(sku, PRICE)).expectStatus().isEqualTo(409);
		call(HttpMethod.PATCH, variant(created.id(), first.id()), admin,
				new VariantInput(first.sku(), "Mới", Map.of(), BigDecimal.valueOf(PRICE), BigDecimal.valueOf(PRICE))).expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.compareAtPrice").exists();
		String otherSku = sku + "-NEW";
		call(HttpMethod.POST, product(created.id()) + "/variants", admin, variant(otherSku, PRICE)).expectStatus().isCreated();
		call(HttpMethod.PATCH, variant(created.id(), first.id()), admin, variant(otherSku, PRICE)).expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.errors.sku").exists();
		call(HttpMethod.PATCH, product(created.id()), admin, input(name + " Mới")).expectStatus().isOk()
				.expectBody().jsonPath("$.slug").isEqualTo(slug).jsonPath("$.product.specs.ram").isEqualTo(16)
				.jsonPath("$.product.images[1]").isEqualTo("https://images.unsplash.com/admin-second");
		call(HttpMethod.GET, ROOT + "?q=" + sku, admin, null).expectStatus().isOk()
				.expectBody().jsonPath("$.items[0].slug").isEqualTo(slug).jsonPath("$.items[0].variantCount").isEqualTo(2);
		call(HttpMethod.GET, ROOT + "?q=" + name.substring(0, 8) + "&page=1", admin, null).expectStatus().isOk()
				.expectBody().jsonPath("$.page").isEqualTo(1);
		call(HttpMethod.GET, ROOT + "?q=" + slug.substring(slug.length() - 12), admin, null).expectStatus().isOk()
				.expectBody().jsonPath("$.items[0].slug").isEqualTo(slug);
		call(HttpMethod.PATCH, product(created.id()), admin,
				new ProductInput(name, "apple", "laptop", "", Map.of(), List.of("https://images.unsplash.com.evil.test/photo")))
				.expectStatus().isBadRequest().expectBody().jsonPath("$.errors.images").exists();
	}

	@Test
	void archivesWithoutDeletingHistoryOrAllowingOldCartToCheckout() {
		AdminProduct item = createProduct();
		VariantResponse variant = createVariant(item.id());
		adjust(item.id(), variant.id(), 5, UUID.randomUUID()).expectStatus().isOk();
		put(variant.id(), 1);
		OrderDetail order = checkout(1).expectStatus().isCreated().expectBody(OrderDetail.class).returnResult().getResponseBody();
		call(HttpMethod.PATCH, product(item.id()), admin, input(name + " Mới")).expectStatus().isOk();
		call(HttpMethod.PATCH, variant(item.id(), variant.id()), admin, variant(sku + "-V2", PRICE + 1)).expectStatus().isOk();
		put(variant.id(), 1);
		String detail = "/api/catalog/products/" + slug;
		String search = "/api/catalog/products?q=" + name.substring(name.length() - 12);
		String suggest = "/api/catalog/products/suggest?q=" + name.substring(name.length() - 12);
		call(HttpMethod.GET, detail, null, null).expectStatus().isOk();
		call(HttpMethod.GET, search, null, null).expectStatus().isOk().expectBody().jsonPath("$.items[0].slug").isEqualTo(slug);
		long beforeArchive = laptopCount();
		call(HttpMethod.GET, suggest, null, null).expectStatus().isOk().expectBody().jsonPath("$[0].slug").isEqualTo(slug);
		call(HttpMethod.DELETE, product(item.id()), admin, null).expectStatus().isNoContent();
		call(HttpMethod.DELETE, product(item.id()), admin, null).expectStatus().isNoContent();
		call(HttpMethod.GET, detail, null, null).expectStatus().isNotFound();
		call(HttpMethod.GET, search, null, null).expectStatus().isOk().expectBody().jsonPath("$.items").isEmpty();
		call(HttpMethod.GET, suggest, null, null).expectStatus().isOk().expectBody().jsonPath("$").isEmpty();
		assertThat(laptopCount()).isEqualTo(beforeArchive - 1);
		call(HttpMethod.GET, "/api/cart", customer.accessToken(), null).expectStatus().isOk()
				.expectBody().jsonPath("$.items[0].stock").isEqualTo(0).jsonPath("$.hasIssues").isEqualTo(true);
		call(HttpMethod.POST, "/api/catalog/cart/preview", null, Map.of("items", List.of(Map.of("variantId", variant.id(), "quantity", 1))))
				.expectStatus().isOk().expectBody().jsonPath("$.hasIssues").isEqualTo(true);
		checkout(1).expectStatus().isEqualTo(409);
		call(HttpMethod.GET, "/api/orders/" + order.code(), customer.accessToken(), null).expectStatus().isOk().expectBody()
				.jsonPath("$.items[0].sku").isEqualTo(sku).jsonPath("$.items[0].productName").isEqualTo(name)
				.jsonPath("$.items[0].unitPrice").isEqualTo((int) PRICE);
		call(HttpMethod.POST, "/api/orders/" + order.code() + "/cancel", customer.accessToken(), null).expectStatus().isOk();
		assertThat(stock(variant.id())).isEqualTo(5);
		campaign(variant.id()).expectStatus().isBadRequest();
	}

	@Test
	void archiveAndFlashSaleCreationSerialize() throws Exception {
		AdminProduct item = createProduct();
		VariantResponse variant = createVariant(item.id());
		adjust(item.id(), variant.id(), 5, UUID.randomUUID()).expectStatus().isOk();
		List<Integer> result = race(() -> status(() -> call(HttpMethod.DELETE, product(item.id()), admin, null)),
				() -> status(() -> campaign(variant.id())));
		assertThat(result).isIn(List.of(204, 400), List.of(409, 201));
		if (result.getLast() == 201) {
			call(HttpMethod.DELETE, product(item.id()), admin, null).expectStatus().isEqualTo(409);
		}
	}

	@Test
	void stockRetriesAndCheckoutDoNotOverwriteEachOther() throws Exception {
		AdminProduct item = createProduct();
		VariantResponse variant = createVariant(item.id());
		UUID initial = UUID.randomUUID();
		call(HttpMethod.POST, variant(item.id(), variant.id()) + "/stock-adjustments", admin,
				new AdjustStock(new BigDecimal("1.5"), initial)).expectStatus().isBadRequest();
		adjust(item.id(), variant.id(), 5, initial).expectStatus().isOk();
		put(variant.id(), 2);
		UUID repeated = UUID.randomUUID();
		assertThat(race(() -> status(() -> adjust(item.id(), variant.id(), 1, repeated)),
				() -> status(() -> checkout(2)),
				() -> status(() -> adjust(item.id(), variant.id(), 1, repeated)))).containsExactly(200, 201, 200);
		assertThat(stock(variant.id())).isEqualTo(4);
		adjust(item.id(), variant.id(), 5, initial).expectStatus().isOk().expectBody().jsonPath("$.stock").isEqualTo(5);
		adjust(item.id(), variant.id(), 2, repeated).expectStatus().isEqualTo(409);
		adjust(item.id(), variant.id(), Integer.MAX_VALUE, UUID.randomUUID()).expectStatus().isEqualTo(409);
		adjust(item.id(), variant.id(), -5, UUID.randomUUID()).expectStatus().isEqualTo(409);
		assertThat(stock(variant.id())).isEqualTo(4);
		put(variant.id(), 3);
		assertThat(race(() -> status(() -> adjust(item.id(), variant.id(), -3, UUID.randomUUID())),
				() -> status(() -> checkout(3)))).isIn(List.of(200, 409), List.of(409, 201));
		assertThat(stock(variant.id())).isEqualTo(1);
	}

	private ProductInput input(String label) {
		return new ProductInput(label, "apple", "laptop", "Mô tả sản phẩm", Map.of("ram", 16),
				List.of("https://images.unsplash.com/admin-first", "https://images.unsplash.com/admin-second"));
	}

	private AdminProduct createProduct() {
		return call(HttpMethod.POST, ROOT, admin, new CreateProduct(slug, input(name))).expectStatus().isCreated()
				.expectBody(AdminProduct.class).returnResult().getResponseBody();
	}

	private VariantResponse createVariant(long id) {
		return call(HttpMethod.POST, product(id) + "/variants", admin, variant(sku, PRICE)).expectStatus().isCreated()
				.expectBody(VariantResponse.class).returnResult().getResponseBody();
	}

	private VariantInput variant(String code, long price) {
		return new VariantInput(code, "Bạc", Map.of("color", "Bạc"), BigDecimal.valueOf(price), null);
	}

	private RestTestClient.ResponseSpec call(HttpMethod method, String uri, String token, Object body) {
		var request = client.method(method).uri(uri);
		if (token != null) request.headers(headers -> headers.setBearerAuth(token));
		if (body != null) request.body(body);
		return request.exchange();
	}

	private String product(long id) { return ROOT + "/" + id; }
	private String variant(long id, long variantId) { return product(id) + "/variants/" + variantId; }

	private RestTestClient.ResponseSpec adjust(long id, long variantId, int delta, UUID request) {
		return call(HttpMethod.POST, variant(id, variantId) + "/stock-adjustments", admin,
				new AdjustStock(BigDecimal.valueOf(delta), request));
	}

	private int stock(long variantId) {
		return jdbc.sql("select stock from product_variants where id = :id").param("id", variantId).query(Integer.class).single();
	}

	private long laptopCount() {
		CategoryResponse[] categories = call(HttpMethod.GET, "/api/catalog/categories", null, null).expectStatus().isOk()
				.expectBody(CategoryResponse[].class).returnResult().getResponseBody();
		return Arrays.stream(categories).filter(category -> category.slug().equals("laptop")).findFirst().orElseThrow().productCount();
	}

	private void put(long variantId, int quantity) {
		call(HttpMethod.PUT, "/api/cart/items/" + variantId, customer.accessToken(), Map.of("quantity", quantity)).expectStatus().isOk();
	}

	private RestTestClient.ResponseSpec checkout(int quantity) {
		return call(HttpMethod.POST, "/api/orders", customer.accessToken(),
				new PlaceOrderRequest(UUID.randomUUID(), PaymentMethod.COD, ADDRESS, null, PRICE * quantity + 30_000));
	}

	private RestTestClient.ResponseSpec campaign(long variantId) {
		return call(HttpMethod.POST, "/api/admin/flash-sales", admin, Map.of("name", slug, "startsAt", Instant.now().plusSeconds(60),
				"endsAt", Instant.now().plusSeconds(3600), "items", List.of(Map.of("variantId", variantId,
						"salePrice", PRICE - 1000, "quota", 2, "perUserLimit", 1))));
	}

	private int status(Callable<RestTestClient.ResponseSpec> request) throws Exception {
		return request.call().expectBody().returnResult().getStatus().value();
	}

	@SafeVarargs
	private List<Integer> race(Callable<Integer>... tasks) throws Exception {
		var start = new CountDownLatch(1);
		try (var executor = Executors.newFixedThreadPool(tasks.length)) {
			var results = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
			for (var task : tasks) {
				results.add(executor.submit(() -> { start.await(); return task.call(); }));
			}
			start.countDown();
			var codes = new java.util.ArrayList<Integer>();
			for (var result : results) codes.add(result.get(20, TimeUnit.SECONDS));
			return codes;
		}
	}
}
