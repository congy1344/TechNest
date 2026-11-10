package com.technest.auth;

import java.time.Duration;

import com.technest.auth.AuthDtos.AuthResponse;
import com.technest.auth.AuthDtos.LoginRequest;
import com.technest.auth.AuthDtos.RegisterRequest;
import com.technest.common.ApiException;
import com.technest.user.User;
import com.technest.user.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

	private final AuthService auth;
	private final TokenService tokens;
	private final RefreshTokenService refreshTokens;
	private final Duration refreshTtl;

	public AuthController(AuthService auth, TokenService tokens, RefreshTokenService refreshTokens,
			@Value("${app.auth.refresh-ttl}") Duration refreshTtl) {
		this.auth = auth;
		this.tokens = tokens;
		this.refreshTokens = refreshTokens;
		this.refreshTtl = refreshTtl;
	}

	@PostMapping("/register")
	public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
		User user = auth.register(request);
		return response(user, refreshTokens.issue(user), HttpStatus.CREATED);
	}

	@PostMapping("/login")
	public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest servletRequest) {
		// ponytail: Next proxy IP here; enable server.forward-headers-strategy with a trusted proxy at deployment.
		User user = auth.authenticate(request, servletRequest.getRemoteAddr());
		return response(user, refreshTokens.issue(user), HttpStatus.OK);
	}

	@PostMapping("/refresh")
	public ResponseEntity<AuthResponse> refresh(
			@CookieValue(name = "refresh_token", required = false) String raw, HttpServletResponse response) {
		try {
			RefreshTokenService.Rotation rotation = refreshTokens.rotate(raw);
			return response(rotation.user(), rotation.newRaw(), HttpStatus.OK);
		}
		catch (ApiException ex) {
			if (ex.getStatus() == HttpStatus.UNAUTHORIZED) {
				response.setHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString());
			}
			throw ex;
		}
	}

	@PostMapping("/logout")
	public ResponseEntity<Void> logout(@CookieValue(name = "refresh_token", required = false) String raw) {
		refreshTokens.revoke(raw);
		return ResponseEntity.noContent()
				.header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
	}

	private ResponseEntity<AuthResponse> response(User user, String raw, HttpStatus status) {
		AuthResponse body = new AuthResponse(tokens.issueAccessToken(user), tokens.accessTtlSeconds(),
				UserResponse.from(user));
		return ResponseEntity.status(status)
				.header(HttpHeaders.SET_COOKIE, cookie(raw, refreshTtl).toString()).body(body);
	}

	private ResponseCookie cookie(String raw, Duration maxAge) {
		return ResponseCookie.from("refresh_token", raw)
				.httpOnly(true).secure(true).sameSite("Lax").path("/api/auth").maxAge(maxAge).build();
	}

}
