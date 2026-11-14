package com.technest.payment;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties
@ConfigurationProperties("app.vnpay")
public class VnpayProperties {

	private String tmnCode;
	private String hashSecret;
	private String payUrl;
	private String returnUrl;

	public String getTmnCode() {
		return tmnCode;
	}

	public void setTmnCode(String tmnCode) {
		this.tmnCode = tmnCode;
	}

	public String getHashSecret() {
		return hashSecret;
	}

	public void setHashSecret(String hashSecret) {
		this.hashSecret = hashSecret;
	}

	public String getPayUrl() {
		return payUrl;
	}

	public void setPayUrl(String payUrl) {
		this.payUrl = payUrl;
	}

	public String getReturnUrl() {
		return returnUrl;
	}

	public void setReturnUrl(String returnUrl) {
		this.returnUrl = returnUrl;
	}

}
