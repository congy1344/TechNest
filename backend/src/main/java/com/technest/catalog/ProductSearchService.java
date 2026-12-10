package com.technest.catalog;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import com.technest.catalog.CatalogDtos.BrandFacet;
import com.technest.catalog.CatalogDtos.Facets;
import com.technest.catalog.CatalogDtos.ProductCard;
import com.technest.catalog.CatalogDtos.ProductPage;
import com.technest.catalog.CatalogDtos.ProductSuggestion;
import com.technest.catalog.CatalogDtos.SpecFacet;
import com.technest.catalog.CatalogDtos.SpecValue;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ProductSearchService {

	// ponytail: price_from tính lúc truy vấn; thêm cột denormalized khi catalog lên hàng chục nghìn sản phẩm.
	private static final String PRICES = """
			with prices as (
			    select product_id, min(price) as price_from,
			           (array_agg(compare_at_price order by price, id))[1] as compare_at_price,
			           bool_or(stock > 0) as in_stock,
			           max(price) > min(price) as has_price_range
			    from product_variants group by product_id
			)
			""";

	private static final String FROM = """
			from products p
			join categories c on c.id = p.category_id
			join brands b on b.id = p.brand_id
			join prices pr on pr.product_id = p.id
			""";

	private static final String THUMBNAIL = """
			(select i.url from product_images i where i.product_id = p.id
			 order by i.position, i.id limit 1) as thumbnail_url
			""";

	private final JdbcClient jdbcClient;

	public ProductSearchService(JdbcClient jdbcClient) {
		this.jdbcClient = jdbcClient;
	}

	public ProductPage list(ProductQuery query) {
		Filter filter = filters(query);
		long total = jdbcClient.sql(PRICES + "select count(*) " + FROM + filter.where())
				.params(filter.params()).query(Long.class).single();
		Map<String, Object> params = new LinkedHashMap<>(filter.params());
		params.put("limit", query.size());
		params.put("offset", (long) query.page() * query.size());
		List<ProductCard> items = jdbcClient.sql(PRICES + """
				select p.id, p.slug, p.name, b.name as brand_name,
				       pr.price_from, pr.compare_at_price, pr.in_stock, pr.has_price_range,
				""" + THUMBNAIL + FROM + filter.where() + orderBy(query.sort(), filter)
				+ " limit :limit offset :offset").params(params)
				.query((rs, row) -> new ProductCard(rs.getLong("id"), rs.getString("slug"), rs.getString("name"),
						rs.getString("brand_name"), rs.getString("thumbnail_url"), rs.getLong("price_from"),
						rs.getObject("compare_at_price", Long.class), rs.getBoolean("in_stock"),
						rs.getBoolean("has_price_range"))).list();
		return new ProductPage(items, query.page(), query.size(), total,
				(int) ((total + query.size() - 1) / query.size()));
	}

	// ponytail: facets chỉ xét category + q; số đếm không thu hẹp theo các lựa chọn lọc khác.
	public Facets facets(String category, String q) {
		Filter filter = filters(new ProductQuery(category, List.of(), null, null, q, Map.of(), "relevance", 0, 24));
		List<BrandFacet> brands = jdbcClient.sql(PRICES + "select b.slug, b.name, count(*) as count "
				+ FROM + filter.where() + " group by b.id order by b.slug").params(filter.params())
				.query((rs, row) -> new BrandFacet(rs.getString("slug"), rs.getString("name"), rs.getLong("count")))
				.list();
		List<SpecDefinition> definitions = filterableSpecs(category);
		Map<String, List<SpecValue>> values = new LinkedHashMap<>();
		if (!definitions.isEmpty()) {
			List<SpecCount> counts = jdbcClient.sql(PRICES + """
					select f.spec ->> 'key' as key, p.specs ->> (f.spec ->> 'key') as value, count(*) as count
					""" + FROM + " cross join lateral jsonb_array_elements(c.filterable_specs) f(spec) "
					+ filter.where() + " and p.specs ->> (f.spec ->> 'key') is not null "
					+ " group by f.spec ->> 'key', p.specs ->> (f.spec ->> 'key') order by value")
					.params(filter.params()).query((rs, row) ->
							new SpecCount(rs.getString("key"), rs.getString("value"), rs.getLong("count"))).list();
			counts.forEach(count -> values.computeIfAbsent(count.key(), key -> new ArrayList<>())
					.add(new SpecValue(count.value(), count.count())));
		}
		List<SpecFacet> specs = definitions.stream()
				.map(spec -> new SpecFacet(spec.key(), spec.label(), values.getOrDefault(spec.key(), List.of())))
				.toList();
		PriceRange range = jdbcClient.sql(PRICES + """
				select coalesce(min(v.price), 0) as price_min, coalesce(max(v.price), 0) as price_max
				""" + FROM + " join product_variants v on v.product_id = p.id " + filter.where())
				.params(filter.params()).query((rs, row) ->
						new PriceRange(rs.getLong("price_min"), rs.getLong("price_max"))).single();
		return new Facets(brands, specs, range.min(), range.max());
	}

	public List<ProductSuggestion> suggest(String q) {
		if (SearchText.toPrefixTsQuery(q).isEmpty()) {
			return List.of();
		}
		Filter filter = filters(new ProductQuery(null, List.of(), null, null, q, Map.of(), "relevance", 0, 6));
		return jdbcClient.sql(PRICES + "select p.slug, p.name, pr.price_from, " + THUMBNAIL + FROM
				+ filter.where() + orderBy("relevance", filter) + " limit :limit")
				.params(filter.params()).param("limit", 6)
				.query((rs, row) -> new ProductSuggestion(rs.getString("slug"), rs.getString("name"),
						rs.getString("thumbnail_url"), rs.getLong("price_from"))).list();
	}

	private Filter filters(ProductQuery query) {
		StringBuilder where = new StringBuilder(" where not p.archived ");
		Map<String, Object> params = new LinkedHashMap<>();
		if (query.category() != null) {
			where.append(" and c.slug = :category ");
			params.put("category", query.category());
		}
		SearchText.toPrefixTsQuery(query.q()).ifPresent(tsq -> {
			where.append(" and p.search_vector @@ to_tsquery('simple', :tsq) ");
			params.put("tsq", tsq);
		});
		if (!query.brands().isEmpty()) {
			where.append(" and b.slug in (:brands) ");
			params.put("brands", query.brands());
		}
		if (query.minPrice() != null || query.maxPrice() != null) {
			where.append(" and exists (select 1 from product_variants v where v.product_id = p.id ");
			if (query.minPrice() != null) {
				where.append(" and v.price >= :minPrice ");
				params.put("minPrice", query.minPrice());
			}
			if (query.maxPrice() != null) {
				where.append(" and v.price <= :maxPrice ");
				params.put("maxPrice", query.maxPrice());
			}
			where.append(") ");
		}
		if (query.category() != null && !query.specs().isEmpty()) {
			Set<String> allowed = filterableSpecs(query.category()).stream().map(SpecDefinition::key)
					.collect(Collectors.toSet());
			int index = 0;
			for (Map.Entry<String, List<String>> spec : query.specs().entrySet()) {
				if (!allowed.contains(spec.getKey()) || spec.getValue().isEmpty()) {
					continue;
				}
				List<String> alternatives = new ArrayList<>();
				for (String value : spec.getValue()) {
					String keyParam = "specKey" + index;
					String valueParam = "specValue" + index++;
					alternatives.add("p.specs @> jsonb_build_object(cast(:" + keyParam + " as text), cast(:"
							+ valueParam + " as text))");
					params.put(keyParam, spec.getKey());
					params.put(valueParam, value);
				}
				where.append(" and (").append(String.join(" or ", alternatives)).append(") ");
			}
		}
		return new Filter(where.toString(), params);
	}

	private List<SpecDefinition> filterableSpecs(String category) {
		if (category == null || category.isBlank()) {
			return List.of();
		}
		return jdbcClient.sql("""
				select f.spec ->> 'key' as key, coalesce(f.spec ->> 'label', f.spec ->> 'key') as label
				from categories c
				cross join lateral jsonb_array_elements(c.filterable_specs) with ordinality f(spec, position)
				where c.slug = :category order by f.position
				""").param("category", category.trim()).query((rs, row) ->
						new SpecDefinition(rs.getString("key"), rs.getString("label"))).list();
	}

	private static String orderBy(String sort, Filter filter) {
		// Normalize rank by document length so incidental matches in long descriptions do not dominate suggestions.
		return switch (sort) {
			case "price_asc" -> " order by pr.price_from asc, p.id asc ";
			case "price_desc" -> " order by pr.price_from desc, p.id asc ";
			case "relevance" -> filter.params().containsKey("tsq")
					? " order by ts_rank(p.search_vector, to_tsquery('simple', :tsq), 2) desc, p.created_at desc, p.id desc "
					: " order by p.created_at desc, p.id desc ";
			default -> " order by p.created_at desc, p.id desc ";
		};
	}

	private record Filter(String where, Map<String, Object> params) {
	}

	private record SpecDefinition(String key, String label) {
	}

	private record SpecCount(String key, String value, long count) {
	}

	private record PriceRange(long min, long max) {
	}

}
