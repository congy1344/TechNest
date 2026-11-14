package com.technest.payment;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class VnpaySignerTest {

	private final VnpaySigner signer = new VnpaySigner("test-hash-secret");

	@Test
	void signsSortedEncodedQuery() throws Exception {
		Map<String, String> params = Map.of("vnp_TxnRef", "TN1-1", "vnp_Amount", "3000000",
				"vnp_OrderInfo", "Thanh toan don hang TN1");
		String expected = "vnp_Amount=3000000&vnp_OrderInfo=Thanh+toan+don+hang+TN1&vnp_TxnRef=TN1-1";
		Mac mac = Mac.getInstance("HmacSHA512");
		mac.init(new SecretKeySpec("test-hash-secret".getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
		assertThat(signer.query(params)).isEqualTo(expected);
		assertThat(signer.sign(params)).isEqualTo(HexFormat.of().formatHex(mac.doFinal(expected.getBytes(StandardCharsets.UTF_8))));
	}

	@Test
	void skipsHashFieldsAndBlankValues() {
		Map<String, String> params = new HashMap<>();
		params.put("vnp_Amount", "3000000");
		params.put("vnp_SecureHash", "ignored");
		params.put("vnp_SecureHashType", "SHA512");
		params.put("vnp_Empty", "");
		params.put("vnp_Blank", "  ");
		params.put("vnp_Null", null);
		params.put("unrelated", "ignored");
		assertThat(signer.query(params)).isEqualTo("vnp_Amount=3000000");
	}

	@Test
	void verifyAcceptsOwnSignatureInAnyCase() {
		Map<String, String> params = new HashMap<>(Map.of("vnp_Amount", "3000000"));
		params.put("vnp_SecureHash", signer.sign(params));
		assertThat(signer.verify(params)).isTrue();
		params.compute("vnp_SecureHash", (key, value) -> value.toUpperCase(Locale.ROOT));
		assertThat(signer.verify(params)).isTrue();
	}

	@Test
	void verifyRejectsTampering() {
		Map<String, String> params = new HashMap<>(Map.of("vnp_Amount", "3000000"));
		assertThat(signer.verify(params)).isFalse();
		params.put("vnp_SecureHash", new VnpaySigner("other-secret").sign(params));
		assertThat(signer.verify(params)).isFalse();
		params.put("vnp_SecureHash", signer.sign(params));
		params.put("vnp_Amount", "1");
		assertThat(signer.verify(params)).isFalse();
		params.put("vnp_SecureHash", "not-hex");
		assertThat(signer.verify(params)).isFalse();
	}

}
