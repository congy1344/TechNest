package com.technest.payment;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.stream.Collectors;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class VnpaySigner {

	private final String hashSecret;

	public VnpaySigner(String hashSecret) {
		this.hashSecret = hashSecret;
	}

	public String query(Map<String, String> params) {
		return params.entrySet().stream()
				.filter(entry -> entry.getKey().startsWith("vnp_"))
				.filter(entry -> !entry.getKey().equals("vnp_SecureHash") && !entry.getKey().equals("vnp_SecureHashType"))
				.filter(entry -> entry.getValue() != null && !entry.getValue().isBlank())
				.sorted(Map.Entry.comparingByKey())
				.map(entry -> entry.getKey() + "=" + URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII))
				.collect(Collectors.joining("&"));
	}

	public String sign(Map<String, String> params) {
		try {
			Mac mac = Mac.getInstance("HmacSHA512");
			mac.init(new SecretKeySpec(hashSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
			return HexFormat.of().formatHex(mac.doFinal(query(params).getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Cannot sign VNPay parameters", ex);
		}
	}

	public boolean verify(Map<String, String> params) {
		String hash = params.get("vnp_SecureHash");
		if (hash == null || !hash.matches("[0-9a-fA-F]{128}")) {
			return false;
		}
		return MessageDigest.isEqual(HexFormat.of().parseHex(sign(params)), HexFormat.of().parseHex(hash));
	}

}
