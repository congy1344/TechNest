package com.technest.auth;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class LoginAttemptRedisTest {

	private static final String PASSWORD = "Password@123";
	private static final String WRONG_PASSWORD = "WrongPassword@123";

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	StringRedisTemplate redis;

	@Autowired
	JdbcClient jdbcClient;

	private final List<String> emails = new ArrayList<>();

	@AfterEach
	void cleanUp() {
		for (String email : emails) {
			Set<String> keys = redis.keys("technest:auth:login-fail:" + email + "|*");
			if (keys != null && !keys.isEmpty()) {
				redis.delete(keys);
			}
		}
		if (!emails.isEmpty()) {
			jdbcClient.sql("delete from users where email in (:emails)").param("emails", emails).update();
		}
	}

	@Test
	void failedAttemptsStoredInRedisWithTtlAndClearedOnSuccess() {
		String lockedEmail = register();
		for (int i = 0; i < 5; i++) {
			login(lockedEmail, WRONG_PASSWORD).expectStatus().isUnauthorized();
		}

		Set<String> lockedKeys = redis.keys("technest:auth:login-fail:" + lockedEmail + "|*");
		assertThat(lockedKeys).hasSize(1);
		String lockedKey = lockedKeys.iterator().next();
		assertThat(redis.opsForValue().get(lockedKey)).isEqualTo("5");
		assertThat(redis.getExpire(lockedKey)).isPositive();

		login(lockedEmail, PASSWORD)
				.expectStatus().isEqualTo(429)
				.expectBody().jsonPath("$.detail").isEqualTo("Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.");

		String recoveredEmail = register();
		for (int i = 0; i < 4; i++) {
			login(recoveredEmail, WRONG_PASSWORD).expectStatus().isUnauthorized();
		}
		Set<String> partialKeys = redis.keys("technest:auth:login-fail:" + recoveredEmail + "|*");
		assertThat(partialKeys).hasSize(1);
		assertThat(redis.opsForValue().get(partialKeys.iterator().next())).isEqualTo("4");

		login(recoveredEmail, PASSWORD).expectStatus().isOk();
		assertThat(redis.keys("technest:auth:login-fail:" + recoveredEmail + "|*")).isEmpty();
	}

	private String register() {
		String email = "redis-rate+" + UUID.randomUUID() + "@mail.com";
		emails.add(email);
		restTestClient.post().uri("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", PASSWORD, "fullName", "Nguyễn An"))
				.exchange().expectStatus().isCreated();
		return email;
	}

	private RestTestClient.ResponseSpec login(String email, String password) {
		return restTestClient.post().uri("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", email, "password", password))
				.exchange();
	}

}
