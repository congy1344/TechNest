package com.technest.user;

import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MeController {

	private final UserRepository users;

	public MeController(UserRepository users) {
		this.users = users;
	}

	@GetMapping("/api/me")
	public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
		Long id;
		try {
			id = Long.valueOf(jwt.getSubject());
		}
		catch (NumberFormatException ex) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ");
		}
		return users.findById(id).map(UserResponse::from)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ"));
	}

}
