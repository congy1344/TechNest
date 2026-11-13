package com.technest.payment;

import java.math.BigInteger;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import com.technest.common.ApiException;
import com.technest.order.Order;
import com.technest.order.OrderRepository;
import com.technest.order.OrderStatus;
import com.technest.order.PaymentMethod;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class VnpayService {

	private static final Logger log = LoggerFactory.getLogger(VnpayService.class);
	private static final DateTimeFormatter VNPAY_DATE = DateTimeFormatter.ofPattern("yyyyMMddHHmmss")
			.withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

	private final OrderRepository orders;
	private final VnpayProperties properties;
	private final VnpaySigner signer;
	private final Clock clock;
	private final AtomicLong lastTxnSecond = new AtomicLong();

	public VnpayService(OrderRepository orders, VnpayProperties properties, Clock clock) {
		this.orders = orders;
		this.properties = properties;
		this.signer = new VnpaySigner(properties.getHashSecret());
		this.clock = clock;
	}

	public String paymentUrl(long userId, String code, String clientIp) {
		Order order = orders.findByCodeAndUserId(code, userId)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng"));
		if (order.getPaymentMethod() != PaymentMethod.VNPAY || order.getStatus() != OrderStatus.PENDING_PAYMENT) {
			throw new ApiException(HttpStatus.CONFLICT, "Đơn hàng không còn chờ thanh toán");
		}
		if (isBlank(properties.getTmnCode()) || isBlank(properties.getHashSecret())) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Thanh toán VNPay chưa được cấu hình");
		}
		Instant now = clock.instant();
		if (!now.isBefore(order.getPaymentExpiresAt())) {
			throw new ApiException(HttpStatus.CONFLICT, "Đã hết thời gian thanh toán");
		}
		// Keep retries distinct even when two links are requested within the same second.
		long txnSecond = lastTxnSecond.updateAndGet(previous -> Math.max(now.getEpochSecond(), previous + 1));
		Map<String, String> params = new HashMap<>();
		params.put("vnp_Version", "2.1.0");
		params.put("vnp_Command", "pay");
		params.put("vnp_TmnCode", properties.getTmnCode());
		params.put("vnp_Amount", amount(order).toString());
		params.put("vnp_CurrCode", "VND");
		params.put("vnp_TxnRef", code + "-" + txnSecond);
		params.put("vnp_OrderInfo", "Thanh toan don hang " + code);
		params.put("vnp_OrderType", "other");
		params.put("vnp_Locale", "vn");
		params.put("vnp_ReturnUrl", properties.getReturnUrl());
		params.put("vnp_IpAddr", clientIp);
		params.put("vnp_CreateDate", VNPAY_DATE.format(now));
		params.put("vnp_ExpireDate", VNPAY_DATE.format(order.getPaymentExpiresAt()));
		return properties.getPayUrl() + "?" + signer.query(params) + "&vnp_SecureHash=" + signer.sign(params);
	}

	@Transactional
	public ConfirmOutcome confirm(Map<String, String> params) {
		if (!signer.verify(params)) {
			return outcome("97", "Invalid signature", null, params);
		}
		String code = params.getOrDefault("vnp_TxnRef", "").split("-", 2)[0];
		Order order = orders.findWithLockByCode(code).orElse(null);
		if (order == null) {
			return outcome("01", "Order not found", null, params);
		}
		try {
			if (!new BigInteger(params.getOrDefault("vnp_Amount", "")).equals(amount(order))) {
				return outcome("04", "Invalid amount", order, params);
			}
		}
		catch (NumberFormatException ex) {
			return outcome("04", "Invalid amount", order, params);
		}
		boolean success = "00".equals(params.get("vnp_ResponseCode"))
				&& "00".equals(params.get("vnp_TransactionStatus"));
		if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
			if (order.getStatus() == OrderStatus.CANCELLED && success) {
				log.warn("VNPay payment received for cancelled order {}: transaction {}",
						order.getCode(), params.get("vnp_TransactionNo"));
			}
			return outcome("02", "Order already confirmed", order, params);
		}
		if (success) {
			order.markPaid(params.get("vnp_TransactionNo"), clock.instant());
			orders.saveAndFlush(order);
		}
		return outcome("00", "Confirm Success", order, params);
	}

	private static boolean isBlank(String value) {
		return value == null || value.isBlank();
	}

	private BigInteger amount(Order order) {
		return BigInteger.valueOf(order.getTotal()).multiply(BigInteger.valueOf(100));
	}

	private ConfirmOutcome outcome(String rspCode, String message, Order order, Map<String, String> params) {
		boolean paid = order != null && order.getPaidAt() != null;
		String customerMessage = paid ? "Thanh toán thành công"
				: "24".equals(params.get("vnp_ResponseCode")) ? "Bạn đã hủy thanh toán" : "Thanh toán không thành công";
		return new ConfirmOutcome(rspCode, message, order == null ? null : order.getCode(), paid, customerMessage);
	}

	public record ConfirmOutcome(String rspCode, String message, String orderCode, boolean paid, String customerMessage) {
	}

}
