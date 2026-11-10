package com.technest.catalog;

import com.technest.TestcontainersConfiguration;
import com.technest.catalog.CatalogDtos.Facets;
import com.technest.catalog.CatalogDtos.ProductCard;
import com.technest.catalog.CatalogDtos.ProductPage;
import com.technest.catalog.CatalogDtos.ProductSuggestion;
import com.technest.catalog.CatalogDtos.SpecValue;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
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
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ProductSearchTest {

	@Autowired
	RestTestClient restTestClient;

	@Autowired
	JdbcClient jdbcClient;

	@BeforeAll
	void insertFixtures() {
		jdbcClient.sql("""
				insert into categories (slug, name, position, filterable_specs)
				values ('test-cat', 'Test category', 999, '[{"key":"ram","label":"RAM"}]'::jsonb)
				on conflict (slug) do nothing
				""").update();
		jdbcClient.sql("""
				insert into brands (slug, name) values ('brand-a', 'Brand A'), ('brand-b', 'Brand B')
				on conflict (slug) do nothing
				""").update();
		insertProduct("test-alpha", "Điện thoại Alpha", "brand-a", "8GB", "2026-01-01T00:00:00Z");
		insertProduct("test-beta", "Máy Beta", "brand-b", "16GB", "2026-01-02T00:00:00Z");
		insertProduct("test-gamma", "Máy Gamma", "brand-a", "16GB", "2026-01-03T00:00:00Z");
		jdbcClient.sql("""
				insert into product_variants (product_id, sku, name, attributes, price, compare_at_price, stock)
				select p.id, v.sku, v.name, '{}'::jsonb, v.price, v.compare_at_price, v.stock
				from (values
				    ('test-alpha', 'test-alpha-low', 'Alpha low', 10000000, 11000000, 0),
				    ('test-alpha', 'test-alpha-high', 'Alpha high', 12000000, 14000000, 5),
				    ('test-beta', 'test-beta-only', 'Beta', 20000000, null, 0),
				    ('test-gamma', 'test-gamma-only', 'Gamma', 15000000, null, 3)
				) v(slug, sku, name, price, compare_at_price, stock)
				join products p on p.slug = v.slug
				on conflict (sku) do nothing
				""").update();
		jdbcClient.sql("""
				insert into product_images (product_id, url, position)
				select id, '/test-first.jpg', 0 from products where category_id =
				    (select id from categories where slug = 'test-cat')
				on conflict (product_id, position) do nothing
				""").update();
		jdbcClient.sql("""
				insert into product_images (product_id, url, position)
				select id, '/test-second.jpg', 10 from products where slug = 'test-alpha'
				on conflict (product_id, position) do nothing
				""").update();
	}

	private void insertProduct(String slug, String name, String brand, String ram, String createdAt) {
		jdbcClient.sql("""
				insert into products (slug, name, brand_id, category_id, description, specs, created_at)
				values (:slug, :name, (select id from brands where slug = :brand),
				    (select id from categories where slug = 'test-cat'), 'Search fixture',
				    jsonb_build_object('ram', cast(:ram as text)), cast(:createdAt as timestamptz))
				on conflict (slug) do nothing
				""").param("slug", slug).param("name", name).param("brand", brand)
				.param("ram", ram).param("createdAt", createdAt).update();
	}

	@AfterAll
	void removeFixtures() {
		jdbcClient.sql("""
				delete from products where category_id = (select id from categories where slug = 'test-cat')
				""").update();
		jdbcClient.sql("delete from categories where slug = 'test-cat'").update();
		jdbcClient.sql("delete from brands where slug in ('brand-a', 'brand-b')").update();
	}

	@Test
	void accentInsensitive() {
		for (String q : new String[] { "dien thoai", "ĐIỆN THOẠI", "alph", "DIEN" }) {
			assertThat(products("q", q).items()).extracting(ProductCard::slug).containsExactly("test-alpha");
		}
	}

	@Test
	void specialCharactersAreSafe() {
		for (String q : new String[] { "C++", "'", ":*", "&|!", "  " }) {
			products("q", q);
		}
	}

	@Test
	void filtersCombine() {
		assertThat(products("brand", "brand-a", "spec.ram", "16GB").items())
				.extracting(ProductCard::slug).containsExactly("test-gamma");
		assertThat(products("spec.ram", "8GB,16GB").items()).hasSize(3);
		assertThat(products("minPrice", "11000000", "maxPrice", "16000000").items())
				.extracting(ProductCard::slug).containsExactlyInAnyOrder("test-alpha", "test-gamma");
		assertThat(products("brand", " brand-a , brand-b ", "spec.ram", " 8GB, 16GB ").items()).hasSize(3);
		assertThat(products("brand", "brand-a", "brand", "brand-b", "spec.ram", "8GB", "spec.ram", "16GB")
				.items()).hasSize(3);
		assertThat(products("brand", "brand-a' OR 1=1 --").items()).isEmpty();
		assertThat(products("spec.ram", "16GB' OR 1=1 --").items()).isEmpty();
		restTestClient.get().uri(builder -> builder.path("/api/catalog/products")
				.queryParam("brand", "brand-a,brand-b").queryParam("spec.ram", "missing").build()).exchange()
				.expectStatus().isOk().expectBody().jsonPath("$.totalItems").isEqualTo(3);
	}

	@Test
	void sortByPrice() {
		ProductPage ascending = products("sort", "price_asc");
		assertThat(ascending.items()).extracting(ProductCard::slug)
				.containsExactly("test-alpha", "test-gamma", "test-beta");
		assertThat(ascending.items().getFirst().priceFrom()).isEqualTo(10000000L);
		assertThat(ascending.items().getFirst().compareAtPrice()).isEqualTo(11000000L);
		assertThat(ascending.items().getFirst().thumbnailUrl()).isEqualTo("/test-first.jpg");
		assertThat(products("sort", "price_desc").items()).extracting(ProductCard::slug)
				.containsExactly("test-beta", "test-gamma", "test-alpha");
		assertThat(products("sort", "relevance").items()).extracting(ProductCard::slug)
				.containsExactly("test-gamma", "test-beta", "test-alpha");
	}

	@Test
	void inStockFlag() {
		assertThat(products().items()).allSatisfy(product ->
				assertThat(product.inStock()).isEqualTo(!product.slug().equals("test-beta")));
	}

	@Test
	void priceRangeFlag() {
		// Only Alpha has two variants at different prices (10M and 12M).
		assertThat(products().items()).allSatisfy(product ->
				assertThat(product.hasPriceRange()).isEqualTo(product.slug().equals("test-alpha")));
	}

	@Test
	void paginationAndSizeCap() {
		ProductPage first = products("size", "2", "sort", "price_asc");
		assertThat(first.items()).extracting(ProductCard::slug).containsExactly("test-alpha", "test-gamma");
		assertThat(first.page()).isZero();
		assertThat(first.size()).isEqualTo(2);
		assertThat(first.totalItems()).isEqualTo(3);
		assertThat(first.totalPages()).isEqualTo(2);
		ProductPage second = products("size", "2", "page", "1", "sort", "price_asc");
		assertThat(second.items()).extracting(ProductCard::slug).containsExactly("test-beta");
		assertThat(second.page()).isEqualTo(1);
		assertThat(second.totalItems()).isEqualTo(3);
		ProductPage beyond = products("size", "2", "page", "10");
		assertThat(beyond.items()).isEmpty();
		assertThat(beyond.totalItems()).isEqualTo(3);
		assertThat(products("size", "1000").size()).isEqualTo(48);
		assertThat(products().size()).isEqualTo(24);
		assertThat(products("spec.ram", "16GB", "size", "1").totalItems()).isEqualTo(2);
	}

	@Test
	void badRequests() {
		for (String[] params : new String[][] { { "sort", "hack" }, { "page", "-1" }, { "size", "0" } }) {
			restTestClient.get().uri(builder -> builder.path("/api/catalog/products")
					.queryParam(params[0], params[1]).build()).exchange().expectStatus().isBadRequest();
		}
		for (String[] params : new String[][] { { "minPrice", "-1" }, { "maxPrice", "-1" },
				{ "minPrice", "abc" }, { "maxPrice", "1.5" }, { "minPrice", "9223372036854775808" },
				{ "minPrice", "5", "maxPrice", "1" } }) {
			restTestClient.get().uri(builder -> {
				builder.path("/api/catalog/products");
				for (int i = 0; i < params.length; i += 2) {
					builder.queryParam(params[i], params[i + 1]);
				}
				return builder.build();
			}).exchange().expectStatus().isBadRequest()
					.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
					.expectBody().jsonPath("$.detail").isEqualTo("Khoảng giá không hợp lệ");
		}
		assertThat(products("spec.unknown", "x").totalItems()).isEqualTo(3);
		assertThat(products("spec.ram') OR true --", "x").totalItems()).isEqualTo(3);
	}

	@Test
	void facets() {
		Facets facets = restTestClient.get().uri("/api/catalog/products/facets?category=test-cat")
				.exchange().expectStatus().isOk().expectBody(Facets.class).returnResult().getResponseBody();
		assertThat(facets).isNotNull();
		assertThat(facets.brands()).containsExactly(new CatalogDtos.BrandFacet("brand-a", "Brand A", 2),
				new CatalogDtos.BrandFacet("brand-b", "Brand B", 1));
		assertThat(facets.specs()).containsExactly(new CatalogDtos.SpecFacet("ram", "RAM",
				java.util.List.of(new SpecValue("16GB", 2), new SpecValue("8GB", 1))));
		assertThat(facets.priceMin()).isEqualTo(10000000L);
		assertThat(facets.priceMax()).isEqualTo(20000000L);
		restTestClient.get().uri(builder -> builder.path("/api/catalog/products/facets")
				.queryParam("category", "test-cat").queryParam("q", "alph")
				.queryParam("brand", "brand-b").queryParam("spec.ram", "16GB")
				.queryParam("minPrice", "20000000").build()).exchange().expectStatus().isOk().expectBody()
				.jsonPath("$.brands.length()").isEqualTo(1)
				.jsonPath("$.brands[0].slug").isEqualTo("brand-a")
				.jsonPath("$.brands[0].count").isEqualTo(1)
				.jsonPath("$.priceMin").isEqualTo(10000000)
				.jsonPath("$.priceMax").isEqualTo(12000000);
	}

	@Test
	void suggest() {
		ProductSuggestion[] suggestions = restTestClient.get().uri("/api/catalog/products/suggest?q=gam")
				.exchange().expectStatus().isOk().expectBody(ProductSuggestion[].class)
				.returnResult().getResponseBody();
		assertThat(suggestions).isNotEmpty().hasSizeLessThanOrEqualTo(6);
		assertThat(suggestions[0].slug()).isEqualTo("test-gamma");
		assertThat(suggestions[0].priceFrom()).isEqualTo(15000000L);
		assertThat(suggestions[0].thumbnailUrl()).isEqualTo("/test-first.jpg");
		restTestClient.get().uri("/api/catalog/products/suggest?q=may").exchange().expectStatus().isOk()
				.expectBody(ProductSuggestion[].class).value(items -> assertThat(items).hasSizeLessThanOrEqualTo(6));
		restTestClient.get().uri("/api/catalog/products/suggest?q=:*&q=!").exchange().expectStatus().isOk()
				.expectBody(ProductSuggestion[].class).value(items -> assertThat(items).isEmpty());
	}

	@Test
	void categoryKeywordsOutrankDescriptionMentions() {
		// Seed watches mention "điện thoại" in their descriptions; phones only via category keywords.
		ProductPage page = restTestClient.get()
				.uri("/api/catalog/products?q=dien thoai&sort=relevance&size=5")
				.exchange().expectStatus().isOk().expectBody(ProductPage.class).returnResult().getResponseBody();
		assertThat(page).isNotNull();
		assertThat(page.items()).hasSize(5).allSatisfy(item -> assertThat(jdbcClient.sql("""
				select c.slug from products p join categories c on c.id = p.category_id where p.slug = :slug
				""").param("slug", item.slug()).query(String.class).single()).isNotEqualTo("dong-ho"));
	}

	private ProductPage products(String... params) {
		ProductPage page = restTestClient.get().uri(builder -> {
			builder.path("/api/catalog/products").queryParam("category", "test-cat");
			for (int i = 0; i < params.length; i += 2) {
				builder.queryParam(params[i], params[i + 1]);
			}
			return builder.build();
		}).exchange().expectStatus().isOk().expectBody(ProductPage.class).returnResult().getResponseBody();
		assertThat(page).isNotNull();
		return page;
	}

}
