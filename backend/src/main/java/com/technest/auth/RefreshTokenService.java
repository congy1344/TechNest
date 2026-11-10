package com.technest.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import com.technest.common.ApiException;
import com.technest.user.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RefreshTokenService {

	private final RefreshTokenRepository refreshTokens;
	private final Duration refreshTtl;
	private final SecureRandom random = new SecureRandom();

	public RefreshTokenService(RefreshTokenRepository refreshTokens,
			@Value("${app.auth.refresh-ttl}") Duration refreshTtl) {
		this.refreshTokens = refreshTokens;
		this.refreshTtl = refreshTtl;
	}

	@Transactional
	public String issue(User user) {
		return issue(user, UUID.randomUUID(), Instant.now());
	}

	// Reuse must commit family revocation even though the caller receives a 401.
	@Transactional(noRollbackFor = ApiException.class)
	public Rotation rotate(String raw) {
		RefreshToken token = findLocked(raw).orElseThrow(this::unauthorized);
		Instant now = Instant.now();
		if (token.getRevokedAt() != null) {
			refreshTokens.revokeFamily(token.getFamilyId(), now);
			throw unauthorized();
		}
		if (!token.getExpiresAt().isAfter(now)) {
			throw unauthorized();
		}
		token.revoke(now);
		User user = token.getUser();
		return new Rotation(user, issue(user, token.getFamilyId(), now));
	}

	@Transactional
	public void revoke(String raw) {
		findLocked(raw).ifPresent(token -> token.revoke(Instant.now()));
	}

	private Optional<RefreshToken> findLocked(String raw) {
		if (raw == null || raw.isBlank()) {
			return Optional.empty();
		}
		String hash = hash(raw);
		// One user lock serializes rotation and revocation even for different tokens in a family.
		return refreshTokens.lockUserByTokenHash(hash)
				.flatMap(user -> refreshTokens.findByTokenHash(hash));
	}

	private String issue(User user, UUID familyId, Instant now) {
		byte[] bytes = new byte[32];
		random.nextBytes(bytes);
		String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		refreshTokens.save(new RefreshToken(user, hash(raw), familyId, now.plus(refreshTtl), now));
		return raw;
	}

	private String hash(String raw) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
					.digest(raw.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 không khả dụng", ex);
		}
	}

	private ApiException unauthorized() {
		return new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
	}

	public record Rotation(User user, String newRaw) {
	}

}
