package com.technest.admin;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import com.technest.admin.AdminDashboardService.Dashboard;
import com.technest.admin.AdminDashboardService.LowStockVariant;
import com.technest.admin.AdminDashboardService.RevenuePoint;
import com.technest.admin.AdminDashboardService.TopVariant;
import com.technest.auth.AuthDtos.AuthResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class AdminDashboardTest {

	private static final String URI = "/api/admin/dashboard";

	@Autowired RestTestClient client;
	@Autowired JdbcClient jdbc;
	@Value("${app.admin.email}") String adminEmail;
	@Value("${app.admin.password}") String adminPassword;

	private final List<Long> products = new ArrayList<>();
	private AuthResponse customer;
	private String admin;

	@BeforeEach
	void authenticate() {
		admin = client.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", adminEmail, "password", adminPassword)).exchange().expectStatus().isOk()
				.expectBody(AuthResponse.class).returnResult().getResponseBody().accessToken();
		customer = client.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "dashboard-" + UUID.randomUUID() + "@example.test", "password", "Password@123", "fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
	}

	@AfterEach
	void clean() {
		if (customer != null) {
			jdbc.sql("delete from orders where user_id = :id").param("id", customer.user().id()).update();
			jdbc.sql("delete from users where id = :id").param("id", customer.user().id()).update();
		}
		if (!products.isEmpty()) jdbc.sql("delete from products where id in (:ids)").param("ids", products).update();
	}

	@Test
	void measuresPlacementAndDeliverySeparatelyAtVietnamMidnight() {
		long firstVariant = variant(product(false), "LIVE-5", 5);
		long secondVariant = variant(products.getFirst(), "LIVE-6", 6);
		long archivedVariant = variant(product(true), "ARCHIVED-0", 0);
		long cod = order("COD", "DELIVERED", "2026-01-30T16:59:59Z", "2026-01-30T17:00:00Z", 100_000);
		item(cod, firstVariant, "SNAP-A", "Tên lúc mua COD", 2, 50_000);
		long vnpay = order("VNPAY", "DELIVERED", "2026-01-30T17:00:00Z", "2026-01-31T17:00:00Z", 200_000);
		item(vnpay, firstVariant, "SNAP-A", "Tên lúc mua VNPay", 3, 50_000);
		item(vnpay, secondVariant, "SNAP-B", "Biến thể thứ hai", 5, 10_000);
		order("COD", "CANCELLED", "2026-01-31T18:00:00Z", null, 900_000);
		order("VNPAY", "SHIPPING", "2026-02-02T16:59:59Z", null, 900_000);
		order("COD", "DELIVERED", "2026-02-02T17:00:00Z", "2026-02-02T17:00:00Z", 900_000);

		var daily = dashboard("?from=2026-01-31&to=2026-02-02&groupBy=day");
		assertThat(daily.ordersPlaced()).isEqualTo(3);
		assertThat(daily.revenue()).isEqualTo("360000");
		assertThat(daily.series()).containsExactly(point("2026-01-31", "130000"), point("2026-02-01", "230000"), point("2026-02-02", "0"));
		assertThat(daily.topVariants()).containsExactly(
				new TopVariant("SNAP-A", 5, "Tên lúc mua VNPay", "Tên biến thể lúc mua"),
				new TopVariant("SNAP-B", 5, "Biến thể thứ hai", "Tên biến thể lúc mua"));
		assertThat(daily.lowStock()).extracting(LowStockVariant::variantId).contains(firstVariant).doesNotContain(secondVariant, archivedVariant);
		assertThat(daily.lowStock()).isSortedAccordingTo(java.util.Comparator.comparingInt(LowStockVariant::stock));

		var monthly = dashboard("?from=2026-01-31&to=2026-03-01&groupBy=month");
		assertThat(monthly.series()).containsExactly(point("2026-01-01", "130000"), point("2026-02-01", "1160000"), point("2026-03-01", "0"));
	}

	@Test
	void limitsRankingToFiveAndKeepsLargeVndTotalsExact() {
		long product = product(false);
		long order = order("COD", "DELIVERED", "2026-04-10T00:00:00Z", "2026-04-10T00:00:00Z", 9_007_199_254_740_999L);
		for (int n = 1; n <= 6; n++) {
			long variant = variant(product, "TEST-TOP-" + n, 6);
			item(order, variant, "TEST-TOP-" + n, "Tên lúc mua", n, 100_000);
		}
		var report = dashboard("?from=2026-04-10&to=2026-04-10");
		assertThat(report.revenue()).isEqualTo("9007199254770999");
		assertThat(report.series()).containsExactly(point("2026-04-10", report.revenue()));
		assertThat(report.topVariants()).extracting(TopVariant::quantity).containsExactly(6L, 5L, 4L, 3L, 2L);
	}

	@Test
	void defaultsToThirtyDaysAndValidatesRangeAndPermissions() {
		client.get().uri(URI).exchange().expectStatus().isUnauthorized();
		client.get().uri(URI).headers(headers -> headers.setBearerAuth(customer.accessToken())).exchange().expectStatus().isForbidden();
		var defaults = dashboard("");
		assertThat(defaults.series()).hasSize(30);
		assertThat(defaults.from()).isEqualTo(defaults.to().minusDays(29));
		assertThat(defaults.groupBy()).isEqualTo("day");
		var empty = dashboard("?to=2026-04-10");
		assertThat(empty.series()).hasSize(30).allSatisfy(point -> assertThat(point.revenue()).isEqualTo("0"));
		assertThat(empty.topVariants()).isEmpty();
		assertThat(dashboard("?from=2024-01-01&to=2024-12-31&groupBy=month").series()).hasSize(12);
		for (String query : List.of("?from=2026-02-30", "?to=2026-1-01", "?groupBy=week", "?from=2026-01-03&to=2026-01-02",
				"?from=2024-01-01&to=2025-01-01")) {
			client.get().uri(URI + query).headers(headers -> headers.setBearerAuth(admin)).exchange().expectStatus().isBadRequest();
		}
	}

	private Dashboard dashboard(String query) {
		return client.get().uri(URI + query).headers(headers -> headers.setBearerAuth(admin)).exchange().expectStatus().isOk()
				.expectBody(Dashboard.class).returnResult().getResponseBody();
	}

	private RevenuePoint point(String day, String revenue) {
		return new RevenuePoint(LocalDate.parse(day), revenue);
	}

	private long order(String payment, String status, String created, String delivered, long subtotal) {
		return jdbc.sql("""
				insert into orders (code, user_id, status, payment_method, subtotal, shipping_fee, total,
				    recipient_name, phone, province, ward, address_line, client_request_id, created_at, delivered_at)
				values (:code, :user, :status, :payment, :subtotal, 30000, :subtotal + 30000,
				    'Nguyễn An', '0912345678', 'Hà Nội', 'Ba Đình', '12 Đường Mẫu', :request, :created, :delivered)
				returning id
				""").param("code", "TN" + UUID.randomUUID().toString().substring(0, 8)).param("user", customer.user().id())
				.param("status", status).param("payment", payment).param("subtotal", subtotal).param("request", UUID.randomUUID())
				.param("created", Timestamp.from(Instant.parse(created)))
				.param("delivered", delivered == null ? null : Timestamp.from(Instant.parse(delivered))).query(Long.class).single();
	}

	private void item(long order, long variant, String sku, String name, int quantity, long price) {
		jdbc.sql("""
				insert into order_items (order_id, variant_id, product_slug, product_name, variant_name, sku, unit_price, quantity)
				values (:order, :variant, 'snapshot', :name, 'Tên biến thể lúc mua', :sku, :price, :quantity)
				""").param("order", order).param("variant", variant).param("name", name).param("sku", sku)
				.param("price", price).param("quantity", quantity).update();
	}

	private long product(boolean archived) {
		long id = jdbc.sql("""
				insert into products (slug, name, brand_id, category_id, description, archived)
				select :slug, 'Sản phẩm dashboard', brand_id, category_id, '', :archived from products order by id limit 1
				returning id
				""").param("slug", "dashboard-" + UUID.randomUUID()).param("archived", archived).query(Long.class).single();
		products.add(id);
		return id;
	}

	private long variant(long product, String sku, int stock) {
		return jdbc.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'Màu bạc', '{}'::jsonb, 100000, :stock) returning id
				""").param("product", product).param("sku", sku).param("stock", stock).query(Long.class).single();
	}
}
