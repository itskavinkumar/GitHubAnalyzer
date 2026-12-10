package com.devpulse.repository;

import com.devpulse.entity.EmailOtpChallenge;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EmailOtpChallengeRepository extends JpaRepository<EmailOtpChallenge, Long> {
    Optional<EmailOtpChallenge> findByEmail(String email);
    void deleteByEmail(String email);
}
