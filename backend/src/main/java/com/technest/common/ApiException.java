package com.technest.common;

import java.util.Map;

import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final Map<String, String> errors;

	public ApiException(HttpStatus status, String detail) {
		this(status, detail, Map.of());
	}

	public ApiException(HttpStatus status, String detail, Map<String, String> errors) {
		super(detail);
		this.status = status;
		this.errors = Map.copyOf(errors);
	}

	public HttpStatus getStatus() {
		return status;
	}

	public Map<String, String> getErrors() {
		return errors;
	}

}
