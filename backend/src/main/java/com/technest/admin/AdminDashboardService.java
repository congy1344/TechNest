package com.technest.admin;

import java.math.BigInteger;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.technest.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminDashboardService {

	private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
	private static final String DELIVERED_IN_RANGE = "status = 'DELIVERED' and delivered_at >= :start and delivered_at < :end";
	private final JdbcClient jdbc;
	private final Clock clock;

	public AdminDashboardService(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public Dashboard get(String from, String to, String groupBy) {
		LocalDate last = to == null ? LocalDate.now(clock.withZone(VIETNAM)) : parseDate(to);
		LocalDate first = from == null ? last.minusDays(29) : parseDate(from);
		if (first.isAfter(last) || ChronoUnit.DAYS.between(first, last) >= 366) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Khoảng ngày phải có từ 1 đến 366 ngày");
		}
		String unit = groupBy == null ? "day" : groupBy;
		if (!unit.equals("day") && !unit.equals("month")) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Chỉ có thể nhóm theo ngày hoặc tháng");
		}
		Map<String, Timestamp> bounds = Map.of("start", boundary(first), "end", boundary(last.plusDays(1)));
		long ordersPlaced = jdbc.sql("select count(*) from orders where created_at >= :start and created_at < :end")
				.params(bounds).query(Long.class).single();
		Map<LocalDate, String> revenueByDate = jdbc.sql("""
				select cast(date_trunc(:unit, delivered_at at time zone 'Asia/Ho_Chi_Minh') as date) as bucket,
				       sum(total) as revenue
				from orders where
				""" + DELIVERED_IN_RANGE + " group by bucket")
				.params(bounds).param("unit", unit)
				.query((rs, row) -> new RevenuePoint(rs.getObject("bucket", LocalDate.class), rs.getString("revenue")))
				.list().stream().collect(Collectors.toMap(RevenuePoint::date, RevenuePoint::revenue));
		boolean monthly = unit.equals("month");
		List<RevenuePoint> series = new ArrayList<>();
		for (LocalDate day = monthly ? first.withDayOfMonth(1) : first; !day.isAfter(last);
				day = monthly ? day.plusMonths(1) : day.plusDays(1)) {
			series.add(new RevenuePoint(day, revenueByDate.getOrDefault(day, "0")));
		}
		// SQL sums bigint as numeric, so decimal strings preserve VND totals beyond JavaScript's integer range.
		String revenue = revenueByDate.values().stream().map(BigInteger::new).reduce(BigInteger.ZERO, BigInteger::add).toString();
		List<TopVariant> top = jdbc.sql("""
				select i.sku, sum(i.quantity) as quantity,
				       (array_agg(i.product_name order by o.delivered_at desc, o.id desc, i.id desc))[1] as product_name,
				       (array_agg(i.variant_name order by o.delivered_at desc, o.id desc, i.id desc))[1] as variant_name
				from orders o join order_items i on i.order_id = o.id where
				""" + DELIVERED_IN_RANGE + " group by i.sku order by quantity desc, i.sku limit 5")
				.params(bounds).query(TopVariant.class).list();
		List<LowStockVariant> lowStock = jdbc.sql("""
				select p.id as product_id, v.id as variant_id, p.name as product_name, v.name as variant_name, v.sku, v.stock
				from product_variants v join products p on p.id = v.product_id
				where not p.archived and v.stock <= 5 order by v.stock, p.name, v.id
				""").query(LowStockVariant.class).list();
		return new Dashboard(first, last, unit, ordersPlaced, revenue, series, top, lowStock);
	}

	private LocalDate parseDate(String value) {
		try {
			if (value.matches("\\d{4}-\\d{2}-\\d{2}") && !value.startsWith("0000")) return LocalDate.parse(value);
		}
		catch (DateTimeParseException ignored) {
			// Invalid dates and invalid formats share the same API error.
		}
		throw new ApiException(HttpStatus.BAD_REQUEST, "Ngày phải hợp lệ và có định dạng YYYY-MM-DD");
	}

	private Timestamp boundary(LocalDate date) {
		return Timestamp.from(date.atStartOfDay(VIETNAM).toInstant());
	}

	public record Dashboard(LocalDate from, LocalDate to, String groupBy, long ordersPlaced, String revenue,
			List<RevenuePoint> series, List<TopVariant> topVariants, List<LowStockVariant> lowStock) {
	}

	public record RevenuePoint(LocalDate date, String revenue) {
	}

	public record TopVariant(String sku, long quantity, String productName, String variantName) {
	}

	public record LowStockVariant(long productId, long variantId, String productName, String variantName, String sku, int stock) {
	}
}
