package com.technest.catalog;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.technest.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@AutoConfigureRestTestClient
class ProductDetailTest {

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@Test
	void categoriesListed() {
		List<CategoryPayload> expected = jdbcClient.sql("""
				select c.slug, c.name, count(p.id) as product_count
				from categories c left join products p on p.category_id = c.id
				group by c.id order by c.position, c.id
				""").query((rs, row) -> new CategoryPayload(rs.getString("slug"), rs.getString("name"),
					rs.getLong("product_count"))).list();

		CategoryPayload[] categories = restTestClient.get().uri("/api/catalog/categories").exchange()
				.expectStatus().isOk().expectBody(CategoryPayload[].class).returnResult().getResponseBody();

		assertThat(categories).hasSize(5).containsExactlyElementsOf(expected);
		assertThat(categories).allSatisfy(category -> assertThat(category.productCount()).isPositive());
	}

	@Test
	void detailHasVariantsSortedByPrice() {
		String slug = "detail-test-" + UUID.randomUUID();
		Long productId = jdbcClient.sql("""
				insert into products (slug, name, brand_id, category_id, description, specs)
				values (:slug, 'Detail test', (select id from brands order by id limit 1),
				        (select id from categories where slug = 'laptop'), 'Test description',
				        '{"zz_unknown":"Fallback value","screen":"14 inch","storage":"512GB","ram":"16GB","cpu":"Test CPU"}'::jsonb)
				returning id
				""").param("slug", slug).query(Long.class).single();
		try {
			jdbcClient.sql("""
					insert into product_images (product_id, url, position)
					values (:id, 'https://images.unsplash.com/detail-second', 20),
					       (:id, 'https://images.unsplash.com/detail-first', 0)
					""").param("id", productId).update();
			jdbcClient.sql("""
					insert into product_variants (product_id, sku, name, attributes, price, compare_at_price, stock)
					values (:id, :expensiveSku, 'Expensive', '{"color":"Black"}'::jsonb, 30000000, null, 3),
					       (:id, :cheapSku, 'Cheap', '{"color":"Silver"}'::jsonb, 20000000, 25000000, 0)
					""").param("id", productId).param("expensiveSku", slug + "-high")
					.param("cheapSku", slug + "-low").update();
			List<SpecPayload> expectedSpecs = jdbcClient.sql("""
					select s.key, coalesce(f.spec ->> 'label', s.key) as label, s.value
					from products p join categories c on c.id = p.category_id
					cross join lateral jsonb_each_text(p.specs) s
					left join lateral jsonb_array_elements(c.filterable_specs) with ordinality f(spec, position)
					    on f.spec ->> 'key' = s.key
					where p.id = :id order by f.position nulls last, s.key
					""").param("id", productId).query((rs, row) ->
						new SpecPayload(rs.getString("key"), rs.getString("label"), rs.getString("value"))).list();

			DetailPayload detail = restTestClient.get().uri("/api/catalog/products/{slug}", slug).exchange()
					.expectStatus().isOk().expectBody(DetailPayload.class).returnResult().getResponseBody();

			assertThat(detail).isNotNull();
			assertThat(detail.id()).isEqualTo(productId);
			assertThat(detail.slug()).isEqualTo(slug);
			assertThat(detail.name()).isEqualTo("Detail test");
			assertThat(detail.description()).isEqualTo("Test description");
			assertThat(detail.brand()).isEqualTo(jdbcClient.sql("""
					select b.slug, b.name from brands b join products p on p.brand_id = b.id where p.id = :id
					""").param("id", productId).query((rs, row) ->
						new NamedPayload(rs.getString("slug"), rs.getString("name"))).single());
			assertThat(detail.category()).isEqualTo(new NamedPayload("laptop", "Laptop"));
			assertThat(detail.images()).containsExactly("https://images.unsplash.com/detail-first",
					"https://images.unsplash.com/detail-second");
			assertThat(detail.specs()).containsExactlyElementsOf(expectedSpecs);
			assertThat(detail.specs().getLast()).isEqualTo(new SpecPayload("zz_unknown", "zz_unknown", "Fallback value"));
			assertThat(detail.variants()).extracting(VariantPayload::price).containsExactly(20000000L, 30000000L);
			assertThat(detail.variants()).allSatisfy(variant -> assertThat(variant.id()).isPositive());
			assertThat(detail.variants().getFirst().sku()).isEqualTo(slug + "-low");
			assertThat(detail.variants().getFirst().name()).isEqualTo("Cheap");
			assertThat(detail.variants().getFirst().attributes()).containsExactlyEntriesOf(Map.of("color", "Silver"));
			assertThat(detail.variants().getFirst().compareAtPrice()).isEqualTo(25000000L);
			assertThat(detail.variants().getFirst().stock()).isZero();
			assertThat(detail.variants().getLast().compareAtPrice()).isNull();
		}
		finally {
			jdbcClient.sql("delete from products where id = :id").param("id", productId).update();
		}
	}

	@Test
	void unknownSlugIs404() {
		restTestClient.get().uri("/api/catalog/products/missing-" + UUID.randomUUID()).exchange()
				.expectStatus().isNotFound()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody().jsonPath("$.detail").isEqualTo("Không tìm thấy sản phẩm");
	}

	private record CategoryPayload(String slug, String name, long productCount) {
	}

	private record NamedPayload(String slug, String name) {
	}

	private record SpecPayload(String key, String label, String value) {
	}

	private record VariantPayload(long id, String sku, String name, Map<String, String> attributes,
			long price, Long compareAtPrice, int stock) {
	}

	private record DetailPayload(long id, String slug, String name, NamedPayload brand, NamedPayload category,
			String description, List<SpecPayload> specs, List<String> images, List<VariantPayload> variants) {
	}

}
