package com.technest.payment;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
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
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.order.OrderStatus;
import com.technest.order.PaymentMethod;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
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
class VnpayPaymentTest {

	private static final long PRICE = 123_456L;
	private static final String TRANSACTION_NO = "123456789";
	private static final ShippingAddress ADDRESS = new ShippingAddress(
			"Nguyễn An", "0912345678", "Hà Nội", "Phường Ba Đình", "12 Nguyễn Thái Học");

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Autowired
	VnpayProperties properties;

	private final List<Long> userIds = new ArrayList<>();
	private final List<Long> variantIds = new ArrayList<>();
	private String token;
	private long variantId;
	private VnpaySigner signer;

	@BeforeEach
	void setUp() {
		token = register();
		signer = new VnpaySigner(properties.getHashSecret());
		long productId = jdbcClient.sql("select id from products where slug = 'macbook-air-13-m3'")
				.query(Long.class).single();
		variantId = jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, stock)
				values (:product, :sku, 'VNPay test variant', '{}'::jsonb, :price, 100) returning id
				""").param("product", productId).param("sku", "vnpay-test-" + UUID.randomUUID())
				.param("price", PRICE).query(Long.class).single();
		variantIds.add(variantId);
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
	void vnpayOrderHoldsStock() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		assertThat(order.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
		assertThat(order.paymentMethod()).isEqualTo(PaymentMethod.VNPAY);
		assertThat(order.paymentExpiresAt()).isEqualTo(order.createdAt().plus(Duration.ofMinutes(15)));
		assertThat(order.cancellable()).isTrue();
		assertThat(stock()).isEqualTo(98);
		Cart cart = restTestClient.get().uri("/api/cart").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.exchange().expectStatus().isOk().expectBody(Cart.class).returnResult().getResponseBody();
		assertThat(cart).isNotNull();
		assertThat(cart.items()).isEmpty();
		assertThat(get(order.code())).isEqualTo(order);
	}

	@Test
	void paymentUrlIsSignedAndExpiresWithTheOrder() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		String url = paymentUrl(order.code());
		assertThat(url).startsWith(properties.getPayUrl() + "?");
		Map<String, String> params = parseQuery(url);
		assertThat(params).containsEntry("vnp_Version", "2.1.0").containsEntry("vnp_Command", "pay")
				.containsEntry("vnp_TmnCode", properties.getTmnCode())
				.containsEntry("vnp_Amount", Long.toString(order.total() * 100))
				.containsEntry("vnp_CurrCode", "VND")
				.containsEntry("vnp_OrderInfo", "Thanh toan don hang " + order.code())
				.containsEntry("vnp_OrderType", "other").containsEntry("vnp_Locale", "vn")
				.containsEntry("vnp_ReturnUrl", properties.getReturnUrl());
		assertThat(params.get("vnp_TxnRef")).startsWith(order.code() + "-");
		assertThat(params.get("vnp_TxnRef").substring(order.code().length() + 1)).matches("\\d+");
		assertThat(params.get("vnp_IpAddr")).isNotBlank();
		assertThat(params.get("vnp_CreateDate")).matches("\\d{14}");
		String expires = DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"))
				.format(order.paymentExpiresAt());
		assertThat(params.get("vnp_ExpireDate")).isEqualTo(expires);
		assertThat(signer.verify(params)).isTrue();
		assertThat(URI.create(url).getRawQuery()).isEqualTo(signer.query(params) + "&vnp_SecureHash=" + signer.sign(params));
		assertThat(parseQuery(paymentUrl(order.code())).get("vnp_TxnRef")).isNotEqualTo(params.get("vnp_TxnRef"));
	}

	@Test
	void ipnSuccessMarksPaid() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		expectIpn(signedCallback(order.code(), order.total() * 100, "00", "00"), "00", "Confirm Success");
		OrderDetail paid = get(order.code());
		assertThat(paid.status()).isEqualTo(OrderStatus.PAID);
		assertThat(paid.paidAt()).isNotNull();
		assertThat(paid.cancellable()).isFalse();
		assertThat(transactionNo(order.code())).isEqualTo(TRANSACTION_NO);
		assertThat(stock()).isEqualTo(98);
	}

	@Test
	void ipnIsIdempotent() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		expectIpn(params, "00", "Confirm Success");
		OrderDetail paid = get(order.code());
		long version = version(order.code());
		expectIpn(params, "02", "Order already confirmed");
		assertThat(get(order.code())).isEqualTo(paid);
		assertThat(version(order.code())).isEqualTo(version);
		assertThat(stock()).isEqualTo(98);
		callback("return", params).expectStatus().isOk().expectBody()
				.jsonPath("$.orderCode").isEqualTo(order.code())
				.jsonPath("$.paid").isEqualTo(true).jsonPath("$.message").isEqualTo("Thanh toán thành công");
		callback("return", signedCallback(order.code(), order.total() * 100, "24", "02"))
				.expectStatus().isOk().expectBody().jsonPath("$.paid").isEqualTo(true)
				.jsonPath("$.message").isEqualTo("Thanh toán thành công");
	}

	@Test
	void ipnRejectsTampering() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		params.put("vnp_Amount", "1");
		expectIpn(params, "97", "Invalid signature");
		assertThat(get(order.code())).isEqualTo(order);
		params = signedCallback(order.code(), order.total() * 100, "00", "00");
		params.put("vnp_TxnRef", "TNZZZZZZZZ-1");
		expectIpn(params, "97", "Invalid signature");
		expectIpn(signedCallback(order.code(), 1, "00", "00"), "04", "Invalid amount");
		expectIpn(signedCallback("TNZZZZZZZZ", order.total() * 100, "00", "00"), "01", "Order not found");
		assertThat(get(order.code())).isEqualTo(order);
		assertThat(stock()).isEqualTo(98);
	}

	@Test
	void confirmationChecksAmountBeforeOrderStatus() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		expectIpn(signedCallback(order.code(), order.total() * 100, "00", "00"), "00", "Confirm Success");
		expectIpn(signedCallback(order.code(), 1, "00", "00"), "04", "Invalid amount");
	}

	@Test
	void malformedAmountIsRejected() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		for (String amount : List.of("invalid", "-1", "999999999999999999999999999999999")) {
			Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
			params.put("vnp_Amount", amount);
			params.put("vnp_SecureHash", signer.sign(params));
			expectIpn(params, "04", "Invalid amount");
		}
		assertThat(get(order.code())).isEqualTo(order);
	}

	@Test
	void ipnUnexpectedErrorRollsBackPayment() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		params.put("vnp_TransactionNo", "1".repeat(21));
		params.put("vnp_SecureHash", signer.sign(params));
		expectIpn(params, "99", "Unknown error");
		assertThat(get(order.code())).isEqualTo(order);
		assertThat(transactionNo(order.code())).isNull();
		assertThat(stock()).isEqualTo(98);
	}

	@Test
	void concurrentIpnAndReturn() throws Exception {
		for (int i = 0; i < 5; i++) {
			OrderDetail order = place(PaymentMethod.VNPAY);
			long version = version(order.code());
			int stock = stock();
			Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
			List<PaymentResponse> responses = parallel(List.of(
					() -> response(callback("ipn", params)), () -> response(callback("return", params))));
			assertThat(responses).extracting(PaymentResponse::status).containsExactly(200, 200);
			assertThat(responses.getFirst().body().get("RspCode")).isIn("00", "02");
			assertThat(responses.getLast().body().get("paid")).isEqualTo(true);
			assertThat(get(order.code()).status()).isEqualTo(OrderStatus.PAID);
			assertThat(get(order.code()).paidAt()).isNotNull();
			assertThat(transactionNo(order.code())).isEqualTo(TRANSACTION_NO);
			assertThat(version(order.code())).isEqualTo(version + 1);
			assertThat(stock()).isEqualTo(stock);
		}
	}

	@Test
	void cancelledOnVnpayKeepsOrderPending() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "24", "02");
		expectIpn(params, "00", "Confirm Success");
		callback("return", params).expectStatus().isOk().expectBody()
				.jsonPath("$.orderCode").isEqualTo(order.code()).jsonPath("$.paid").isEqualTo(false)
				.jsonPath("$.message").isEqualTo("Bạn đã hủy thanh toán");
		assertThat(get(order.code())).isEqualTo(order);
		assertThat(stock()).isEqualTo(98);
		assertThat(transactionNo(order.code())).isNull();
		assertThat(signer.verify(parseQuery(paymentUrl(order.code())))).isTrue();
	}

	@Test
	void successRequiresBothResponseCodeAndTransactionStatus() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		for (String[] codes : List.of(new String[]{"00", "02"}, new String[]{"01", "00"})) {
			Map<String, String> params = signedCallback(order.code(), order.total() * 100, codes[0], codes[1]);
			expectIpn(params, "00", "Confirm Success");
			callback("return", params).expectStatus().isOk().expectBody().jsonPath("$.paid").isEqualTo(false)
					.jsonPath("$.message").isEqualTo("Thanh toán không thành công");
		}
		assertThat(get(order.code())).isEqualTo(order);
	}

	@Test
	@ExtendWith(OutputCaptureExtension.class)
	void paidAfterCancellationIsNotRevived(CapturedOutput output) {
		OrderDetail order = place(PaymentMethod.VNPAY);
		restTestClient.post().uri("/api/orders/{code}/cancel", order.code())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isOk();
		OrderDetail cancelled = get(order.code());
		expectIpn(signedCallback(order.code(), order.total() * 100, "00", "00"), "02", "Order already confirmed");
		assertThat(get(order.code())).isEqualTo(cancelled);
		assertThat(cancelled.status()).isEqualTo(OrderStatus.CANCELLED);
		assertThat(cancelled.paidAt()).isNull();
		assertThat(stock()).isEqualTo(100);
		assertThat(transactionNo(order.code())).isNull();
		assertThat(output.getAll()).contains("WARN", order.code(), TRANSACTION_NO);
	}

	@Test
	void paymentUrlRules() {
		OrderDetail cod = place(PaymentMethod.COD);
		assertThat(cod.paymentExpiresAt()).isNull();
		expectProblem(payment(token, cod.code()), 409, "Đơn hàng không còn chờ thanh toán");
		OrderDetail order = place(PaymentMethod.VNPAY);
		expectProblem(payment(register(), order.code()), 404, "Không tìm thấy đơn hàng");
		expectProblem(payment(token, "TNZZZZZZZZ"), 404, "Không tìm thấy đơn hàng");
		restTestClient.post().uri("/api/orders/{code}/payment", order.code())
				.exchange().expectStatus().isUnauthorized();
		jdbcClient.sql("update orders set payment_expires_at = now() - interval '1 minute' where code = :code")
				.param("code", order.code()).update();
		expectProblem(payment(token, order.code()), 409, "Đã hết thời gian thanh toán");
		// A signed callback can still confirm an expired reservation before it is cancelled.
		expectIpn(signedCallback(order.code(), order.total() * 100, "00", "00"), "00", "Confirm Success");
		expectProblem(payment(token, order.code()), 409, "Đơn hàng không còn chờ thanh toán");
	}

	@Test
	void returnRejectsBadSignature() {
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		params.put("vnp_SecureHash", "invalid");
		expectProblem(callback("return", params), 400, "Chữ ký thanh toán không hợp lệ");
		assertThat(get(order.code())).isEqualTo(order);
	}

	@Test
	void returnForUnknownOrderIs404() {
		expectProblem(callback("return", signedCallback("TNZZZZZZZZ", 100, "00", "00")),
				404, "Không tìm thấy đơn hàng");
	}

	@Test
	void callbacksArePublic() {
		expectIpn(Map.of(), "97", "Invalid signature");
		expectProblem(callback("return", Map.of()), 400, "Chữ ký thanh toán không hợp lệ");
		OrderDetail order = place(PaymentMethod.VNPAY);
		Map<String, String> params = signedCallback(order.code(), order.total() * 100, "00", "00");
		callback("return", params).expectStatus().isOk().expectBody().jsonPath("$.paid").isEqualTo(true);
		expectIpn(params, "02", "Order already confirmed");
	}

	private String register() {
		AuthResponse auth = restTestClient.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "vnpay+" + UUID.randomUUID() + "@mail.com", "password", "Password@123",
						"fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated().expectBody(AuthResponse.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		userIds.add(auth.user().id());
		return auth.accessToken();
	}

	private OrderDetail place(PaymentMethod method) {
		restTestClient.put().uri("/api/cart/items/{id}", variantId).header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).body(Map.of("quantity", 2)).exchange().expectStatus().isOk();
		PlaceOrderRequest request = new PlaceOrderRequest(UUID.randomUUID(), method, ADDRESS, null, PRICE * 2 + 30_000L);
		OrderDetail order = restTestClient.post().uri("/api/orders").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).body(request).exchange().expectStatus().isCreated()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private OrderDetail get(String code) {
		OrderDetail order = restTestClient.get().uri("/api/orders/{code}", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token).exchange().expectStatus().isOk()
				.expectBody(OrderDetail.class).returnResult().getResponseBody();
		assertThat(order).isNotNull();
		return order;
	}

	private int stock() {
		return jdbcClient.sql("select stock from product_variants where id = :id")
				.param("id", variantId).query(Integer.class).single();
	}

	private String transactionNo(String code) {
		return jdbcClient.sql("select payment_transaction_no from orders where code = :code")
				.param("code", code).query((rs, row) -> rs.getString(1)).optional().orElse(null);
	}

	private long version(String code) {
		return jdbcClient.sql("select version from orders where code = :code").param("code", code).query(Long.class).single();
	}

	private String paymentUrl(String code) {
		var result = payment(token, code).expectStatus().isOk().expectBody(Map.class).returnResult().getResponseBody();
		assertThat(result).isNotNull();
		return (String) result.get("paymentUrl");
	}

	private RestTestClient.ResponseSpec payment(String accessToken, String code) {
		return restTestClient.post().uri("/api/orders/{code}/payment", code)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken).exchange();
	}

	private Map<String, String> parseQuery(String url) {
		Map<String, String> params = new HashMap<>();
		for (String pair : URI.create(url).getRawQuery().split("&")) {
			String[] entry = pair.split("=", 2);
			params.put(entry[0], URLDecoder.decode(entry[1], StandardCharsets.US_ASCII));
		}
		return params;
	}

	private Map<String, String> signedCallback(String code, long amount, String responseCode, String transactionStatus) {
		Map<String, String> params = new HashMap<>(Map.of("vnp_TxnRef", code + "-" + Instant.now().getEpochSecond(),
				"vnp_Amount", Long.toString(amount), "vnp_ResponseCode", responseCode,
				"vnp_TransactionStatus", transactionStatus, "vnp_TransactionNo", TRANSACTION_NO,
				"vnp_TmnCode", properties.getTmnCode()));
		params.put("vnp_SecureHash", signer.sign(params));
		return params;
	}

	private RestTestClient.ResponseSpec callback(String path, Map<String, String> params) {
		return restTestClient.get().uri(builder -> {
			builder.path("/api/payments/vnpay/" + path);
			params.forEach(builder::queryParam);
			return builder.build();
		}).exchange();
	}

	private void expectIpn(Map<String, String> params, String code, String message) {
		callback("ipn", params).expectStatus().isOk().expectBody()
				.jsonPath("$.RspCode").isEqualTo(code).jsonPath("$.Message").isEqualTo(message);
	}

	private void expectProblem(RestTestClient.ResponseSpec response, int status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo(detail);
	}

	private PaymentResponse response(RestTestClient.ResponseSpec response) {
		var result = response.expectBody(Map.class).returnResult();
		assertThat(result.getResponseBody()).isNotNull();
		return new PaymentResponse(result.getStatus().value(), result.getResponseBody());
	}

	private List<PaymentResponse> parallel(List<Callable<PaymentResponse>> requests) throws Exception {
		ExecutorService executor = Executors.newFixedThreadPool(requests.size());
		CountDownLatch ready = new CountDownLatch(requests.size());
		CountDownLatch start = new CountDownLatch(1);
		List<Future<PaymentResponse>> futures = new ArrayList<>();
		try {
			for (Callable<PaymentResponse> request : requests) {
				futures.add(executor.submit(() -> {
					ready.countDown();
					assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
					return request.call();
				}));
			}
			assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			List<PaymentResponse> responses = new ArrayList<>();
			for (Future<PaymentResponse> future : futures) {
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

	private record PaymentResponse(int status, Map<?, ?> body) {
	}

}
