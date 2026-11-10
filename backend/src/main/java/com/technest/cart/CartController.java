package com.technest.cart;

import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartRequest;
import com.technest.cart.CartDtos.SetQuantityRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cart")
public class CartController {

	private final CartService carts;

	public CartController(CartService carts) {
		this.carts = carts;
	}

	@GetMapping
	public Cart get(@AuthenticationPrincipal Jwt jwt) {
		return carts.get(Long.parseLong(jwt.getSubject()));
	}

	@PutMapping("/items/{variantId}")
	public Cart setQuantity(@AuthenticationPrincipal Jwt jwt, @PathVariable long variantId,
			@Valid @RequestBody SetQuantityRequest request) {
		return carts.setQuantity(Long.parseLong(jwt.getSubject()), variantId, request.quantity());
	}

	@DeleteMapping("/items/{variantId}")
	public Cart remove(@AuthenticationPrincipal Jwt jwt, @PathVariable long variantId) {
		return carts.remove(Long.parseLong(jwt.getSubject()), variantId);
	}

	@PostMapping("/merge")
	public Cart merge(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CartRequest request) {
		return carts.merge(Long.parseLong(jwt.getSubject()), request.items());
	}

}
