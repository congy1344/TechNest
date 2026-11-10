package com.technest.auth;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.technest.user.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

	Optional<RefreshToken> findByTokenHash(String tokenHash);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select u from User u where u.id = (select t.user.id from RefreshToken t where t.tokenHash = :hash)")
	Optional<User> lockUserByTokenHash(@Param("hash") String hash);

	@Modifying
	@Query("update RefreshToken t set t.revokedAt = :now where t.familyId = :familyId and t.revokedAt is null")
	void revokeFamily(@Param("familyId") UUID familyId, @Param("now") Instant now);

}
