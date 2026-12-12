package com.technest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class SmokeTest {

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Test
	void rootReturnsServiceStatus() {
		restTestClient.get().uri("/").exchange()
				.expectStatus().isOk()
				.expectBody()
				.jsonPath("$.service").isEqualTo("TechNest API")
				.jsonPath("$.status").isEqualTo("UP");
	}

	@Test
	void healthIsUp() {
		restTestClient.get().uri("/actuator/health").exchange()
				.expectStatus().isOk()
				.expectBody().jsonPath("$.status").isEqualTo("UP");
	}

	@Test
	void unaccentExtensionInstalled() {
		assertThat(jdbcTemplate.queryForObject("select unaccent('Điện thoại')", String.class))
				.isEqualTo("Dien thoai");
	}

	@Test
	void apiDocsArePublic() {
		restTestClient.get().uri("/v3/api-docs").exchange()
				.expectStatus().isOk();
	}

	@Test
	void otherEndpointsRequireAuth() {
		restTestClient.get().uri("/api/anything").exchange()
				.expectStatus().isUnauthorized();
	}

}
