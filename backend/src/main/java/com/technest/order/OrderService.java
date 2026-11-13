package com.technest.order;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;

import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartItem;
import com.technest.cart.CartService;
import com.technest.common.ApiException;
import com.technest.order.OrderDtos.CheckoutSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.OrderPage;
import com.technest.order.OrderDtos.OrderSummary;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.user.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.technest.order.OrderDtos.PAYMENT_TTL;
import static com.technest.order.OrderDtos.SHIPPING_FEE;

@Service
@Transactional(readOnly = true)
public class OrderService {

	private static final String STOCK_MESSAGE = "Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ";

	private final CartService carts;
	private final OrderRepository orders;
	private final UserRepository users;
	private final JdbcClient jdbcClient;
	private final Clock clock;

	public OrderService(CartService carts, OrderRepository orders, UserRepository users, JdbcClient jdbcClient,
			Clock clock) {
		this.carts = carts;
		this.orders = orders;
		this.users = users;
		this.jdbcClient = jdbcClient;
		this.clock = clock;
	}

	public CheckoutSummary checkoutSummary(long userId) {
		Cart cart = carts.get(userId);
		ShippingAddress defaultAddress = orders.findFirstByUserIdOrderByCreatedAtDescIdDesc(userId)
				.map(OrderDtos::address).orElse(null);
		return new CheckoutSummary(cart, SHIPPING_FEE, cart.subtotal() + SHIPPING_FEE, defaultAddress);
	}

	public OrderPage list(long userId, int page) {
		var result = orders.findByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(page, 10));
		var items = result.getContent().stream()
				.map(order -> new OrderSummary(order.getCode(), order.getStatus(), order.getTotal(),
						order.getItems().stream().mapToInt(OrderItem::getQuantity).sum(),
						order.getItems().getFirst().getThumbnailUrl(), order.getCreatedAt()))
				.toList();
		return new OrderPage(items, result.getNumber(), result.getTotalPages());
	}

	public OrderDetail get(long userId, String code) {
		return OrderDtos.detail(findOwnOrder(userId, code));
	}

	@Transactional
	public OrderDetail cancel(long userId, String code) {
		Order order = findOwnOrder(userId, code);
		if (!order.getStatus().customerCancellable()) {
			throw new ApiException(HttpStatus.CONFLICT, "Không thể chuyển đơn hàng sang trạng thái này");
		}
		return transition(order, OrderStatus.CANCELLED);
	}

	@Transactional
	public int cancelExpired(Instant cutoff) {
		var ids = jdbcClient.sql("""
				select id from orders
				where status = 'PENDING_PAYMENT' and payment_expires_at < :cutoff
				order by payment_expires_at limit 100 for update skip locked
				""").param("cutoff", Timestamp.from(cutoff)).query(Long.class).list();
		for (Long id : ids) {
			Order order = orders.findById(id).orElseThrow();
			transition(order, OrderStatus.CANCELLED);
		}
		return ids.size();
	}

	@Transactional
	public OrderDetail adminTransition(String code, OrderStatus target) {
		if (target != OrderStatus.SHIPPING && target != OrderStatus.DELIVERED && target != OrderStatus.CANCELLED) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ");
		}
		Order order = orders.findByCode(code)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng"));
		return transition(order, target);
	}

	private Order findOwnOrder(long userId, String code) {
		return orders.findByCodeAndUserId(code, userId)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng"));
	}

	private OrderDetail transition(Order order, OrderStatus target) {
		order.transitionTo(target, clock.instant());
		orders.saveAndFlush(order);
		if (target == OrderStatus.CANCELLED) {
			for (OrderItem item : order.getItems().stream().sorted(Comparator.comparingLong(OrderItem::getVariantId)).toList()) {
				jdbcClient.sql("update product_variants set stock = stock + :qty where id = :id")
						.param("qty", item.getQuantity()).param("id", item.getVariantId()).update();
			}
		}
		return OrderDtos.detail(order);
	}

	@Transactional
	public PlaceResult place(long userId, PlaceOrderRequest request) {
		carts.lockUser(userId);
		var existing = orders.findByUserIdAndClientRequestId(userId, request.clientRequestId());
		if (existing.isPresent()) {
			return new PlaceResult(OrderDtos.detail(existing.get()), false);
		}
		Cart cart = carts.get(userId);
		if (cart.items().isEmpty()) {
			throw new ApiException(HttpStatus.CONFLICT, "Giỏ hàng đang trống");
		}
		if (cart.hasIssues()) {
			throw new ApiException(HttpStatus.CONFLICT, STOCK_MESSAGE);
		}
		if (request.expectedTotal() != cart.subtotal() + SHIPPING_FEE) {
			throw new ApiException(HttpStatus.CONFLICT, "Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng");
		}
		for (CartItem item : cart.items().stream().sorted(Comparator.comparingLong(CartItem::variantId)).toList()) {
			int updated = jdbcClient.sql("""
					update product_variants set stock = stock - :qty where id = :id and stock >= :qty
					""").param("qty", item.quantity()).param("id", item.variantId()).update();
			if (updated != 1) {
				throw new ApiException(HttpStatus.CONFLICT, STOCK_MESSAGE);
			}
		}
		ShippingAddress address = request.shippingAddress();
		Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
		boolean vnpay = request.paymentMethod() == PaymentMethod.VNPAY;
		Order order = new Order(OrderCodes.next(), users.getReferenceById(userId),
				vnpay ? OrderStatus.PENDING_PAYMENT : OrderStatus.CONFIRMED,
				request.paymentMethod(), cart.subtotal(), SHIPPING_FEE, address.recipientName(), address.phone(),
				address.province(), address.ward(), address.addressLine(), request.note(), request.clientRequestId(),
				now, vnpay ? now.plus(PAYMENT_TTL) : null);
		for (CartItem item : cart.items()) {
			order.addItem(new OrderItem(item.variantId(), item.productSlug(), item.productName(), item.variantName(),
					item.sku(), item.thumbnailUrl(), item.price(), item.quantity()));
		}
		orders.save(order);
		carts.clear(userId);
		return new PlaceResult(OrderDtos.detail(order), true);
	}

	public record PlaceResult(OrderDetail order, boolean created) {
	}

}
