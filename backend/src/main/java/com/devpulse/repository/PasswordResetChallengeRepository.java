package com.devpulse.repository;

import com.devpulse.entity.PasswordResetChallenge;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PasswordResetChallengeRepository extends JpaRepository<PasswordResetChallenge, Long> {
    Optional<PasswordResetChallenge> findByEmail(String email);
    void deleteByEmail(String email);
}
