package com.technest.flashsale;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.technest.TestcontainersConfiguration;
import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.common.ApiException;
import com.technest.flashsale.FlashSaleDtos.ActiveItem;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSale;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSalePage;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSaleStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class FlashSaleAdminTest {

	private static final String ADMIN_SALES = "/api/admin/flash-sales";
	private static final long PRICE = 123_456L;
	private static final long SALE_PRICE = 100_000L;
	private static final String OVERLAP_MESSAGE = "Biến thể đã tham gia flash sale có khung giờ chồng nhau";

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	Clock clock;

	@Autowired
	FlashSaleService flashSales;

	@Value("${app.admin.email}")
	String adminEmail;

	@Value("${app.admin.password}")
	String adminPassword;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String adminToken;
	private long firstVariant;
	private long secondVariant;
	private Instant now;

	@BeforeEach
	void setUp() {
		adminToken = adminToken();
		firstVariant = createVariant();
		secondVariant = createVariant();
		now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
	}

	@AfterEach
	void cleanUp() {
		if (!variantIds.isEmpty()) {
			jdbcClient.sql("""
					delete from flash_sales where id in
					(select flash_sale_id from flash_sale_items where variant_id in (:ids))
					""").param("ids", variantIds).update();
			jdbcClient.sql("delete from product_variants where id in (:ids)").param("ids", variantIds).update();
		}
		if (!userIds.isEmpty()) {
			jdbcClient.sql("delete from users where id in (:ids)").param("ids", userIds).update();
		}
	}

	@Test
	void adminCreatesSale() {
		create(adminToken, request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(firstVariant))))
				.expectStatus().isCreated().expectBody()
				.jsonPath("$.id").isNumber()
				.jsonPath("$.name").isEqualTo("Giờ vàng công nghệ")
				.jsonPath("$.startsAt").isEqualTo(now.minusSeconds(60).toString())
				.jsonPath("$.endsAt").isEqualTo(now.plusSeconds(3600).toString())
				.jsonPath("$.status").isEqualTo("ACTIVE")
				.jsonPath("$.items.length()").isEqualTo(1)
				.jsonPath("$.items[0].id").isNumber()
				.jsonPath("$.items[0].variantId").isEqualTo(firstVariant)
				.jsonPath("$.items[0].productSlug").isEqualTo("macbook-air-13-m3")
				.jsonPath("$.items[0].productName").isNotEmpty()
				.jsonPath("$.items[0].variantName").isEqualTo("Flash sale test variant")
				.jsonPath("$.items[0].thumbnailUrl").isNotEmpty()
				.jsonPath("$.items[0].originalPrice").isEqualTo(PRICE)
				.jsonPath("$.items[0].salePrice").isEqualTo(SALE_PRICE)
				.jsonPath("$.items[0].quota").isEqualTo(10)
				.jsonPath("$.items[0].sold").isEqualTo(0)
				.jsonPath("$.items[0].perUserLimit").isEqualTo(2);
		assertThat(jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", firstVariant).query(Integer.class).single()).isEqualTo(100);
	}

	@Test
	void listShowsActiveAndUpcomingOnly() {
		long upcoming = createdId(request(now.plusSeconds(7200), now.plusSeconds(10800), List.of(item(firstVariant))));
		long active = createdId(request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(firstVariant))));
		long distant = createdId(request(now.plus(2, ChronoUnit.DAYS), now.plus(3, ChronoUnit.DAYS),
				List.of(item(firstVariant))));
		long expired = createdId(request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(secondVariant))));
		jdbcClient.sql("update flash_sales set starts_at = :start, ends_at = :end where id = :id")
				.param("start", Timestamp.from(now.minusSeconds(7200)))
				.param("end", Timestamp.from(now.minusSeconds(3600))).param("id", expired).update();

		restTestClient.get().uri("/api/catalog/flash-sales").exchange().expectStatus().isOk().expectBody()
				.jsonPath("$[?(@.id == " + active + ")].status").isEqualTo(List.of("ACTIVE"))
				.jsonPath("$[?(@.id == " + upcoming + ")].status").isEqualTo(List.of("UPCOMING"))
				.jsonPath("$[?(@.id == " + distant + ")]").isEmpty()
				.jsonPath("$[?(@.id == " + expired + ")]").isEmpty();
		Map<?, ?>[] sales = restTestClient.get().uri("/api/catalog/flash-sales").exchange().expectStatus().isOk()
				.expectBody(Map[].class).returnResult().getResponseBody();
		assertThat(sales).isNotNull();
		assertThat(List.of(sales).stream().map(sale -> Instant.parse((String) sale.get("startsAt"))).toList())
				.isSorted();
	}

	@Test
	void adminFiltersAllCampaignsAndRenamesWithoutChangingSaleRules() {
		Instant startsAt = now.plus(2, ChronoUnit.DAYS);
		Instant endsAt = startsAt.plusSeconds(3600);
		var scheduled = request(startsAt, endsAt, List.of(item(firstVariant), item(secondVariant)));
		ZoneOffset vietnam = ZoneOffset.ofHours(7);
		scheduled.put("startsAt", DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(startsAt.atOffset(vietnam)));
		scheduled.put("endsAt", DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(endsAt.atOffset(vietnam)));
		long upcoming = createdId(scheduled);
		long active = createdId(request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(firstVariant))));
		long ended = createdId(request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(secondVariant))));
		jdbcClient.sql("update flash_sales set starts_at = :start, ends_at = :end where id = :id")
				.param("start", Timestamp.from(now.minusSeconds(3600)))
				.param("end", Timestamp.from(now)).param("id", ended).update();
		jdbcClient.sql("update product_variants set stock = 0 where id = :id").param("id", firstVariant).update();

		assertThat(adminPage("").items()).extracting(AdminFlashSale::id).containsExactly(upcoming, active, ended);
		assertThat(adminPage("?status=UPCOMING").items()).extracting(AdminFlashSale::id).containsExactly(upcoming);
		assertThat(adminPage("?status=ACTIVE").items()).extracting(AdminFlashSale::id).containsExactly(active);
		assertThat(adminPage("?status=ENDED").items()).extracting(AdminFlashSale::id).containsExactly(ended);
		assertThat(adminPage("?page=1").items()).isEmpty();
		AdminFlashSale before = adminGet(ADMIN_SALES + "/" + upcoming, adminToken).expectStatus().isOk()
				.expectBody(AdminFlashSale.class).returnResult().getResponseBody();
		assertThat(before.startsAt()).isEqualTo(startsAt);
		assertThat(before.endsAt()).isEqualTo(endsAt);
		assertThat(before.status()).isEqualTo(AdminFlashSaleStatus.UPCOMING);
		assertThat(before.items()).hasSize(2);
		assertThat(before.items().getFirst().stock()).isZero();
		assertThat(before.items().getFirst().item().quota()).isEqualTo(10);
		assertThat(before.items().getFirst().item().sold()).isZero();
		assertThat(before.items().getFirst().sku()).isNotBlank();
		AdminFlashSale updated = rename(upcoming, adminToken, "  Giờ vàng mới  ").expectStatus().isOk()
				.expectBody(AdminFlashSale.class).returnResult().getResponseBody();
		assertThat(updated).isEqualTo(new AdminFlashSale(before.id(), "Giờ vàng mới", before.startsAt(), before.endsAt(),
				before.status(), before.items()));
		assertThat(adminPage("?status=UPCOMING").items()).containsExactly(updated);
		adminGet(ADMIN_SALES + "/0", adminToken).expectStatus().isNotFound();
		rename(0, adminToken, "Tên mới").expectStatus().isNotFound();
		rename(upcoming, adminToken, " ").expectStatus().isBadRequest().expectBody().jsonPath("$.errors.name").exists();
		rename(upcoming, adminToken, "x".repeat(101)).expectStatus().isBadRequest();
		adminGet(ADMIN_SALES + "?status=UNKNOWN", adminToken).expectStatus().isBadRequest();
		adminGet(ADMIN_SALES + "?page=-1", adminToken).expectStatus().isBadRequest();
	}

	@Test
	void adminPaginationBreaksStartTimeTiesByIdAndKeepsItemsWithTheirCampaign() {
		var ids = jdbcClient.sql("""
				with campaigns as (
				    insert into flash_sales (name, starts_at, ends_at)
				    select 'Chiến dịch ' || n, :start, :end from generate_series(1, 21) n returning id
				)
				insert into flash_sale_items (flash_sale_id, variant_id, sale_price, quota, per_user_limit)
				select id, :variant, :price, 2, 1 from campaigns returning flash_sale_id
				""").param("start", Timestamp.from(now.minusSeconds(3600))).param("end", Timestamp.from(now))
				.param("variant", firstVariant).param("price", SALE_PRICE).query(Long.class).list();
		var order = ids.stream().sorted(java.util.Comparator.reverseOrder()).toList();
		var first = adminPage("?status=ENDED");
		assertThat(first.totalPages()).isEqualTo(2);
		assertThat(first.items()).extracting(AdminFlashSale::id).containsExactlyElementsOf(order.subList(0, 20));
		assertThat(first.items()).allSatisfy(sale -> assertThat(sale.items()).hasSize(1));
		var second = adminPage("?status=ENDED&page=1");
		assertThat(second.items()).extracting(AdminFlashSale::id).containsExactly(order.getLast());
		assertThat(second.page()).isEqualTo(1);
	}

	@Test
	void onlyAdminsCanReadOrRenameCampaignsAndSearchVariants() {
		long id = createdId(request(now.minusSeconds(60), now.plusSeconds(3600), List.of(item(firstVariant))));
		String customer = register();
		for (String route : List.of(ADMIN_SALES, ADMIN_SALES + "/" + id, "/api/admin/products/variants/search")) {
			adminGet(route, null).expectStatus().isUnauthorized();
			adminGet(route, customer).expectStatus().isForbidden();
		}
		rename(id, null, "Tên mới").expectStatus().isUnauthorized();
		rename(id, customer, "Tên mới").expectStatus().isForbidden();
	}

	@Test
	void archivedVariantsCannotBeSelectedOrScheduled() {
		long productId = jdbcClient.sql("select product_id from product_variants where id = :id")
				.param("id", firstVariant).query(Long.class).single();
		long archivedProduct = jdbcClient.sql("""
				insert into products (slug, name, brand_id, category_id, description, archived)
				select :slug, 'Thiết bị flash thử', brand_id, category_id, description, true from products where id = :id
				returning id
				""").param("slug", "flash-admin-" + UUID.randomUUID()).param("id", productId).query(Long.class).single();
		String sku = jdbcClient.sql("select sku from product_variants where id = :id").param("id", firstVariant).query(String.class).single();
		String lookup = "/api/admin/products/variants/search?q=" + sku;
		adminGet(lookup, adminToken).expectStatus().isOk().expectBody().jsonPath("$.items[0].id").isEqualTo(firstVariant);
		try {
			jdbcClient.sql("update product_variants set product_id = :product where id = :id")
					.param("product", archivedProduct).param("id", firstVariant).update();
			adminGet(lookup, adminToken).expectStatus().isOk().expectBody().jsonPath("$.items").isEmpty();
			expectProblem(create(adminToken, request(now.plusSeconds(60), now.plusSeconds(3600), List.of(item(firstVariant)))),
					400, "Không tìm thấy biến thể sản phẩm");
		}
		finally {
			jdbcClient.sql("update product_variants set product_id = :product where id = :id")
					.param("product", productId).param("id", firstVariant).update();
			jdbcClient.sql("delete from products where id = :id").param("id", archivedProduct).update();
		}
	}

	private AdminFlashSalePage adminPage(String query) {
		return adminGet(ADMIN_SALES + query, adminToken).expectStatus().isOk().expectBody(AdminFlashSalePage.class)
				.returnResult().getResponseBody();
	}

	private RestTestClient.ResponseSpec adminGet(String uri, String accessToken) {
		var request = restTestClient.get().uri(uri);
		if (accessToken != null) request.headers(headers -> headers.setBearerAuth(accessToken));
		return request.exchange();
	}

	private RestTestClient.ResponseSpec rename(long id, String accessToken, String name) {
		var request = restTestClient.patch().uri(ADMIN_SALES + "/{id}", id).contentType(MediaType.APPLICATION_JSON);
		if (accessToken != null) request.headers(headers -> headers.setBearerAuth(accessToken));
		return request.body(Map.of("name", name)).exchange();
	}

	@Test
	void rejectsInvalidSales() {
		Instant start = now.plusSeconds(3600);
		Instant end = start.plusSeconds(3600);
		for (Instant invalidEnd : List.of(start, start.minusSeconds(1))) {
			expectProblem(create(adminToken, request(start, invalidEnd, List.of(item(firstVariant)))), 400,
					"Thời gian kết thúc phải sau thời gian bắt đầu");
		}
		expectProblem(create(adminToken, request(start, start.plus(7, ChronoUnit.DAYS).plusSeconds(1),
				List.of(item(firstVariant)))), 400, "Flash sale chỉ được kéo dài tối đa 7 ngày");
		expectProblem(create(adminToken, request(now.minusSeconds(7200), now.minusSeconds(3600),
				List.of(item(firstVariant)))), 400, "Thời gian kết thúc phải sau thời điểm tạo chiến dịch");
		for (long invalidPrice : List.of(PRICE, PRICE + 1)) {
			expectProblem(create(adminToken, request(start, end, List.of(changedItem("salePrice", invalidPrice)))),
					400, "Giá flash sale phải thấp hơn giá gốc của biến thể");
		}
		expectProblem(create(adminToken, request(start, end, List.of(changedItem("salePrice", 0)))),
				400, "Giá flash sale phải lớn hơn 0");
		expectProblem(create(adminToken, request(start, end, List.of(changedItem("quota", 101)))),
				400, "Số suất flash sale không được vượt quá tồn kho hiện tại");
		expectProblem(create(adminToken, request(start, end, List.of(changedItem("quota", 0)))),
				400, "Số suất flash sale phải từ 1 trở lên");
		for (int invalidLimit : List.of(0, 6)) {
			expectProblem(create(adminToken, request(start, end, List.of(changedItem("perUserLimit", invalidLimit)))),
					400, "Giới hạn mỗi người phải từ 1 đến 5");
		}
		expectProblem(create(adminToken, request(start, end, List.of(item(firstVariant), item(firstVariant)))),
				400, "Mỗi biến thể chỉ được xuất hiện một lần trong chiến dịch");
		expectProblem(create(adminToken, request(start, end, List.of())),
				400, "Chiến dịch phải có từ 1 đến 20 sản phẩm");
		expectProblem(create(adminToken, request(start, end, java.util.Collections.nCopies(21, item(firstVariant)))),
				400, "Chiến dịch phải có từ 1 đến 20 sản phẩm");
		expectProblem(create(adminToken, request(start, end, List.of(item(Long.MAX_VALUE)))),
				400, "Không tìm thấy biến thể sản phẩm");
		Map<String, Object> blankName = request(start, end, List.of(item(firstVariant)));
		blankName.put("name", " ");
		expectProblem(create(adminToken, blankName), 400, "Vui lòng nhập tên chiến dịch");
		blankName.put("name", "x".repeat(101));
		expectProblem(create(adminToken, blankName), 400, "Tên chiến dịch tối đa 100 ký tự");
		assertThat(saleCount()).isZero();
	}

	@Test
	void rejectsMissingFields() {
		Map<String, String> messages = Map.of("name", "Vui lòng nhập tên chiến dịch",
				"startsAt", "Vui lòng nhập thời gian bắt đầu", "endsAt", "Vui lòng nhập thời gian kết thúc",
				"items", "Vui lòng gửi danh sách sản phẩm flash sale");
		messages.forEach((field, message) -> {
			Map<String, Object> body = request(now, now.plusSeconds(3600), List.of(item(firstVariant)));
			body.remove(field);
			expectProblem(create(adminToken, body), 400, message);
		});
		expectProblem(create(adminToken, request(now, now.plusSeconds(3600),
				java.util.Collections.singletonList(null))), 400, "Sản phẩm flash sale không được để trống");
		assertThat(saleCount()).isZero();
	}

	@Test
	void rejectsOverlappingSaleForSameVariant() {
		Instant start = now.plusSeconds(3600);
		Instant end = now.plusSeconds(7200);
		createdId(request(start, end, List.of(item(firstVariant))));
		for (Map<String, Object> overlapping : List.of(
				request(start, end, List.of(item(firstVariant))),
				request(start.minusSeconds(1), end.plusSeconds(1), List.of(item(firstVariant))),
				request(start.plusSeconds(1), end.minusSeconds(1), List.of(item(firstVariant))),
				request(start.minusSeconds(60), start.plusSeconds(1), List.of(item(firstVariant))),
				request(end.minusSeconds(1), end.plusSeconds(60), List.of(item(firstVariant))))) {
			expectProblem(create(adminToken, overlapping), 409, OVERLAP_MESSAGE);
		}
		createdId(request(start, end, List.of(item(secondVariant))));
		createdId(request(now, start, List.of(item(firstVariant))));
		createdId(request(end, end.plusSeconds(3600), List.of(item(firstVariant))));
		assertThat(saleCount()).isEqualTo(4);
	}

	@Test
	void concurrentCreationCannotBypassOverlapCheck() throws Exception {
		CountDownLatch ready = new CountDownLatch(2);
		CountDownLatch start = new CountDownLatch(1);
		var executor = Executors.newFixedThreadPool(2);
		try {
			var futures = new ArrayList<java.util.concurrent.Future<Integer>>();
			for (List<Map<String, Object>> items : List.of(List.of(item(firstVariant), item(secondVariant)),
					List.of(item(secondVariant), item(firstVariant)))) {
				futures.add(executor.submit(() -> {
					ready.countDown();
					assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
					var result = create(adminToken, request(now, now.plusSeconds(3600), items))
							.expectBody(Map.class).returnResult();
					if (result.getStatus().value() == 409) {
						assertThat(result.getResponseBody()).isNotNull();
						assertThat(result.getResponseBody().get("detail")).isEqualTo(OVERLAP_MESSAGE);
					}
					return result.getStatus().value();
				}));
			}
			assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			assertThat(List.of(futures.getFirst().get(30, TimeUnit.SECONDS), futures.getLast().get(30, TimeUnit.SECONDS)))
					.containsExactlyInAnyOrder(201, 409);
			assertThat(saleCount()).isEqualTo(1);
		}
		finally {
			start.countDown();
			executor.shutdownNow();
			assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
		}
	}

	@Test
	void acceptsMaximumDurationQuotaAndPerUserLimit() {
		Map<String, Object> item = changedItem("perUserLimit", 5);
		item.put("quota", 100);
		createdId(request(now, now.plus(7, ChronoUnit.DAYS), List.of(item)));
	}

	@Test
	void findActiveItemUsesHalfOpenWindow() {
		Instant start = now.plusSeconds(3600);
		Instant end = start.plusSeconds(3600);
		long saleId = createdId(request(start, end, List.of(item(firstVariant))));
		long itemId = jdbcClient.sql("select id from flash_sale_items where flash_sale_id = :id")
				.param("id", saleId).query(Long.class).single();
		ActiveItem expected = new ActiveItem(itemId, firstVariant, SALE_PRICE, PRICE, 10, 0, 2);
		assertThat(flashSales.findActiveItem(itemId, start)).isEqualTo(expected);
		assertThat(flashSales.findActiveItem(itemId, end.minusNanos(1))).isEqualTo(expected);
		for (Instant outside : List.of(start.minusNanos(1), end, end.plusSeconds(1))) {
			assertThatThrownBy(() -> flashSales.findActiveItem(itemId, outside))
					.isInstanceOfSatisfying(ApiException.class,
							ex -> assertThat(ex.getStatus()).isEqualTo(HttpStatus.CONFLICT))
					.hasMessage("Flash sale chưa bắt đầu hoặc đã kết thúc");
		}
		assertThatThrownBy(() -> flashSales.findActiveItem(Long.MAX_VALUE, start))
				.isInstanceOfSatisfying(ApiException.class,
						ex -> assertThat(ex.getStatus()).isEqualTo(HttpStatus.NOT_FOUND))
				.hasMessage("Không tìm thấy sản phẩm flash sale");
	}

	@Test
	void customerCannotCreate() {
		expectProblem(create(register(), request(now, now.plusSeconds(3600), List.of(item(firstVariant)))),
				403, "Bạn không có quyền truy cập");
		assertThat(saleCount()).isZero();
	}

	@Test
	void anonymousCannotCreate() {
		restTestClient.post().uri("/api/admin/flash-sales").contentType(MediaType.APPLICATION_JSON)
				.body(request(now, now.plusSeconds(3600), List.of(item(firstVariant))))
				.exchange().expectStatus().isUnauthorized();
		assertThat(saleCount()).isZero();
	}

	private Map<String, Object> request(Instant start, Instant end, List<Map<String, Object>> items) {
		return new HashMap<>(Map.of("name", "Giờ vàng công nghệ", "startsAt", start.toString(),
				"endsAt", end.toString(), "items", items));
	}

	private Map<String, Object> item(long variantId) {
		return new HashMap<>(Map.of("variantId", variantId, "salePrice", SALE_PRICE, "quota", 10, "perUserLimit", 2));
	}

	private Map<String, Object> changedItem(String field, Object value) {
		Map<String, Object> item = item(firstVariant);
		item.put(field, value);
		return item;
	}

	private RestTestClient.ResponseSpec create(String accessToken, Map<String, Object> request) {
		return restTestClient.post().uri("/api/admin/flash-sales")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).contentType(MediaType.APPLICATION_JSON)
				.body(request).exchange();
	}

	private long createdId(Map<String, Object> request) {
		Map<?, ?> sale = create(adminToken, request).expectStatus().isCreated().expectBody(Map.class)
				.returnResult().getResponseBody();
		assertThat(sale).isNotNull();
		return ((Number) sale.get("id")).longValue();
	}

	private long saleCount() {
		return jdbcClient.sql("""
				select count(distinct flash_sale_id) from flash_sale_items where variant_id in (:ids)
				""").param("ids", variantIds).query(Long.class).single();
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "flash-sale+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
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

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				select id, :sku, 'Flash sale test variant', '{}'::jsonb, :price, 100
				from products where slug = 'macbook-air-13-m3' returning id
				""").param("sku", "flash-sale-test-" + UUID.randomUUID()).param("price", PRICE)
				.query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private void expectProblem(RestTestClient.ResponseSpec response, int status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo(detail);
	}

}
