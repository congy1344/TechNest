package com.technest.order;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

	Optional<Order> findByCodeAndUserId(String code, long userId);

	Optional<Order> findByCode(String code);

	Optional<Order> findByUserIdAndClientRequestId(long userId, UUID id);

	Page<Order> findByUserIdOrderByCreatedAtDescIdDesc(long userId, Pageable pageable);

	Optional<Order> findFirstByUserIdOrderByCreatedAtDescIdDesc(long userId);

}
