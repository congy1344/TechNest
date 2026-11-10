package com.technest.auth;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.auth.AuthDtos.LoginRequest;
import com.technest.auth.AuthDtos.RegisterRequest;
import com.technest.user.User;
import com.technest.user.UserResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

	private final AuthService auth;
	private final TokenService tokens;
	private final Duration refreshTtl;
	private final SecureRandom random = new SecureRandom();

	public AuthController(AuthService auth, TokenService tokens,
			@Value("${app.auth.refresh-ttl}") Duration refreshTtl) {
		this.auth = auth;
		this.tokens = tokens;
		this.refreshTtl = refreshTtl;
	}

	@PostMapping("/register")
	public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
		return response(auth.register(request), HttpStatus.CREATED);
	}

	@PostMapping("/login")
	public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
		return response(auth.authenticate(request), HttpStatus.OK);
	}

	private ResponseEntity<AuthResponse> response(User user, HttpStatus status) {
		byte[] bytes = new byte[32];
		random.nextBytes(bytes);
		// shortcut: cookie issuance only; Task 2 adds hash persistence, rotation and revocation.
		String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		ResponseCookie cookie = ResponseCookie.from("refresh_token", raw)
				.httpOnly(true).secure(true).sameSite("Lax").path("/api/auth").maxAge(refreshTtl).build();
		AuthResponse body = new AuthResponse(tokens.issueAccessToken(user), tokens.accessTtlSeconds(),
				UserResponse.from(user));
		return ResponseEntity.status(status).header(HttpHeaders.SET_COOKIE, cookie.toString()).body(body);
	}

}
