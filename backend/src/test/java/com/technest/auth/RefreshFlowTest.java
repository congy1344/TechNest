package com.technest.auth;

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
class RefreshFlowTest {

	private static final String PASSWORD = "Password@123";

	@Autowired
	RestTestClient restTestClient;

	@Test
	void refreshRotatesCookie() {
		String cookie = login();
		var result = refresh(cookie)
				.expectStatus().isOk()
				.expectHeader().value(HttpHeaders.SET_COOKIE, value -> assertThat(value)
						.contains("HttpOnly", "Secure", "SameSite=Lax", "Path=/api/auth", "Max-Age=604800"))
				.expectBody(AuthPayload.class).returnResult();
		assertThat(cookiePair(result.getResponseHeaders().getFirst(HttpHeaders.SET_COOKIE))).isNotEqualTo(cookie);
		AuthPayload auth = result.getResponseBody();
		assertThat(auth).isNotNull();
		assertThat(auth.accessToken()).isNotBlank();
		assertThat(auth.expiresIn()).isEqualTo(900);
		restTestClient.get().uri("/api/me")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + auth.accessToken()).exchange()
				.expectStatus().isOk()
				.expectBody().jsonPath("$.email").isEqualTo(auth.user().get("email"));
	}

	@Test
	void reusedTokenRevokesFamily() {
		String cookieA = login();
		String cookieB = cookiePair(refresh(cookieA).expectStatus().isOk()
				.expectBody().returnResult().getResponseHeaders().getFirst(HttpHeaders.SET_COOKIE));
		assertUnauthorizedAndCleared(refresh(cookieA));
		assertUnauthorizedAndCleared(refresh(cookieB));
	}

	@Test
	void logoutRevokes() {
		String cookie = login();
		assertLoggedOut(restTestClient.post().uri("/api/auth/logout")
				.header(HttpHeaders.COOKIE, cookie).exchange());
		assertUnauthorizedAndCleared(refresh(cookie));
		assertLoggedOut(restTestClient.post().uri("/api/auth/logout")
				.header(HttpHeaders.COOKIE, cookie).exchange());
		assertLoggedOut(restTestClient.post().uri("/api/auth/logout").exchange());
	}

	@Test
	void missingOrGarbageCookieIs401() {
		assertUnauthorizedAndCleared(restTestClient.post().uri("/api/auth/refresh").exchange());
		assertUnauthorizedAndCleared(refresh("refresh_token=abc"));
	}

	private String login() {
		String email = "refresh+" + UUID.randomUUID() + "@mail.com";
		restTestClient.post().uri("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", PASSWORD, "fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated();
		return cookiePair(restTestClient.post().uri("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", PASSWORD))
				.exchange().expectStatus().isOk().expectBody().returnResult()
				.getResponseHeaders().getFirst(HttpHeaders.SET_COOKIE));
	}

	private RestTestClient.ResponseSpec refresh(String cookie) {
		return restTestClient.post().uri("/api/auth/refresh")
				.header(HttpHeaders.COOKIE, cookie).exchange();
	}

	private void assertUnauthorizedAndCleared(RestTestClient.ResponseSpec response) {
		response.expectStatus().isUnauthorized()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectHeader().value(HttpHeaders.SET_COOKIE, cookie -> assertThat(cookie)
						.contains("refresh_token=;", "Max-Age=0", "Path=/api/auth", "HttpOnly", "Secure", "SameSite=Lax"))
				.expectBody().jsonPath("$.status").isEqualTo(401)
				.jsonPath("$.detail").isNotEmpty();
	}

	private void assertLoggedOut(RestTestClient.ResponseSpec response) {
		response.expectStatus().isNoContent()
				.expectHeader().value(HttpHeaders.SET_COOKIE, cookie -> assertThat(cookie)
						.contains("refresh_token=;", "Max-Age=0", "Path=/api/auth", "HttpOnly", "Secure", "SameSite=Lax"));
	}

	private String cookiePair(String header) {
		assertThat(header).isNotNull().startsWith("refresh_token=");
		String pair = header.split(";", 2)[0];
		assertThat(pair).isNotEqualTo("refresh_token=");
		return pair;
	}

	private record AuthPayload(String accessToken, long expiresIn, Map<String, Object> user) {
	}

}
