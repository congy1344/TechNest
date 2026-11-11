package com.technest.order;

import java.security.SecureRandom;

public final class OrderCodes {

	private static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
	private static final SecureRandom RANDOM = new SecureRandom();

	private OrderCodes() {
	}

	public static String next() {
		StringBuilder code = new StringBuilder("TN");
		for (int i = 0; i < 8; i++) {
			code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
		}
		return code.toString();
	}

}
