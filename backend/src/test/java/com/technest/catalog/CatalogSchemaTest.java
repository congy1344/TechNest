package com.technest.catalog;

import com.technest.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class CatalogSchemaTest {

	@Autowired
	JdbcClient jdbcClient;

	@Test
	void seedIsComplete() {
		assertThat(jdbcClient.sql("select count(*) from products").query(Long.class).single())
				.isGreaterThanOrEqualTo(40L);
		assertThat(jdbcClient.sql("""
				select count(*) from products p
				where not exists (select 1 from product_variants v where v.product_id = p.id)
				   or not exists (select 1 from product_images i where i.product_id = p.id)
				""").query(Long.class).single()).isZero();
		assertThat(jdbcClient.sql("""
				select count(p.id) from categories c
				left join products p on p.category_id = c.id
				group by c.id
				""").query(Long.class).list())
				.isNotEmpty().allSatisfy(count -> assertThat(count).isGreaterThanOrEqualTo(8L));
	}

	@Test
	void negativeStockRejected() {
		Long variantId = jdbcClient.sql("select id from product_variants order by id limit 1")
				.query(Long.class).single();
		assertThatThrownBy(() -> jdbcClient.sql("update product_variants set stock = -1 where id = :id")
				.param("id", variantId).update())
				.isInstanceOf(DataIntegrityViolationException.class);
	}

	@Test
	void searchVectorIgnoresAccents() {
		assertThat(jdbcClient.sql("""
				select count(*) from products
				where search_vector @@ to_tsquery('simple', 'dien & thoai')
				""").query(Long.class).single()).isGreaterThan(0L);
	}

}
