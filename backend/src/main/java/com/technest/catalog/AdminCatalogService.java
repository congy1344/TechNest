package com.technest.catalog;

import java.net.URI;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.technest.catalog.AdminCatalogDtos.*;
import com.technest.catalog.CatalogDtos.VariantResponse;
import com.technest.common.ApiException;
import com.technest.flashsale.FlashSaleRedisGate;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Service
@Transactional(readOnly = true)
public class AdminCatalogService {

	private static final int PAGE_SIZE = 20;
	private static final String NO_PRODUCT = "Không tìm thấy sản phẩm";
	private static final String NO_VARIANT = "Không tìm thấy biến thể";
	private static final String ARCHIVED = "Sản phẩm đã lưu trữ";
	private static final String SEARCH = """
			from products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
			where :q = '' or strpos(immutable_unaccent(lower(p.name)), immutable_unaccent(lower(:q))) > 0
			or exists (select 1 from product_variants v where v.product_id = p.id and strpos(lower(v.sku), lower(:q)) > 0)
			""";
	private static final String VARIANT_COLUMNS = "id, sku, name, attributes, price, compare_at_price, stock";

	private final JdbcClient jdbc;
	private final JsonMapper json;
	private final Clock clock;
	private final FlashSaleRedisGate flashSaleRedisGate;

	public AdminCatalogService(JdbcClient jdbc, JsonMapper json, Clock clock, FlashSaleRedisGate flashSaleRedisGate) {
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
		this.flashSaleRedisGate = flashSaleRedisGate;
	}

	public AdminProductPage list(int page, String query) {
		String q = query.trim();
		if (page < 0 || q.length() > 200) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Trang hoặc từ khóa tìm kiếm không hợp lệ");
		}
		long total = jdbc.sql("select count(*) " + SEARCH).param("q", q).query(Long.class).single();
		var items = jdbc.sql("""
				select p.id, p.slug, p.name, p.archived, b.name as brand, c.name as category,
				       (select count(*) from product_variants v where v.product_id = p.id) as variant_count,
				       (select coalesce(sum(v.stock), 0) from product_variants v where v.product_id = p.id) as stock
				""" + SEARCH + " order by p.created_at desc, p.id desc limit :limit offset :offset")
				.param("q", q).param("limit", PAGE_SIZE).param("offset", (long) page * PAGE_SIZE)
				.query(ProductSummary.class).list();
		return new AdminProductPage(items, page, (int) ((total + PAGE_SIZE - 1) / PAGE_SIZE));
	}

	public CatalogOptions options() {
		return new CatalogOptions(jdbc.sql("select slug, name from brands order by name, id").query(CatalogOption.class).list(),
				jdbc.sql("select slug, name from categories order by position, id").query(CatalogOption.class).list());
	}

	public VariantOptionPage searchVariants(int page, String query) {
		String q = query.strip();
		if (page < 0 || q.length() > 200) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Trang hoặc từ khóa tìm kiếm không hợp lệ");
		}
		String matches = """
				from product_variants v join products p on p.id = v.product_id
				where not p.archived and (
				    strpos(immutable_unaccent(lower(p.name)), immutable_unaccent(lower(:q))) > 0
				    or strpos(immutable_unaccent(lower(v.name)), immutable_unaccent(lower(:q))) > 0
				    or strpos(lower(v.sku), lower(:q)) > 0
				)
				""";
		long total = jdbc.sql("select count(*) " + matches).param("q", q).query(Long.class).single();
		var items = jdbc.sql("select v.id, p.id as product_id, p.name as product_name, v.name, v.sku, v.price, v.stock "
				+ matches + " order by p.name, p.id, v.id limit :limit offset :offset")
				.param("q", q).param("limit", PAGE_SIZE).param("offset", (long) page * PAGE_SIZE)
				.query(VariantOption.class).list();
		return new VariantOptionPage(items, page, (int) ((total + PAGE_SIZE - 1) / PAGE_SIZE));
	}

	public AdminProduct get(long id) {
		ProductRow row = jdbc.sql("""
				select p.slug, p.name, p.archived, p.description, cast(p.specs as text) as specs,
				       b.slug as brand, c.slug as category
				from products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id where p.id = :id
				""").param("id", id).query(ProductRow.class).optional().orElseThrow(() -> notFound(NO_PRODUCT));
		var images = jdbc.sql("select url from product_images where product_id = :id order by position")
				.param("id", id).query(String.class).list();
		var variants = jdbc.sql("select " + VARIANT_COLUMNS + " from product_variants where product_id = :id order by id")
				.param("id", id).query(this::variant).list();
		var product = new ProductInput(row.name(), row.brand(), row.category(), row.description(),
				json.readValue(row.specs(), new TypeReference<Map<String, Object>>() {}), images);
		return new AdminProduct(id, row.slug(), row.archived(), product, variants);
	}

	@Transactional
	public AdminProduct create(CreateProduct request) {
		ProductInput input = request.product();
		validateImages(input.images());
		long id = productParams(jdbc.sql("""
				insert into products (slug, name, brand_id, category_id, description, specs)
				values (:slug, :name, :brand, :category, :description, cast(:specs as jsonb))
				on conflict (slug) do nothing returning id
				""").param("slug", request.slug()), input).query(Long.class).optional()
				.orElseThrow(() -> fieldError(HttpStatus.CONFLICT, "slug", "Slug đã được sử dụng"));
		replaceImages(id, input.images());
		return get(id);
	}

	@Transactional
	public AdminProduct update(long id, ProductInput input) {
		validateImages(input.images());
		requireActive(lockProduct(id));
		productParams(jdbc.sql("""
				update products set name = :name, brand_id = :brand, category_id = :category,
				    description = :description, specs = cast(:specs as jsonb) where id = :id
				""").param("id", id), input).update();
		replaceImages(id, input.images());
		return get(id);
	}

	@Transactional
	public void archive(long id) {
		if (lockProduct(id)) {
			return;
		}
		// Serialize archiving with checkout and campaign creation on the variant rows.
		jdbc.sql("select id from product_variants where product_id = :id order by id for no key update")
				.param("id", id).query(Long.class).list();
		boolean hasCampaign = jdbc.sql("""
				select exists (select 1 from product_variants v join flash_sale_items i on i.variant_id = v.id
				join flash_sales s on s.id = i.flash_sale_id where v.product_id = :id and s.ends_at > :now)
				""").param("id", id).param("now", Timestamp.from(clock.instant())).query(Boolean.class).single();
		if (hasCampaign) {
			throw new ApiException(HttpStatus.CONFLICT, "Sản phẩm đang có flash sale đang chạy hoặc đã lên lịch");
		}
		jdbc.sql("update products set archived = true where id = :id").param("id", id).update();
	}

	@Transactional
	public VariantResponse saveVariant(long id, Long variantId, VariantInput input) {
		requireActive(lockProduct(id));
		if (input.compareAtPrice() != null && input.compareAtPrice().compareTo(input.price()) <= 0) {
			throw fieldError(HttpStatus.BAD_REQUEST, "compareAtPrice", "Giá niêm yết phải lớn hơn giá bán");
		}
		String sku = input.sku().strip();
		if (variantId == null) {
			return variantParams(jdbc.sql("""
					insert into product_variants (product_id, sku, name, attributes, price, compare_at_price, stock)
					values (:id, :sku, :name, cast(:attributes as jsonb), :price, :compare, 0)
					on conflict (sku) do nothing returning
					""" + VARIANT_COLUMNS), id, sku, input).query(this::variant).optional()
					.orElseThrow(() -> fieldError(HttpStatus.CONFLICT, "sku", "SKU đã được sử dụng"));
		}
		try {
			var saved = variantParams(jdbc.sql("""
					update product_variants set sku = :sku, name = :name, attributes = cast(:attributes as jsonb),
					    price = :price, compare_at_price = :compare where product_id = :id and id = :variantId returning
					""" + VARIANT_COLUMNS).param("variantId", variantId), id, sku, input)
					.query(this::variant).optional().orElseThrow(() -> notFound(NO_VARIANT));
			boolean conflicts = jdbc.sql("""
					select exists (select 1 from flash_sale_items i join flash_sales s on s.id = i.flash_sale_id
					where i.variant_id = :id and s.ends_at > :now and i.sale_price >= :price)
					""").param("id", variantId).param("now", Timestamp.from(clock.instant()))
					.param("price", input.price()).query(Boolean.class).single();
			if (conflicts) {
				throw fieldError(HttpStatus.CONFLICT, "price", "Giá bán phải lớn hơn giá của flash sale đang áp dụng hoặc đã lên lịch");
			}
			return saved;
		}
		catch (DuplicateKeyException ex) {
			throw fieldError(HttpStatus.CONFLICT, "sku", "SKU đã được sử dụng");
		}
	}

	@Transactional
	public StockAdjustment adjust(long id, long variantId, AdjustStock request) {
		int delta = request.delta().intValueExact();
		if (delta == 0) {
			throw fieldError(HttpStatus.BAD_REQUEST, "delta", "Mức điều chỉnh phải khác 0");
		}
		boolean archived = lockProduct(id);
		jdbc.sql("select id from product_variants where id = :variantId and product_id = :id for no key update")
				.param("variantId", variantId).param("id", id).query(Long.class).optional()
				.orElseThrow(() -> notFound(NO_VARIANT));
		var previous = jdbc.sql("select delta, stock from stock_adjustments where variant_id = :id and client_request_id = :request")
				.param("id", variantId).param("request", request.clientRequestId()).query(AdjustmentRow.class).optional();
		if (previous.isPresent()) {
			if (previous.get().delta() != delta) {
				throw fieldError(HttpStatus.CONFLICT, "delta", "Mã yêu cầu đã được sử dụng cho mức điều chỉnh khác");
			}
			return new StockAdjustment(previous.get().stock());
		}
		requireActive(archived);
		// Leave room for any units that can still be returned by customer cancellation or VNPay expiry.
		int stock = jdbc.sql("""
				update product_variants set stock = cast(stock as bigint) + :delta where id = :id
				and cast(stock as bigint) + :delta between 0 and 2147483647 - (
				    select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id
				    where i.variant_id = :id and o.status in ('CONFIRMED', 'PENDING_PAYMENT'))
				returning stock
				""").param("id", variantId).param("delta", delta).query(Integer.class).optional()
				.orElseThrow(() -> fieldError(HttpStatus.CONFLICT, "delta", "Tồn kho sau điều chỉnh vượt giới hạn cho phép"));
		jdbc.sql("insert into stock_adjustments (variant_id, client_request_id, delta, stock) values (:id, :key, :delta, :stock)")
				.param("id", variantId).param("key", request.clientRequestId()).param("delta", delta).param("stock", stock).update();
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					flashSaleRedisGate.evictVariant(variantId);
				}
			});
		}
		else {
			flashSaleRedisGate.evictVariant(variantId);
		}
		return new StockAdjustment(stock);
	}

	private boolean lockProduct(long id) {
		return jdbc.sql("select archived from products where id = :id for no key update")
				.param("id", id).query(Boolean.class).optional().orElseThrow(() -> notFound(NO_PRODUCT));
	}

	private void requireActive(boolean archived) {
		if (archived) {
			throw new ApiException(HttpStatus.CONFLICT, ARCHIVED);
		}
	}

	private JdbcClient.StatementSpec productParams(JdbcClient.StatementSpec statement, ProductInput input) {
		long brand = jdbc.sql("select id from brands where slug = :slug").param("slug", input.brand())
				.query(Long.class).optional().orElseThrow(() -> fieldError(HttpStatus.BAD_REQUEST, "brand", "Hãng không hợp lệ"));
		long category = jdbc.sql("select id from categories where slug = :slug").param("slug", input.category())
				.query(Long.class).optional().orElseThrow(() -> fieldError(HttpStatus.BAD_REQUEST, "category", "Danh mục không hợp lệ"));
		return statement.param("name", input.name().strip()).param("brand", brand).param("category", category)
				.param("description", input.description()).param("specs", json.writeValueAsString(input.specs()));
	}

	private JdbcClient.StatementSpec variantParams(JdbcClient.StatementSpec statement, long id, String sku, VariantInput input) {
		Long compare = input.compareAtPrice() == null ? null : input.compareAtPrice().longValueExact();
		return statement.param("id", id).param("sku", sku).param("name", input.name().strip())
				.param("attributes", json.writeValueAsString(input.attributes())).param("price", input.price().longValueExact())
				.param("compare", compare, Types.BIGINT);
	}

	private VariantResponse variant(ResultSet row, int index) throws SQLException {
		return new VariantResponse(row.getLong("id"), row.getString("sku"), row.getString("name"),
				json.readValue(row.getString("attributes"), new TypeReference<Map<String, String>>() {}),
				row.getLong("price"), row.getObject("compare_at_price", Long.class), row.getInt("stock"));
	}

	private void replaceImages(long id, List<String> images) {
		jdbc.sql("delete from product_images where product_id = :id").param("id", id).update();
		for (int index = 0; index < images.size(); index++) {
			jdbc.sql("insert into product_images (product_id, url, position) values (:id, :url, :position)")
					.param("id", id).param("url", images.get(index)).param("position", index).update();
		}
	}

	private static final Set<String> ALLOWED_IMAGE_HOSTS = Set.of(
			"images.unsplash.com",
			"cdn2.cellphones.com.vn",
			"bizweb.dktcdn.net"
	);

	private void validateImages(List<String> images) {
		for (String image : images) {
			try {
				URI url = URI.create(image);
				if ("https".equals(url.getScheme()) && url.getHost() != null
						&& ALLOWED_IMAGE_HOSTS.contains(url.getHost())
						&& url.getPort() == -1 && url.getUserInfo() == null && url.getFragment() == null
						&& !url.getPath().isEmpty()) {
					continue;
				}
			}
			catch (IllegalArgumentException ignored) {
				// Return the same field error for malformed and unsupported URLs.
			}
			throw fieldError(HttpStatus.BAD_REQUEST, "images", "Ảnh phải dùng URL HTTPS từ nguồn được hỗ trợ");
		}
	}

	private ApiException fieldError(HttpStatus status, String field, String message) {
		return new ApiException(status, message, Map.of(field, message));
	}

	private ApiException notFound(String message) {
		return new ApiException(HttpStatus.NOT_FOUND, message);
	}

	private record ProductRow(String slug, String name, boolean archived, String description, String specs,
			String brand, String category) {
	}

	private record AdjustmentRow(int delta, int stock) {
	}
}
