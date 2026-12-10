package com.devpulse.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "email_otp_challenges", uniqueConstraints = @UniqueConstraint(name = "uk_otp_email", columnNames = "email"))
public class EmailOtpChallenge {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long otpId;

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
    private String verificationTokenHash;

    private Instant verificationTokenExpiresAt;
    private Instant verifiedAt;

    protected EmailOtpChallenge() {}

    public EmailOtpChallenge(String email, String otpHash, Instant expiresAt, Instant sentAt) {
        this.email = email;
        this.otpHash = otpHash;
        this.expiresAt = expiresAt;
        this.lastSentAt = sentAt;
        this.attempts = 0;
    }

    public void issueNewOtp(String hash, Instant expiry, Instant sentAt) {
        this.otpHash = hash;
        this.expiresAt = expiry;
        this.lastSentAt = sentAt;
        this.attempts = 0;
        this.verifiedAt = null;
        this.verificationTokenHash = null;
        this.verificationTokenExpiresAt = null;
    }

    public void incrementAttempts() { this.attempts++; }
    public void markVerified(String tokenHash, Instant tokenExpiry, Instant now) {
        this.verifiedAt = now;
        this.verificationTokenHash = tokenHash;
        this.verificationTokenExpiresAt = tokenExpiry;
    }
    public void consumeVerificationToken() {
        this.verificationTokenHash = null;
        this.verificationTokenExpiresAt = null;
    }

    public Long getOtpId() { return otpId; }
    public String getEmail() { return email; }
    public String getOtpHash() { return otpHash; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getLastSentAt() { return lastSentAt; }
    public int getAttempts() { return attempts; }
    public String getVerificationTokenHash() { return verificationTokenHash; }
    public Instant getVerificationTokenExpiresAt() { return verificationTokenExpiresAt; }
    public Instant getVerifiedAt() { return verifiedAt; }
}
