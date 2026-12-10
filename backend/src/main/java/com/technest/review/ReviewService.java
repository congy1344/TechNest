package com.technest.review;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;

import com.technest.common.ApiException;
import com.technest.review.ReviewController.EligibilityStatus;
import com.technest.review.ReviewController.ProductReview;
import com.technest.review.ReviewController.ReviewInput;
import com.technest.review.ReviewController.ReviewPage;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReviewService {

	private static final int PAGE_SIZE = 10;
	private final JdbcClient jdbc;

	public ReviewService(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public ReviewPage list(String slug, int page) {
		long productId = productId(slug);
		RatingSummary summary = jdbc.sql("""
				select count(*) as total, coalesce(round(avg(rating), 1), 0) as average
				from product_reviews where product_id = :productId
				""").param("productId", productId)
				.query((rs, row) -> new RatingSummary(rs.getLong("total"), rs.getBigDecimal("average"))).single();
		List<ProductReview> items = jdbc.sql("""
				select id, rating, comment, created_at from product_reviews
				where product_id = :productId order by created_at desc, id desc limit :limit offset :offset
				""").param("productId", productId).param("limit", PAGE_SIZE).param("offset", (long) page * PAGE_SIZE)
				.query((rs, row) -> mapReview(rs)).list();
		return new ReviewPage(items, page, PAGE_SIZE, summary.total(), summary.average());
	}

	public EligibilityStatus eligibility(String slug, long userId) {
		return eligibility(productId(slug), userId);
	}

	@Transactional
	public ProductReview create(String slug, long userId, ReviewInput input) {
		long productId = productId(slug);
		return switch (eligibility(productId, userId)) {
			case ALREADY_REVIEWED -> throw duplicate();
			case DELIVERY_REQUIRED -> throw new ApiException(HttpStatus.FORBIDDEN,
					"Bạn chỉ có thể đánh giá sản phẩm đã nhận hàng");
			case ELIGIBLE -> {
				String comment = input.comment() == null ? "" : input.comment().strip();
				yield jdbc.sql("""
						insert into product_reviews (product_id, user_id, rating, comment)
						values (:productId, :userId, :rating, nullif(:comment, ''))
						on conflict (product_id, user_id) do nothing
						returning id, rating, comment, created_at
						""").param("productId", productId).param("userId", userId)
						.param("rating", input.rating().intValueExact()).param("comment", comment)
						.query((rs, row) -> mapReview(rs)).optional().orElseThrow(ReviewService::duplicate);
			}
		};
	}

	private EligibilityStatus eligibility(long productId, long userId) {
		return jdbc.sql("""
				select case
					when exists (select 1 from product_reviews where product_id = :productId and user_id = :userId)
						then 'ALREADY_REVIEWED'
					when exists (
						select 1 from orders o
						join order_items oi on oi.order_id = o.id
						join product_variants v on v.id = oi.variant_id
						where o.user_id = :userId and o.status = 'DELIVERED' and v.product_id = :productId
					) then 'ELIGIBLE'
					else 'DELIVERY_REQUIRED'
				end
				""").param("productId", productId).param("userId", userId)
				.query((rs, row) -> EligibilityStatus.valueOf(rs.getString(1))).single();
	}

	private long productId(String slug) {
		return jdbc.sql("select id from products where slug = :slug and not archived")
				.param("slug", slug).query(Long.class).optional()
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm"));
	}

	private static ProductReview mapReview(ResultSet rs) throws SQLException {
		return new ProductReview(rs.getLong("id"), rs.getInt("rating"), rs.getString("comment"),
				rs.getObject("created_at", OffsetDateTime.class).toInstant());
	}

	private static ApiException duplicate() {
		return new ApiException(HttpStatus.CONFLICT, "Bạn đã đánh giá sản phẩm này");
	}

	private record RatingSummary(long total, BigDecimal average) {}
}
