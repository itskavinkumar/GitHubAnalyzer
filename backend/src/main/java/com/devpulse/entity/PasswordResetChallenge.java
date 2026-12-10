package com.devpulse.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "password_reset_challenges", uniqueConstraints =
        @UniqueConstraint(name = "uk_password_reset_email", columnNames = "email"))
public class PasswordResetChallenge {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(nullable = false, length = 64)
    private String otpHash;

    @Column(nullable = false)
    private Instant expiresAt;

    @Column(nullable = false)
    private Instant lastSentAt;

    @Column(nullable = false)
    private int attempts;

    @Column(length = 64)
    private String resetTokenHash;

    private Instant resetTokenExpiresAt;
    private Instant verifiedAt;

    protected PasswordResetChallenge() {}

    public PasswordResetChallenge(String email, String otpHash, Instant expiresAt, Instant lastSentAt) {
        this.email = email;
        this.otpHash = otpHash;
        this.expiresAt = expiresAt;
        this.lastSentAt = lastSentAt;
        this.attempts = 0;
    }

    public void issueNewOtp(String hash, Instant expiry, Instant sentAt) {
        this.otpHash = hash;
        this.expiresAt = expiry;
        this.lastSentAt = sentAt;
        this.attempts = 0;
        this.resetTokenHash = null;
        this.resetTokenExpiresAt = null;
        this.verifiedAt = null;
    }

    public void incrementAttempts() { this.attempts++; }

    public void markVerified(String tokenHash, Instant tokenExpiry, Instant now) {
        this.verifiedAt = now;
        this.resetTokenHash = tokenHash;
        this.resetTokenExpiresAt = tokenExpiry;
    }

    public void consumeResetToken() {
        this.resetTokenHash = null;
        this.resetTokenExpiresAt = null;
    }

    public String getOtpHash() { return otpHash; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getLastSentAt() { return lastSentAt; }
    public int getAttempts() { return attempts; }
    public String getResetTokenHash() { return resetTokenHash; }
    public Instant getResetTokenExpiresAt() { return resetTokenExpiresAt; }
    public Instant getVerifiedAt() { return verifiedAt; }
}
