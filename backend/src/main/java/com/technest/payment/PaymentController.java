package com.technest.payment;

import java.util.Map;

import com.technest.common.ApiException;
import com.technest.payment.PaymentDtos.IpnResponse;
import com.technest.payment.PaymentDtos.PaymentResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments/vnpay")
public class PaymentController {

	private static final Logger log = LoggerFactory.getLogger(PaymentController.class);
	private final VnpayService vnpay;

	public PaymentController(VnpayService vnpay) {
		this.vnpay = vnpay;
	}

	@GetMapping("/ipn")
	public IpnResponse ipn(@RequestParam Map<String, String> params) {
		try {
			var outcome = vnpay.confirm(params);
			return new IpnResponse(outcome.rspCode(), outcome.message());
		}
		catch (Exception ex) {
			log.error("Cannot confirm VNPay IPN", ex);
			return new IpnResponse("99", "Unknown error");
		}
	}

	@GetMapping("/return")
	public PaymentResult paymentReturn(@RequestParam Map<String, String> params) {
		var outcome = vnpay.confirm(params);
		if ("97".equals(outcome.rspCode())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Chữ ký thanh toán không hợp lệ");
		}
		if ("01".equals(outcome.rspCode())) {
			throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng");
		}
		return new PaymentResult(outcome.orderCode(), outcome.paid(), outcome.customerMessage());
	}

}
