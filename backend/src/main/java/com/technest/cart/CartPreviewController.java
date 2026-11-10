package com.technest.cart;

import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CartPreviewController {

	private final CartService carts;

	public CartPreviewController(CartService carts) {
		this.carts = carts;
	}

	@PostMapping("/api/catalog/cart/preview")
	public Cart preview(@Valid @RequestBody CartRequest request) {
		return carts.preview(request.items());
	}

}
