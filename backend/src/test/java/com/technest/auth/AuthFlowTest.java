package com.technest.auth;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class AuthFlowTest {

	private static final String PASSWORD = "Password@123";

	@Autowired
	RestTestClient restTestClient;

	@Test
	void registerReturnsTokenAndUser() {
		String email = randomEmail();
		register(email, PASSWORD)
				.expectStatus().isCreated()
				.expectHeader().value(HttpHeaders.SET_COOKIE, cookie -> assertThat(cookie)
						.contains("refresh_token=", "HttpOnly", "Secure", "SameSite=Lax", "Path=/api/auth", "Max-Age=604800"))
				.expectBody()
				.jsonPath("$.accessToken").isNotEmpty()
				.jsonPath("$.expiresIn").isEqualTo(900)
				.jsonPath("$.user.id").isNumber()
				.jsonPath("$.user.email").isEqualTo(email)
				.jsonPath("$.user.fullName").isEqualTo("Nguyễn An")
				.jsonPath("$.user.role").isEqualTo("CUSTOMER")
				.jsonPath("$.user.passwordHash").doesNotExist();
	}

	@Test
	void emailIsNormalized() {
		String email = "An+" + UUID.randomUUID() + "@Mail.com";
		register(" " + email + " ", PASSWORD).expectStatus().isCreated();
		login(email.toLowerCase(Locale.ROOT), PASSWORD)
				.expectStatus().isOk()
				.expectHeader().value(HttpHeaders.SET_COOKIE, cookie -> assertThat(cookie)
						.contains("refresh_token=", "HttpOnly", "Secure", "SameSite=Lax", "Path=/api/auth"))
				.expectBody().jsonPath("$.user.email").isEqualTo(email.toLowerCase(Locale.ROOT));
		register(email.toUpperCase(Locale.ROOT), PASSWORD)
				.expectStatus().isEqualTo(409)
				.expectBody().jsonPath("$.detail").isEqualTo("Email đã được sử dụng");
	}

	@Test
	void validationErrorsAreReported() {
		register(randomEmail(), "short")
				.expectStatus().isBadRequest()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.errors.password").isNotEmpty();
		register("abc", PASSWORD)
				.expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.email").isNotEmpty();
		restTestClient.post().uri("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", randomEmail(), "password", PASSWORD, "fullName", " "))
				.exchange().expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.fullName").isNotEmpty();
		login(randomEmail(), "short")
				.expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.password").isNotEmpty();
	}

	@Test
	void passwordOver72BytesRejected() {
		String email = randomEmail();
		String password = "ệ".repeat(30);
		register(email, password)
				.expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.password").isNotEmpty();
		login(email, password)
				.expectStatus().isBadRequest()
				.expectBody().jsonPath("$.errors.password").isNotEmpty();
	}

	@Test
	void wrongPasswordIs401() {
		String email = randomEmail();
		register(email, PASSWORD).expectStatus().isCreated();
		login(email, "WrongPassword@123")
				.expectStatus().isUnauthorized()
				.expectBody().jsonPath("$.detail").isEqualTo("Email hoặc mật khẩu không đúng");
		login(randomEmail(), PASSWORD)
				.expectStatus().isUnauthorized()
				.expectBody().jsonPath("$.detail").isEqualTo("Email hoặc mật khẩu không đúng");
	}

	@Test
	void meRequiresToken() {
		String email = randomEmail();
		AuthPayload auth = register(email, PASSWORD)
				.expectStatus().isCreated().expectBody(AuthPayload.class).returnResult().getResponseBody();
		assertThat(auth).isNotNull();
		restTestClient.get().uri("/api/me").exchange()
				.expectStatus().isUnauthorized()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.status").isEqualTo(401);
		restTestClient.get().uri("/api/me")
				.header(HttpHeaders.AUTHORIZATION, "Bearer invalid-token").exchange()
				.expectStatus().isUnauthorized()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
		restTestClient.get().uri("/api/me")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + auth.accessToken()).exchange()
				.expectStatus().isOk()
				.expectBody().jsonPath("$.email").isEqualTo(email);
		restTestClient.get().uri("/api/admin/ping")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + auth.accessToken()).exchange()
				.expectStatus().isForbidden()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
	}

	private RestTestClient.ResponseSpec register(String email, String password) {
		return restTestClient.post().uri("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", password, "fullName", "Nguyễn An"))
				.exchange();
	}

	private RestTestClient.ResponseSpec login(String email, String password) {
		return restTestClient.post().uri("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", password))
				.exchange();
	}

	private String randomEmail() {
		return "an+" + UUID.randomUUID() + "@mail.com";
	}

	private record AuthPayload(String accessToken, long expiresIn, Map<String, Object> user) {
	}

}
