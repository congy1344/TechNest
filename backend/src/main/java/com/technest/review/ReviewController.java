package com.technest.review;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReviewController {

	private final ReviewService reviews;

	public ReviewController(ReviewService reviews) {
		this.reviews = reviews;
	}

	@GetMapping("/api/catalog/products/{slug}/reviews")
	public ReviewPage productReviews(@PathVariable String slug, @RequestParam(defaultValue = "0") @PositiveOrZero int page) {
		return reviews.list(slug, page);
	}

	@GetMapping("/api/reviews/{slug}/eligibility")
	public ReviewEligibility reviewEligibility(@AuthenticationPrincipal Jwt jwt, @PathVariable String slug) {
		return new ReviewEligibility(reviews.eligibility(slug, Long.parseLong(jwt.getSubject())));
	}

	@PostMapping("/api/reviews/{slug}")
	@ResponseStatus(HttpStatus.CREATED)
	public ProductReview createReview(@AuthenticationPrincipal Jwt jwt, @PathVariable String slug,
			@Valid @RequestBody ReviewInput input) {
		return reviews.create(slug, Long.parseLong(jwt.getSubject()), input);
	}

	public record ReviewInput(
			@NotNull @Min(1) @Max(5) @Digits(integer = 1, fraction = 0)
			@Schema(implementation = Integer.class, minimum = "1", maximum = "5") BigDecimal rating,
			@Size(max = 1000) @Pattern(regexp = "[^\\x00]*")
			@Schema(nullable = true, requiredMode = Schema.RequiredMode.NOT_REQUIRED) String comment) {}

	public record ProductReview(long id, int rating, @Schema(nullable = true) String comment, Instant createdAt) {}

	public record ReviewPage(List<ProductReview> items, int page, int pageSize, long total, BigDecimal averageRating) {}

	public record ReviewEligibility(EligibilityStatus status) {}

	public enum EligibilityStatus {
		ELIGIBLE, ALREADY_REVIEWED, DELIVERY_REQUIRED
	}
}
