package com.technest.flashsale;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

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
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class FlashSaleSseTest {

	private static final long PRICE = 200_000L;
	private static final long SALE_PRICE = 150_000L;
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");

	@LocalServerPort
	int port;

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	StringRedisTemplate redis;

	@Autowired
	Clock clock;

	@Autowired
	JsonMapper jsonMapper;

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
	void streamEmitsSnapshotPurchaseAndCancelUpdates() throws Exception {
		long variantId = createVariant();
		long itemId = createSale(variantId, 2, 1);
		Buyer buyer = registerBuyer();

		try (HttpClient client = HttpClient.newHttpClient()) {
			HttpRequest request = HttpRequest.newBuilder()
					.uri(URI.create("http://localhost:" + port + "/api/catalog/flash-sales/stream"))
					.header("Accept", MediaType.TEXT_EVENT_STREAM_VALUE)
					.GET()
					.build();

			HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
			assertThat(response.statusCode()).isEqualTo(200);
			assertThat(response.headers().firstValue("Content-Type").orElse("")).contains("text/event-stream");

			BlockingQueue<SseEvent> events = new LinkedBlockingQueue<>();
			Thread readerThread = new Thread(() -> readSseEvents(response.body(), events), "sse-test-reader");
			readerThread.setDaemon(true);
			readerThread.start();

			try {
				SseEvent snapshot = events.poll(5, TimeUnit.SECONDS);
				assertThat(snapshot).isNotNull();
				assertThat(snapshot.name()).isEqualTo("snapshot");
				assertThat(snapshot.data()).contains("\"id\":" + itemId);

				OrderDetail order = postOrder(buyer.token(), orderRequest(itemId, 1, SALE_PRICE + 30_000L, UUID.randomUUID()))
						.expectStatus().isCreated().expectBody(OrderDetail.class).returnResult().getResponseBody();
				assertThat(order).isNotNull();

				SseEvent purchaseEvent = pollForStockUpdate(events, itemId);
				assertThat(purchaseEvent).isNotNull();
				JsonNode purchaseJson = jsonMapper.readTree(purchaseEvent.data());
				assertThat(purchaseJson.get("itemId").asLong()).isEqualTo(itemId);
				assertThat(purchaseJson.get("sold").asInt()).isEqualTo(1);
				assertThat(purchaseJson.get("quota").asInt()).isEqualTo(2);
				assertThat(purchaseJson.get("remaining").asInt()).isEqualTo(1);

				restTestClient.post().uri("/api/orders/{code}/cancel", order.code())
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + buyer.token()).exchange()
						.expectStatus().isOk();

				SseEvent cancelEvent = pollForStockUpdate(events, itemId);
				assertThat(cancelEvent).isNotNull();
				JsonNode cancelJson = jsonMapper.readTree(cancelEvent.data());
				assertThat(cancelJson.get("itemId").asLong()).isEqualTo(itemId);
				assertThat(cancelJson.get("sold").asInt()).isEqualTo(0);
				assertThat(cancelJson.get("quota").asInt()).isEqualTo(2);
				assertThat(cancelJson.get("remaining").asInt()).isEqualTo(2);
			}
			finally {
				response.body().close();
				readerThread.interrupt();
			}
		}
	}

	private SseEvent pollForStockUpdate(BlockingQueue<SseEvent> events, long itemId) throws InterruptedException {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
		while (System.nanoTime() < deadline) {
			long remainingMs = TimeUnit.NANOSECONDS.toMillis(deadline - System.nanoTime());
			if (remainingMs <= 0) {
				break;
			}
			SseEvent event = events.poll(remainingMs, TimeUnit.MILLISECONDS);
			if (event != null && "stock_update".equals(event.name()) && event.data().contains("\"itemId\":" + itemId)) {
				return event;
			}
		}
		return null;
	}

	private static void readSseEvents(InputStream body, BlockingQueue<SseEvent> events) {
		try (BufferedReader reader = new BufferedReader(new InputStreamReader(body, StandardCharsets.UTF_8))) {
			String eventName = "message";
			StringBuilder data = new StringBuilder();
			String line;
			while ((line = reader.readLine()) != null) {
				if (line.isEmpty()) {
					if (!data.isEmpty()) {
						events.offer(new SseEvent(eventName, data.toString()));
						eventName = "message";
						data.setLength(0);
					}
					continue;
				}
				if (line.startsWith(":")) {
					continue;
				}
				if (line.startsWith("event:")) {
					eventName = line.substring("event:".length()).trim();
				}
				else if (line.startsWith("data:")) {
					if (!data.isEmpty()) {
						data.append('\n');
					}
					data.append(line.substring("data:".length()).trim());
				}
			}
		}
		catch (IOException ignored) {
		}
	}

	private Buyer registerBuyer() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "sse-fs+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return new Buyer(auth.user().id(), auth.accessToken());
	}

	private long createVariant() {
		long id = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				select id, :sku, 'SSE test variant', '{}'::jsonb, :price, 50
				from products where slug = 'macbook-air-13-m3' returning id
				""").param("sku", "sse-fs-" + UUID.randomUUID()).param("price", PRICE)
				.query(Long.class).single();
		variantIds.add(id);
		return id;
	}

	private long createSale(long variantId, int quota, int perUserLimit) {
		Instant now = clock.instant();
		FlashSale sale = restTestClient.post().uri("/api/admin/flash-sales")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("name", "SSE test", "startsAt", now.minusSeconds(60).toString(),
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

	private record SseEvent(String name, String data) {
	}

}
