package com.technest.auth;

import java.util.Map;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
class SecurityRulesTest {

	private static final String PASSWORD = "Password@123";
	private static final String WRONG_PASSWORD = "WrongPassword@123";

	@Autowired
	RestTestClient restTestClient;

	@Value("${app.admin.email}")
	String adminEmail;

	@Value("${app.admin.password}")
	String adminPassword;

	@Test
	void sixthFailedLoginIs429() {
		String email = randomEmail();
		register(email).expectStatus().isCreated();
		for (int i = 0; i < 5; i++) {
			login(email, WRONG_PASSWORD).expectStatus().isUnauthorized();
		}
		login(email, PASSWORD)
				.expectStatus().isEqualTo(429)
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail")
				.isEqualTo("Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.");
	}

	@Test
	void successResetsCounter() {
		String email = randomEmail();
		register(email).expectStatus().isCreated();
		for (int i = 0; i < 4; i++) {
			login(email, WRONG_PASSWORD).expectStatus().isUnauthorized();
		}
		login(email, PASSWORD).expectStatus().isOk();
		for (int i = 0; i < 4; i++) {
			login(email, WRONG_PASSWORD).expectStatus().isUnauthorized();
		}
	}

	@Test
	void adminBootstrapped() {
		login(adminEmail, adminPassword)
				.expectStatus().isOk()
				.expectBody().jsonPath("$.user.role").isEqualTo("ADMIN");
	}

	@Test
	void customerForbiddenOnAdmin() {
		AuthPayload customer = register(randomEmail()).expectStatus().isCreated()
				.expectBody(AuthPayload.class).returnResult().getResponseBody();
		assertThat(customer).isNotNull();
		restTestClient.get().uri("/api/admin/ping")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + customer.accessToken()).exchange()
				.expectStatus().isForbidden();

		AuthPayload admin = login(adminEmail, adminPassword).expectStatus().isOk()
				.expectBody(AuthPayload.class).returnResult().getResponseBody();
		assertThat(admin).isNotNull();
		restTestClient.get().uri("/api/admin/ping")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + admin.accessToken()).exchange()
				.expectStatus().value(status -> assertThat(status).isNotIn(401, 403));
	}

	private RestTestClient.ResponseSpec register(String email) {
		return restTestClient.post().uri("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", PASSWORD, "fullName", "Nguyễn An"))
				.exchange();
	}

	private RestTestClient.ResponseSpec login(String email, String password) {
		return restTestClient.post().uri("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", password))
				.exchange();
	}

	private String randomEmail() {
		return "security+" + UUID.randomUUID() + "@mail.com";
	}

	private record AuthPayload(String accessToken, long expiresIn, Map<String, Object> user) {
	}

}
