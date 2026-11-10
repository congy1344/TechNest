package com.technest.auth;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import com.technest.auth.AuthDtos.LoginRequest;
import com.technest.auth.AuthDtos.RegisterRequest;
import com.technest.common.ApiException;
import com.technest.user.Role;
import com.technest.user.User;
import com.technest.user.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

	private final UserRepository users;
	private final PasswordEncoder passwords;
	private final LoginAttemptService loginAttempts;
	private final String dummyPasswordHash;

	public AuthService(UserRepository users, PasswordEncoder passwords, LoginAttemptService loginAttempts) {
		this.users = users;
		this.passwords = passwords;
		this.loginAttempts = loginAttempts;
		this.dummyPasswordHash = passwords.encode("unused-account-password");
	}

	@Transactional
	public User register(RegisterRequest request) {
		validatePasswordBytes(request.password());
		if (users.existsByEmail(request.email())) {
			throw new ApiException(HttpStatus.CONFLICT, "Email đã được sử dụng");
		}
		try {
			return users.saveAndFlush(new User(request.email(), request.fullName(),
					passwords.encode(request.password()), Role.CUSTOMER));
		}
		catch (DataIntegrityViolationException ex) {
			// Two concurrent registrations with the same email: the unique index decides.
			throw new ApiException(HttpStatus.CONFLICT, "Email đã được sử dụng");
		}
	}

	@Transactional(readOnly = true)
	public User authenticate(LoginRequest request, String clientIp) {
		String key = request.email() + "|" + clientIp;
		loginAttempts.check(key);
		validatePasswordBytes(request.password());
		User user = users.findByEmail(request.email()).orElse(null);
		// Check a hash even for unknown emails to avoid a fast account-existence signal.
		boolean matches = passwords.matches(request.password(), user == null ? dummyPasswordHash : user.getPasswordHash());
		if (user == null || !matches) {
			loginAttempts.onFailure(key);
			throw new ApiException(HttpStatus.UNAUTHORIZED, "Email hoặc mật khẩu không đúng");
		}
		loginAttempts.onSuccess(key);
		return user;
	}

	private void validatePasswordBytes(String password) {
		if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Mật khẩu quá dài",
					Map.of("password", "Mật khẩu quá dài"));
		}
	}

}
