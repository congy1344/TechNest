package com.technest.order;

import java.util.Optional;
import java.util.UUID;

import com.technest.order.OrderDtos.AdminOrderSummary;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface OrderRepository extends JpaRepository<Order, Long> {

	Optional<Order> findByCodeAndUserId(String code, long userId);

	Optional<Order> findByCode(String code);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	Optional<Order> findWithLockByCode(String code);

	Optional<Order> findByUserIdAndClientRequestId(long userId, UUID id);

	Page<Order> findByUserIdOrderByCreatedAtDescIdDesc(long userId, Pageable pageable);

	Page<AdminOrderSummary> findAllProjectedByOrderByCreatedAtDescIdDesc(Pageable pageable);

	Page<AdminOrderSummary> findByStatusOrderByCreatedAtDescIdDesc(OrderStatus status, Pageable pageable);

	Optional<Order> findFirstByUserIdOrderByCreatedAtDescIdDesc(long userId);

}
