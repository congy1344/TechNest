package com.technest.cart;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartIssue;
import com.technest.cart.CartDtos.CartItem;
import com.technest.cart.CartDtos.CartLine;
import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.technest.cart.CartDtos.MAX_PER_LINE;
import static com.technest.cart.CartDtos.QUANTITY_MESSAGE;

@Service
@Transactional(readOnly = true)
public class CartService {

	private static final int MAX_LINES = 50;
	private static final String LINE_LIMIT_MESSAGE = "Giỏ hàng tối đa 50 sản phẩm";
	private static final String SELECT_ITEMS = """
			select v.id as variant_id, v.sku, p.slug as product_slug, p.name as product_name,
			       v.name as variant_name, v.price, v.compare_at_price,
			       case when p.archived then 0 else v.stock end as stock, c.quantity,
			       (select i.url from product_images i where i.product_id = p.id
			        order by i.position, i.id limit 1) as thumbnail_url
			""";

	private static final String JOIN_PRODUCTS = """
			join product_variants v on v.id = c.variant_id
			join products p on p.id = v.product_id
			""";

	private final JdbcClient jdbcClient;

	public CartService(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public Cart get(long userId) {
		return cart(jdbcClient.sql(SELECT_ITEMS + " from cart_items c " + JOIN_PRODUCTS
				+ " where c.user_id = :userId order by c.added_at desc, c.variant_id desc")
				.param("userId", userId).query(this::mapItem).list());
	}

	@Transactional
	public Cart setQuantity(long userId, long variantId, int quantity) {
		validateQuantity(quantity);
		lockUser(userId);
		int stock = stock(variantId)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm"));
		if (stock == 0) {
			throw new ApiException(HttpStatus.CONFLICT, "Sản phẩm đã hết hàng");
		}
		if (quantity > stock) {
			throw new ApiException(HttpStatus.CONFLICT, "Chỉ còn " + stock + " sản phẩm");
		}
		checkLineLimit(userId, variantId);
		jdbcClient.sql("""
				insert into cart_items (user_id, variant_id, quantity) values (:userId, :variantId, :quantity)
				on conflict (user_id, variant_id) do update set quantity = excluded.quantity
				""").param("userId", userId).param("variantId", variantId).param("quantity", quantity).update();
		return get(userId);
	}

	@Transactional
	public Cart remove(long userId, long variantId) {
		lockUser(userId);
		jdbcClient.sql("delete from cart_items where user_id = :userId and variant_id = :variantId")
				.param("userId", userId).param("variantId", variantId).update();
		return get(userId);
	}

	@Transactional
	public Cart merge(long userId, List<CartLine> lines) {
		lines.forEach(line -> validateQuantity(line.quantity()));
		lockUser(userId);
		for (CartLine line : lines) {
			Optional<Integer> stock = stock(line.variantId());
			if (stock.isEmpty() || stock.get() == 0) {
				continue;
			}
			checkLineLimit(userId, line.variantId());
			jdbcClient.sql("""
					insert into cart_items (user_id, variant_id, quantity)
					values (:userId, :variantId, least(:quantity, :maxPerLine, :stock))
					on conflict (user_id, variant_id) do update
					set quantity = least(cart_items.quantity + excluded.quantity, :maxPerLine, :stock)
					""").param("userId", userId).param("variantId", line.variantId())
					.param("quantity", line.quantity()).param("maxPerLine", MAX_PER_LINE)
					.param("stock", stock.get()).update();
		}
		return get(userId);
	}

	public Cart preview(List<CartLine> lines) {
		if (lines.isEmpty()) {
			return cart(List.of());
		}
		List<String> values = new ArrayList<>();
		Map<String, Object> params = new LinkedHashMap<>();
		for (int index = 0; index < lines.size(); index++) {
			CartLine line = lines.get(index);
			validateQuantity(line.quantity());
			values.add("(cast(:variant" + index + " as bigint), cast(:quantity" + index + " as integer), " + index + ")");
			params.put("variant" + index, line.variantId());
			params.put("quantity" + index, line.quantity());
		}
		return cart(jdbcClient.sql("with requested(variant_id, quantity, position) as (values "
				+ String.join(", ", values) + ") " + SELECT_ITEMS + " from requested c " + JOIN_PRODUCTS
				+ " order by c.position").params(params).query(this::mapItem).list());
	}

	@Transactional
	public void clear(long userId) {
		lockUser(userId);
		jdbcClient.sql("delete from cart_items where user_id = :userId").param("userId", userId).update();
	}

	private Optional<Integer> stock(long variantId) {
		return jdbcClient.sql("""
				select v.stock from product_variants v join products p on p.id = v.product_id
				where v.id = :variantId and not p.archived
				""")
				.param("variantId", variantId).query(Integer.class).optional();
	}

	@Transactional
	public void lockUser(long userId) {
		// Serialize writes per user so concurrent new lines cannot bypass the 50-line limit.
		jdbcClient.sql("select id from users where id = :userId for update").param("userId", userId)
				.query(Long.class).optional()
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ"));
	}

	private void checkLineLimit(long userId, long variantId) {
		boolean full = jdbcClient.sql("""
				select count(*) >= :maxLines and count(*) filter (where variant_id = :variantId) = 0
				from cart_items where user_id = :userId
				""").param("maxLines", MAX_LINES).param("variantId", variantId).param("userId", userId)
				.query(Boolean.class).single();
		if (full) {
			throw new ApiException(HttpStatus.CONFLICT, LINE_LIMIT_MESSAGE);
		}
	}

	private void validateQuantity(int quantity) {
		if (quantity < 1 || quantity > MAX_PER_LINE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, QUANTITY_MESSAGE);
		}
	}

	private CartItem mapItem(ResultSet rs, int row) throws SQLException {
		int quantity = rs.getInt("quantity");
		int stock = rs.getInt("stock");
		CartIssue issue = stock == 0 ? CartIssue.OUT_OF_STOCK
				: quantity > stock ? CartIssue.INSUFFICIENT_STOCK : null;
		return new CartItem(rs.getLong("variant_id"), rs.getString("sku"), rs.getString("product_slug"),
				rs.getString("product_name"), rs.getString("variant_name"), rs.getString("thumbnail_url"),
				rs.getLong("price"), rs.getObject("compare_at_price", Long.class), quantity, stock,
				Math.min(MAX_PER_LINE, stock), issue);
	}

	private Cart cart(List<CartItem> items) {
		if (items.size() > MAX_LINES) {
			throw new ApiException(HttpStatus.CONFLICT, LINE_LIMIT_MESSAGE);
		}
		long subtotal = 0;
		int totalQuantity = 0;
		boolean hasIssues = false;
		for (CartItem item : items) {
			totalQuantity += item.quantity();
			if (item.issue() == null) {
				subtotal += item.price() * item.quantity();
			}
			else {
				hasIssues = true;
			}
		}
		return new Cart(items, subtotal, totalQuantity, hasIssues);
	}

}
