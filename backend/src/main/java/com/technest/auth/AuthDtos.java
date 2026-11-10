package com.technest.auth;

import java.util.Locale;

import com.technest.user.UserResponse;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

	private AuthDtos() {
	}

	public record RegisterRequest(
			@Email(message = "Email không hợp lệ")
			@NotBlank(message = "Vui lòng nhập email")
			@Size(max = 254, message = "Email tối đa 254 ký tự") String email,
			@NotBlank(message = "Vui lòng nhập mật khẩu")
			@Size(min = 8, message = "Mật khẩu tối thiểu 8 ký tự") String password,
			@NotBlank(message = "Vui lòng nhập họ tên")
			@Size(max = 100, message = "Họ tên tối đa 100 ký tự") String fullName) {

		public RegisterRequest {
			email = normalizeEmail(email);
		}

	}

	public record LoginRequest(
			@Email(message = "Email không hợp lệ")
			@NotBlank(message = "Vui lòng nhập email")
			@Size(max = 254, message = "Email tối đa 254 ký tự") String email,
			@NotBlank(message = "Vui lòng nhập mật khẩu")
			@Size(min = 8, message = "Mật khẩu tối thiểu 8 ký tự") String password) {

		public LoginRequest {
			email = normalizeEmail(email);
		}

	}

	public record AuthResponse(String accessToken, long expiresIn, UserResponse user) {
	}

	private static String normalizeEmail(String email) {
		return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
	}

}
