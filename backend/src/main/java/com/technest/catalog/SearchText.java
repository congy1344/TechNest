package com.technest.catalog;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

public final class SearchText {

	private static final Pattern WORD = Pattern.compile("[a-z0-9]+");

	private SearchText() {
	}

	public static Optional<String> toPrefixTsQuery(String raw) {
		if (raw == null) {
			return Optional.empty();
		}
		String normalized = Normalizer.normalize(raw.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
				.replaceAll("\\p{M}+", "").replace('đ', 'd');
		List<String> words = WORD.matcher(normalized).results().map(match -> match.group()).toList();
		return words.isEmpty() ? Optional.empty() : Optional.of(String.join(" & ", words) + ":*");
	}

}
