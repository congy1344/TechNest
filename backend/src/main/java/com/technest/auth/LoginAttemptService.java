package com.technest.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class LoginAttemptService {

	private static final int MAX_FAILURES = 5;
	private static final Duration WINDOW = Duration.ofMinutes(15);

	// ponytail: in-memory, per instance; chuyển sang bảng Postgres hoặc Redis khi chạy nhiều instance
	private final ConcurrentHashMap<String, Attempts> attempts = new ConcurrentHashMap<>();
	private final Clock clock;

	public LoginAttemptService(Clock clock) {
		this.clock = clock;
	}

	public void check(String key) {
		Instant now = clock.instant();
		Attempts current = attempts.computeIfPresent(key,
				(ignored, value) -> now.isBefore(value.expiresAt()) ? value : null);
		if (current != null && current.failures() >= MAX_FAILURES) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.");
		}
	}

	public void onFailure(String key) {
		Instant now = clock.instant();
		attempts.compute(key, (ignored, current) -> current == null || !now.isBefore(current.expiresAt())
				? new Attempts(1, now.plus(WINDOW))
				: new Attempts(Math.min(current.failures() + 1, MAX_FAILURES), current.expiresAt()));
	}

	public void onSuccess(String key) {
		attempts.remove(key);
	}

	private record Attempts(int failures, Instant expiresAt) {
	}

}
