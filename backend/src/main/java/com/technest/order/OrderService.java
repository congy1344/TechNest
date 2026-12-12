package com.technest.order;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.technest.cart.CartDtos.Cart;
import com.technest.cart.CartDtos.CartIssue;
import com.technest.cart.CartDtos.CartItem;
import com.technest.cart.CartDtos.CartLine;
import com.technest.cart.CartService;
import com.technest.common.ApiException;
import com.technest.flashsale.FlashSaleDtos.ActiveItem;
import com.technest.flashsale.FlashSaleRedisGate;
import com.technest.flashsale.FlashSaleService;
import com.technest.flashsale.FlashSaleSseHub;
import com.technest.order.OrderDtos.CheckoutSummary;
import com.technest.order.OrderDtos.OrderDetail;
import com.technest.order.OrderDtos.AdminOrderPage;
import com.technest.order.OrderDtos.OrderPage;
import com.technest.order.OrderDtos.OrderSummary;
import com.technest.order.OrderDtos.PlaceOrderRequest;
import com.technest.order.OrderDtos.ShippingAddress;
import com.technest.user.UserRepository;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static com.technest.order.OrderDtos.PAYMENT_TTL;
import static com.technest.order.OrderDtos.SHIPPING_FEE;

@Service
public class OrderService {

	private static final String STOCK_MESSAGE = "Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ";
	private static final String PRICE_MESSAGE = "Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng";

	private final CartService carts;
	private final FlashSaleService flashSales;
	private final FlashSaleRedisGate flashSaleRedisGate;
	private final FlashSaleSseHub flashSaleSseHub;
	private final OrderRepository orders;
	private final UserRepository users;
	private final JdbcClient jdbcClient;
	private final TransactionTemplate transactionTemplate;
	private final Clock clock;
	private final MeterRegistry meterRegistry;

	public OrderService(CartService carts, FlashSaleService flashSales, FlashSaleRedisGate flashSaleRedisGate,
			FlashSaleSseHub flashSaleSseHub, OrderRepository orders, UserRepository users, JdbcClient jdbcClient,
			TransactionTemplate transactionTemplate, Clock clock, MeterRegistry meterRegistry) {
		this.carts = carts;
		this.flashSales = flashSales;
		this.flashSaleRedisGate = flashSaleRedisGate;
		this.flashSaleSseHub = flashSaleSseHub;
		this.orders = orders;
		this.users = users;
		this.jdbcClient = jdbcClient;
		this.transactionTemplate = transactionTemplate;
		this.clock = clock;
		this.meterRegistry = meterRegistry;
	}

	@Transactional(readOnly = true)
	public CheckoutSummary checkoutSummary(long userId, Long flashSaleItemId, Integer quantity) {
		Cart cart = flashSaleItemId == null ? carts.get(userId)
				: flashCart(userId, activeFlashItem(flashSaleItemId, quantity), quantity);
		ShippingAddress defaultAddress = orders.findFirstByUserIdOrderByCreatedAtDescIdDesc(userId)
				.map(OrderDtos::address).orElse(null);
		return new CheckoutSummary(cart, SHIPPING_FEE, cart.subtotal() + SHIPPING_FEE, defaultAddress);
	}

	@Transactional(readOnly = true)
	public OrderPage list(long userId, int page) {
		var result = orders.findByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(page, 10));
		var items = result.getContent().stream()
				.map(order -> new OrderSummary(order.getCode(), order.getStatus(), order.getTotal(),
						order.getItems().stream().mapToInt(OrderItem::getQuantity).sum(),
						order.getItems().getFirst().getThumbnailUrl(), order.getCreatedAt()))
				.toList();
		return new OrderPage(items, result.getNumber(), result.getTotalPages());
	}

	@Transactional(readOnly = true)
	public OrderDetail get(long userId, String code) {
		return OrderDtos.detail(findOwnOrder(userId, code));
	}

	@Transactional(readOnly = true)
	public AdminOrderPage listForAdmin(int page, OrderStatus status) {
		int pageSize = 20;
		if (page < 0 || (long) page * pageSize > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Số trang không hợp lệ");
		}
		var pageable = PageRequest.of(page, pageSize);
		var result = status == null ? orders.findAllProjectedByOrderByCreatedAtDescIdDesc(pageable)
				: orders.findByStatusOrderByCreatedAtDescIdDesc(status, pageable);
		return new AdminOrderPage(result.getContent(), result.getNumber(), result.getTotalPages());
	}

	@Transactional(readOnly = true)
	public OrderDetail getForAdmin(String code) {
		return OrderDtos.detail(findOrderByCode(code));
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
		var expiring = ids.stream().map(id -> orders.findById(id).orElseThrow()).toList();
		// Acquire every flash buyer's lock before restoring any counters in this batch.
		expiring.stream().filter(order -> order.getItems().stream().anyMatch(item -> item.getFlashSaleItemId() != null))
				.map(order -> order.getUser().getId()).distinct().sorted().forEach(carts::lockUser);
		for (Order order : expiring) {
			transition(order, OrderStatus.CANCELLED);
		}
		return ids.size();
	}

	@Transactional
	public OrderDetail adminTransition(String code, OrderStatus target) {
		if (target != OrderStatus.SHIPPING && target != OrderStatus.DELIVERED && target != OrderStatus.CANCELLED) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ");
		}
		return transition(findOrderByCode(code), target);
	}

	private Order findOrderByCode(String code) {
		return orders.findByCode(code)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng"));
	}

	private Order findOwnOrder(long userId, String code) {
		return orders.findByCodeAndUserId(code, userId)
				.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng"));
	}

	private OrderDetail transition(Order order, OrderStatus target) {
		order.transitionTo(target, clock.instant());
		orders.saveAndFlush(order);
		if (target == OrderStatus.CANCELLED) {
			if (order.getItems().stream().anyMatch(item -> item.getFlashSaleItemId() != null)) {
				carts.lockUser(order.getUser().getId());
			}
			List<FlashCancelRestore> flashRestores = new ArrayList<>();
			List<Long> regularVariantIds = new ArrayList<>();
			for (OrderItem item : order.getItems().stream().sorted(Comparator.comparingLong(OrderItem::getVariantId)).toList()) {
				if (item.getFlashSaleItemId() != null) {
					jdbcClient.sql("""
							update flash_sale_usages set quantity = quantity - :qty
							where flash_sale_item_id = :id and user_id = :userId
							""").param("qty", item.getQuantity()).param("id", item.getFlashSaleItemId())
							.param("userId", order.getUser().getId()).update();
					FlashStock restoredStock = jdbcClient.sql("""
							update flash_sale_items set sold = sold - :qty where id = :id
							returning sold, quota
							""").param("qty", item.getQuantity()).param("id", item.getFlashSaleItemId())
							.query(FlashStock.class).optional().orElse(null);
					flashRestores.add(new FlashCancelRestore(item.getFlashSaleItemId(), item.getQuantity(), restoredStock));
				}
				else {
					regularVariantIds.add(item.getVariantId());
				}
				jdbcClient.sql("update product_variants set stock = stock + :qty where id = :id")
						.param("qty", item.getQuantity()).param("id", item.getVariantId()).update();
			}
			long buyerId = order.getUser().getId();
			afterCommit(() -> {
				for (FlashCancelRestore restore : flashRestores) {
					flashSaleRedisGate.releaseOnCancel(restore.itemId(), buyerId, restore.quantity());
					if (restore.stock() != null) {
						flashSaleSseHub.publishStockUpdate(restore.itemId(), restore.stock().sold(),
								restore.stock().quota());
					}
				}
				for (Long variantId : regularVariantIds) {
					flashSaleRedisGate.evictVariant(variantId);
				}
			});
		}
		return OrderDtos.detail(order);
	}

	public PlaceResult place(long userId, PlaceOrderRequest request) {
		String channel = request.flashSaleItemId() != null ? "flash_sale" : "regular";
		String paymentMethod = request.paymentMethod() != null ? request.paymentMethod().name() : "UNKNOWN";
		boolean useFlashGate = request.flashSaleItemId() != null && request.quantity() != null
				&& request.quantity() >= 1;
		FlashSaleRedisGate.ReserveOutcome outcome;
		try {
			outcome = useFlashGate
					? flashSaleRedisGate.tryReserve(request.flashSaleItemId(), userId, request.quantity(),
							request.clientRequestId())
					: FlashSaleRedisGate.ReserveOutcome.BYPASSED;
		}
		catch (ApiException ex) {
			recordOrderPlacement(channel, paymentMethod,
					ex.getStatus() == HttpStatus.CONFLICT ? "conflict" : "error");
			throw ex;
		}
		catch (RuntimeException ex) {
			recordOrderPlacement(channel, paymentMethod, "error");
			throw ex;
		}

		PlaceResult result;
		try {
			result = transactionTemplate.execute(status -> placeInTransaction(userId, request));
		}
		catch (ApiException ex) {
			if (outcome == FlashSaleRedisGate.ReserveOutcome.RESERVED) {
				flashSaleRedisGate.releaseOnRollback(request.flashSaleItemId(), userId, request.quantity(),
						request.clientRequestId(), true);
			}
			recordOrderPlacement(channel, paymentMethod,
					ex.getStatus() == HttpStatus.CONFLICT ? "conflict" : "error");
			throw ex;
		}
		catch (RuntimeException ex) {
			if (outcome == FlashSaleRedisGate.ReserveOutcome.RESERVED) {
				flashSaleRedisGate.releaseOnRollback(request.flashSaleItemId(), userId, request.quantity(),
						request.clientRequestId(), true);
			}
			recordOrderPlacement(channel, paymentMethod, "error");
			throw ex;
		}
		if (result == null) {
			recordOrderPlacement(channel, paymentMethod, "error");
			throw new IllegalStateException("Order placement transaction returned null");
		}
		if (outcome == FlashSaleRedisGate.ReserveOutcome.RESERVED && !result.created()) {
			flashSaleRedisGate.releaseOnRollback(request.flashSaleItemId(), userId, request.quantity(),
					request.clientRequestId(), false);
		}
		recordOrderPlacement(channel, paymentMethod, result.created() ? "created" : "replay");
		return result;
	}

	private void recordOrderPlacement(String channel, String paymentMethod, String outcome) {
		meterRegistry.counter("technest.orders.place",
				"channel", channel,
				"payment_method", paymentMethod,
				"outcome", outcome).increment();
	}

	private PlaceResult placeInTransaction(long userId, PlaceOrderRequest request) {
		carts.lockUser(userId);
		var existing = orders.findByUserIdAndClientRequestId(userId, request.clientRequestId());
		if (existing.isPresent()) {
			return new PlaceResult(OrderDtos.detail(existing.get()), false);
		}
		ActiveItem flashItem = request.flashSaleItemId() == null ? null
				: activeFlashItem(request.flashSaleItemId(), request.quantity());
		if (flashItem != null && flashItem.sold() + request.quantity() > flashItem.quota()) {
			// Fast path: once sold out, reject without queueing on the hot flash_sale_items row lock.
			// The conditional update in reserveFlash stays the real guard.
			throw new ApiException(HttpStatus.CONFLICT, "Đã hết suất flash sale");
		}
		Cart cart = flashItem == null ? carts.get(userId) : flashCart(userId, flashItem, request.quantity());
		if (cart.items().isEmpty()) {
			throw new ApiException(HttpStatus.CONFLICT, "Giỏ hàng đang trống");
		}
		if (flashItem == null && cart.hasIssues()) {
			throw new ApiException(HttpStatus.CONFLICT, STOCK_MESSAGE);
		}
		if (request.expectedTotal() != cart.subtotal() + SHIPPING_FEE) {
			throw new ApiException(HttpStatus.CONFLICT, PRICE_MESSAGE);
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
					item.sku(), item.thumbnailUrl(), item.price(), item.quantity(), request.flashSaleItemId()));
		}
		if (flashItem == null) {
			carts.clear(userId);
		}
		orders.saveAndFlush(order);
		// Contended rows (flash quota, variant stock) are locked last so their locks are held only until commit;
		// a failed conditional update rolls back the order inserted above.
		FlashStock flashStock = flashItem != null ? reserveFlash(userId, flashItem, request.quantity()) : null;
		for (CartItem item : cart.items().stream().sorted(Comparator.comparingLong(CartItem::variantId)).toList()) {
			int updated = jdbcClient.sql("""
					update product_variants set stock = stock - :qty where id = :id and stock >= :qty
					and (:flash or price = :price)
					""").param("qty", item.quantity()).param("id", item.variantId())
					.param("flash", flashItem != null).param("price", item.price()).update();
			if (updated != 1) {
				if (flashItem == null && jdbcClient.sql("select price <> :price from product_variants where id = :id")
						.param("price", item.price()).param("id", item.variantId()).query(Boolean.class).optional().orElse(false)) {
					throw new ApiException(HttpStatus.CONFLICT, PRICE_MESSAGE);
				}
				throw new ApiException(HttpStatus.CONFLICT, flashItem == null ? STOCK_MESSAGE : "Sản phẩm đã hết hàng");
			}
		}
		// Archiving locks the same variant rows. Read the product flag after acquiring those locks.
		boolean archived = jdbcClient.sql("""
				select exists (select 1 from product_variants v join products p on p.id = v.product_id
				where v.id in (:ids) and p.archived)
				""").param("ids", cart.items().stream().map(CartItem::variantId).toList()).query(Boolean.class).single();
		if (archived) {
			throw new ApiException(HttpStatus.CONFLICT, "Sản phẩm đã ngừng bán");
		}
		if (flashItem == null) {
			List<Long> purchasedVariants = cart.items().stream().map(CartItem::variantId).distinct().toList();
			afterCommit(() -> {
				for (Long variantId : purchasedVariants) {
					flashSaleRedisGate.evictVariant(variantId);
				}
			});
		}
		else if (flashStock != null) {
			long flashItemId = flashItem.itemId();
			afterCommit(() -> flashSaleSseHub.publishStockUpdate(flashItemId, flashStock.sold(), flashStock.quota()));
		}
		return new PlaceResult(OrderDtos.detail(order), true);
	}

	private void afterCommit(Runnable action) {
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					action.run();
				}
			});
		}
		else {
			action.run();
		}
	}

	private ActiveItem activeFlashItem(long itemId, Integer quantity) {
		if (quantity == null || quantity < 1) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Số lượng phải từ 1 trở lên");
		}
		ActiveItem item = flashSales.findActiveItem(itemId, clock.instant());
		if (quantity > item.perUserLimit()) {
			throw new ApiException(HttpStatus.CONFLICT, limitMessage(item));
		}
		return item;
	}

	private Cart flashCart(long userId, ActiveItem sale, int quantity) {
		CartItem variant = carts.preview(List.of(new CartLine(sale.variantId(), quantity))).items().getFirst();
		int used = jdbcClient.sql("""
				select quantity from flash_sale_usages where flash_sale_item_id = :id and user_id = :userId
				""").param("id", sale.itemId()).param("userId", userId).query(Integer.class).optional().orElse(0);
		int maxQuantity = Math.max(0, Math.min(sale.perUserLimit() - used,
				Math.min(sale.quota() - sale.sold(), variant.stock())));
		CartIssue issue = maxQuantity == 0 ? CartIssue.OUT_OF_STOCK
				: quantity > maxQuantity ? CartIssue.INSUFFICIENT_STOCK : null;
		CartItem item = new CartItem(variant.variantId(), variant.sku(), variant.productSlug(), variant.productName(),
				variant.variantName(), variant.thumbnailUrl(), sale.salePrice(), sale.originalPrice(), quantity,
				variant.stock(), maxQuantity, issue);
		return new Cart(List.of(item), sale.salePrice() * quantity, quantity, issue != null);
	}

	private FlashStock reserveFlash(long userId, ActiveItem item, int quantity) {
		int usage = jdbcClient.sql("""
				insert into flash_sale_usages (flash_sale_item_id, user_id, quantity) values (:id, :userId, :q)
				on conflict (flash_sale_item_id, user_id) do update
				set quantity = flash_sale_usages.quantity + excluded.quantity
				where flash_sale_usages.quantity + excluded.quantity <= :limit
				""").param("id", item.itemId()).param("userId", userId).param("q", quantity)
				.param("limit", item.perUserLimit()).update();
		if (usage != 1) {
			throw new ApiException(HttpStatus.CONFLICT, limitMessage(item));
		}
		return jdbcClient.sql("""
				update flash_sale_items set sold = sold + :q where id = :id and sold + :q <= quota
				returning sold, quota
				""").param("q", quantity).param("id", item.itemId())
				.query(FlashStock.class).optional()
				.orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "Đã hết suất flash sale"));
	}

	private String limitMessage(ActiveItem item) {
		return "Bạn chỉ được mua tối đa " + item.perUserLimit() + " sản phẩm trong flash sale này";
	}

	private record FlashStock(int sold, int quota) {
	}

	private record FlashCancelRestore(long itemId, int quantity, FlashStock stock) {
	}

	public record PlaceResult(OrderDetail order, boolean created) {
	}

}
