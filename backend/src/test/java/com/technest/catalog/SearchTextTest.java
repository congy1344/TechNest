package com.technest.catalog;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SearchTextTest {

	@Test
	void normalizesVietnameseAndCase() {
		assertThat(SearchText.toPrefixTsQuery("Điện Thoại")).contains("dien & thoai:*");
		assertThat(SearchText.toPrefixTsQuery("ĐIỆN THOẠI")).contains("dien & thoai:*");
	}

	@Test
	void removesSpecialCharacters() {
		assertThat(SearchText.toPrefixTsQuery("C++")).contains("c:*");
	}

	@Test
	void emptySearchHasNoQuery() {
		assertThat(SearchText.toPrefixTsQuery("  ")).isEmpty();
		assertThat(SearchText.toPrefixTsQuery(":*&|!' ")).isEmpty();
		assertThat(SearchText.toPrefixTsQuery(null)).isEmpty();
	}

	@Test
	void onlyLastWordIsAPrefix() {
		assertThat(SearchText.toPrefixTsQuery("iPhone 16 Pro")).contains("iphone & 16 & pro:*");
		assertThat(SearchText.toPrefixTsQuery("Điện thoại ga")).contains("dien & thoai & ga:*");
	}

}
