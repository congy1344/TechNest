package com.technest.flashsale;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.technest.common.ApiException;
import com.technest.flashsale.FlashSaleDtos.ActiveItem;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSale;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSaleItem;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSalePage;
import com.technest.flashsale.FlashSaleDtos.AdminFlashSaleStatus;
import com.technest.flashsale.FlashSaleDtos.CreateFlashSale;
import com.technest.flashsale.FlashSaleDtos.CreateFlashSaleItem;
import com.technest.flashsale.FlashSaleDtos.FlashSale;
import com.technest.flashsale.FlashSaleDtos.FlashSaleItem;
import com.technest.flashsale.FlashSaleDtos.FlashSaleStatus;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Transactional(readOnly = true)
public class FlashSaleService {

	private static final int ADMIN_PAGE_SIZE = 20;
	private static final String SALE_COLUMNS = "id, name, starts_at, ends_at";

	private final JdbcClient jdbcClient;
	private final Clock clock;
	private final FlashSaleSseHub sseHub;

	public FlashSaleService(JdbcClient jdbcClient, Clock clock, FlashSaleSseHub sseHub) {
		this.jdbcClient = jdbcClient;
		this.clock = clock;
		this.sseHub = sseHub;
	}

	@Transactional
	public FlashSale create(CreateFlashSale request) {
		if (!request.endsAt().isAfter(request.startsAt())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Thời gian kết thúc phải sau thời gian bắt đầu");
		}
		if (Duration.between(request.startsAt(), request.endsAt()).compareTo(Duration.ofDays(7)) > 0) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Flash sale chỉ được kéo dài tối đa 7 ngày");
		}
		List<Long> variantIds = request.items().stream().map(CreateFlashSaleItem::variantId).distinct().sorted().toList();
		if (variantIds.size() != request.items().size()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Mỗi biến thể chỉ được xuất hiện một lần trong chiến dịch");
		}
		// Lock shared variants in a fixed order before checking overlap, including concurrent admin requests.
		Map<Long, Variant> variants = jdbcClient.sql("""
				select id, price, stock from product_variants where id in (:ids) order by id for no key update
				""").param("ids", variantIds)
				.query((rs, row) -> new Variant(rs.getLong("id"), rs.getLong("price"), rs.getInt("stock"))).list()
				.stream().collect(Collectors.toMap(Variant::id, Function.identity()));
		long activeVariants = jdbcClient.sql("""
				select count(*) from product_variants v join products p on p.id = v.product_id
				where v.id in (:ids) and not p.archived
				""").param("ids", variantIds).query(Long.class).single();
		if (activeVariants != variantIds.size()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Không tìm thấy biến thể sản phẩm");
		}
		for (CreateFlashSaleItem item : request.items()) {
			Variant variant = variants.get(item.variantId());
			if (item.salePrice() >= variant.price()) {
				throw new ApiException(HttpStatus.BAD_REQUEST, "Giá flash sale phải thấp hơn giá gốc của biến thể");
			}
			if (item.quota() > variant.stock()) {
				throw new ApiException(HttpStatus.BAD_REQUEST, "Số suất flash sale không được vượt quá tồn kho hiện tại");
			}
		}
		boolean overlaps = jdbcClient.sql("""
				select exists (
					select 1 from flash_sale_items i join flash_sales s on s.id = i.flash_sale_id
					where i.variant_id in (:ids) and s.starts_at < :endsAt and s.ends_at > :startsAt
				)
				""").param("ids", variantIds).param("startsAt", Timestamp.from(request.startsAt()))
				.param("endsAt", Timestamp.from(request.endsAt())).query(Boolean.class).single();
		if (overlaps) {
			throw new ApiException(HttpStatus.CONFLICT, "Biến thể đã tham gia flash sale có khung giờ chồng nhau");
		}
		Instant now = clock.instant();
		if (!request.endsAt().isAfter(now)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Thời gian kết thúc phải sau thời điểm tạo chiến dịch");
		}
		long id = jdbcClient.sql("""
				insert into flash_sales (name, starts_at, ends_at) values (:name, :startsAt, :endsAt) returning id
				""").param("name", request.name()).param("startsAt", Timestamp.from(request.startsAt()))
				.param("endsAt", Timestamp.from(request.endsAt())).query(Long.class).single();
		for (CreateFlashSaleItem item : request.items()) {
			jdbcClient.sql("""
					insert into flash_sale_items (flash_sale_id, variant_id, sale_price, quota, per_user_limit)
					values (:saleId, :variantId, :salePrice, :quota, :perUserLimit)
					""").param("saleId", id).param("variantId", item.variantId()).param("salePrice", item.salePrice())
					.param("quota", item.quota()).param("perUserLimit", item.perUserLimit()).update();
		}
		FlashSale created = new FlashSale(id, request.name(), request.startsAt(), request.endsAt(),
				status(request.startsAt(), now),
				items(List.of(id)).getOrDefault(id, List.of()).stream().map(AdminFlashSaleItem::item).toList());
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					if (sseHub.hasSubscribers()) {
						sseHub.publishSnapshot(listCurrent());
					}
				}
			});
		}
		else if (sseHub.hasSubscribers()) {
			sseHub.publishSnapshot(listCurrent());
		}
		return created;
	}

	public List<FlashSale> listCurrent() {
		Instant now = clock.instant();
		List<SaleRow> sales = jdbcClient.sql("""
				select id, name, starts_at, ends_at from flash_sales
				where ends_at > :now and starts_at <= :upcomingUntil order by starts_at, id
				""").param("now", Timestamp.from(now)).param("upcomingUntil", Timestamp.from(now.plus(Duration.ofHours(24))))
				.query(this::saleRow).list();
		var items = items(sales.stream().map(SaleRow::id).toList());
		return sales.stream().map(sale -> new FlashSale(sale.id(), sale.name(), sale.startsAt(), sale.endsAt(),
				status(sale.startsAt(), now), items.getOrDefault(sale.id(), List.of()).stream()
						.map(AdminFlashSaleItem::item).toList())).toList();
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public AdminFlashSalePage listForAdmin(int page, AdminFlashSaleStatus status) {
		if (page < 0) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Số trang không hợp lệ");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
		String where = switch (status) {
			case UPCOMING -> " where starts_at > :now";
			case ACTIVE -> " where starts_at <= :now and ends_at > :now";
			case ENDED -> " where ends_at <= :now";
			case null -> "";
		};
		long total = jdbcClient.sql("select count(*) from flash_sales" + where)
				.param("now", Timestamp.from(now)).query(Long.class).single();
		List<SaleRow> sales = jdbcClient.sql("select " + SALE_COLUMNS + " from flash_sales" + where
				+ " order by starts_at desc, id desc limit :limit offset :offset")
				.param("now", Timestamp.from(now)).param("limit", ADMIN_PAGE_SIZE)
				.param("offset", (long) page * ADMIN_PAGE_SIZE).query(this::saleRow).list();
		var items = items(sales.stream().map(SaleRow::id).toList());
		return new AdminFlashSalePage(sales.stream().map(sale -> adminSale(sale, now,
				items.getOrDefault(sale.id(), List.of()))).toList(), page, (int) ((total + ADMIN_PAGE_SIZE - 1) / ADMIN_PAGE_SIZE));
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public AdminFlashSale getForAdmin(long id) {
		SaleRow sale = jdbcClient.sql("select " + SALE_COLUMNS + " from flash_sales where id = :id")
				.param("id", id).query(this::saleRow).optional().orElseThrow(this::saleNotFound);
		return adminSale(sale, clock.instant(), items(List.of(id)).getOrDefault(id, List.of()));
	}

	@Transactional
	public AdminFlashSale rename(long id, String name) {
		SaleRow sale = jdbcClient.sql("update flash_sales set name = :name where id = :id returning " + SALE_COLUMNS)
				.param("id", id).param("name", name.strip()).query(this::saleRow).optional().orElseThrow(this::saleNotFound);
		return adminSale(sale, clock.instant(), items(List.of(id)).getOrDefault(id, List.of()));
	}

	public ActiveItem findActiveItem(long itemId, Instant now) {
		return jdbcClient.sql("""
				select i.id, i.variant_id, i.sale_price, v.price, i.quota, i.sold, i.per_user_limit, s.starts_at, s.ends_at
				from flash_sale_items i join flash_sales s on s.id = i.flash_sale_id
				join product_variants v on v.id = i.variant_id
				join products p on p.id = v.product_id where i.id = :id and not p.archived
				""").param("id", itemId).query((rs, row) -> {
					if (now.isBefore(rs.getTimestamp("starts_at").toInstant())
							|| !now.isBefore(rs.getTimestamp("ends_at").toInstant())) {
						throw new ApiException(HttpStatus.CONFLICT, "Flash sale chưa bắt đầu hoặc đã kết thúc");
					}
					return new ActiveItem(rs.getLong("id"), rs.getLong("variant_id"), rs.getLong("sale_price"),
							rs.getLong("price"), rs.getInt("quota"), rs.getInt("sold"), rs.getInt("per_user_limit"));
				}).optional()
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm flash sale"));
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public GateSeed loadGateSeed(long itemId, Instant now) {
		SeedRow row = jdbcClient.sql("""
				select i.id, i.variant_id, i.quota, i.sold, v.stock, i.per_user_limit, s.starts_at, s.ends_at
				from flash_sale_items i join flash_sales s on s.id = i.flash_sale_id
				join product_variants v on v.id = i.variant_id
				join products p on p.id = v.product_id where i.id = :id and not p.archived
				""").param("id", itemId).query((rs, rowNum) -> {
					Instant startsAt = rs.getTimestamp("starts_at").toInstant();
					Instant endsAt = rs.getTimestamp("ends_at").toInstant();
					if (now.isBefore(startsAt) || !now.isBefore(endsAt)) {
						throw new ApiException(HttpStatus.CONFLICT, "Flash sale chưa bắt đầu hoặc đã kết thúc");
					}
					return new SeedRow(rs.getLong("id"), rs.getLong("variant_id"),
							Math.max(0, rs.getInt("quota") - rs.getInt("sold")), rs.getInt("stock"),
							rs.getInt("per_user_limit"), startsAt, endsAt);
				}).optional()
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm flash sale"));
		Map<Long, Integer> usages = new HashMap<>();
		jdbcClient.sql("""
				select user_id, quantity from flash_sale_usages
				where flash_sale_item_id = :id and quantity > 0
				""").param("id", itemId).query((rs, rowNum) -> {
					usages.put(rs.getLong("user_id"), rs.getInt("quantity"));
					return null;
				}).list();
		return new GateSeed(row.itemId(), row.variantId(), row.quotaRemaining(), row.stockRemaining(),
				row.perUserLimit(), row.startsAt(), row.endsAt(), Map.copyOf(usages));
	}

	private Map<Long, List<AdminFlashSaleItem>> items(List<Long> saleIds) {
		if (saleIds.isEmpty()) {
			return Map.of();
		}
		return jdbcClient.sql("""
				select i.flash_sale_id, i.id, i.variant_id, p.slug, p.name as product_name, v.name as variant_name,
				       v.sku, v.stock, p.archived,
				       v.price, i.sale_price, i.quota, i.sold, i.per_user_limit,
				       (select image.url from product_images image where image.product_id = p.id
				        order by image.position, image.id limit 1) as thumbnail_url
				from flash_sale_items i join product_variants v on v.id = i.variant_id
				join products p on p.id = v.product_id where i.flash_sale_id in (:ids) order by i.id
				""").param("ids", saleIds).query((rs, row) -> {
					FlashSaleItem detail = new FlashSaleItem(rs.getLong("id"), rs.getLong("variant_id"),
							rs.getString("slug"), rs.getString("product_name"), rs.getString("variant_name"),
							rs.getString("thumbnail_url"), rs.getLong("price"), rs.getLong("sale_price"),
							rs.getInt("quota"), rs.getInt("sold"), rs.getInt("per_user_limit"));
					return new SaleItemRow(rs.getLong("flash_sale_id"),
							new AdminFlashSaleItem(detail, rs.getString("sku"), rs.getInt("stock"), rs.getBoolean("archived")));
				}).list().stream().collect(Collectors.groupingBy(SaleItemRow::saleId,
						Collectors.mapping(SaleItemRow::item, Collectors.toList())));
	}

	private SaleRow saleRow(ResultSet rs, int row) throws SQLException {
		return new SaleRow(rs.getLong("id"), rs.getString("name"), rs.getTimestamp("starts_at").toInstant(),
				rs.getTimestamp("ends_at").toInstant());
	}

	private AdminFlashSale adminSale(SaleRow sale, Instant now, List<AdminFlashSaleItem> items) {
		AdminFlashSaleStatus status = !sale.endsAt().isAfter(now) ? AdminFlashSaleStatus.ENDED
				: sale.startsAt().isAfter(now) ? AdminFlashSaleStatus.UPCOMING : AdminFlashSaleStatus.ACTIVE;
		return new AdminFlashSale(sale.id(), sale.name(), sale.startsAt(), sale.endsAt(), status, items);
	}

	private ApiException saleNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy chiến dịch flash sale");
	}

	private FlashSaleStatus status(Instant startsAt, Instant now) {
		return startsAt.isAfter(now) ? FlashSaleStatus.UPCOMING : FlashSaleStatus.ACTIVE;
	}

	private record Variant(long id, long price, int stock) {
	}

	private record SaleRow(long id, String name, Instant startsAt, Instant endsAt) {
	}

	private record SaleItemRow(long saleId, AdminFlashSaleItem item) {
	}

	private record SeedRow(long itemId, long variantId, int quotaRemaining, int stockRemaining, int perUserLimit,
			Instant startsAt, Instant endsAt) {
	}

	public record GateSeed(long itemId, long variantId, int quotaRemaining, int stockRemaining, int perUserLimit,
			Instant startsAt, Instant endsAt, Map<Long, Integer> userUsages) {
	}

}
