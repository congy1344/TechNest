package com.technest.user;

import java.nio.charset.StandardCharsets;

import com.technest.auth.AuthDtos.RegisterRequest;
import jakarta.validation.Validator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrap implements ApplicationRunner {

	private final UserRepository users;
	private final PasswordEncoder passwords;
	private final Validator validator;
	private final String email;
	private final String password;

	public AdminBootstrap(UserRepository users, PasswordEncoder passwords, Validator validator,
			@Value("${app.admin.email}") String email, @Value("${app.admin.password}") String password) {
		this.users = users;
		this.passwords = passwords;
		this.validator = validator;
		this.email = email;
		this.password = password;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		if (email.isBlank() || password.isBlank()) {
			return;
		}
		RegisterRequest admin = new RegisterRequest(email, password, "Quản trị viên");
		if (users.existsByEmail(admin.email())) {
			return;
		}
		if (!validator.validate(admin).isEmpty() || password.getBytes(StandardCharsets.UTF_8).length > 72) {
			throw new IllegalStateException("Cấu hình tài khoản admin không hợp lệ");
		}
		users.save(new User(admin.email(), admin.fullName(), passwords.encode(password), Role.ADMIN));
	}

}
