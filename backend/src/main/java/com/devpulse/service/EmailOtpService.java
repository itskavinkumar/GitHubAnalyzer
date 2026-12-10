package com.devpulse.service;
import com.devpulse.entity.PasswordHistory;
import com.devpulse.repository.PasswordHistoryRepository;

import com.devpulse.entity.EmailOtpChallenge;
import com.devpulse.entity.PasswordResetChallenge;
import com.devpulse.entity.UserAccount;
import com.devpulse.repository.EmailOtpChallengeRepository;
import com.devpulse.repository.PasswordResetChallengeRepository;
import com.devpulse.repository.UserAccountRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

@Service
public class EmailOtpService {

    private static final Duration OTP_LIFETIME = Duration.ofMinutes(5);
    private static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    private static final Duration VERIFICATION_TOKEN_LIFETIME = Duration.ofMinutes(10);
    private static final int MAX_ATTEMPTS = 5;

    private final EmailOtpChallengeRepository challengeRepository;
    private final UserAccountRepository userRepository;
    private final PasswordResetChallengeRepository passwordResetRepository;
    private final PasswordHistoryRepository passwordHistoryRepository;
    private final JavaMailSender mailSender;
    private final PasswordEncoder passwordEncoder;

    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${spring.mail.username:}")
    private String senderAddress;

    public EmailOtpService(
            EmailOtpChallengeRepository challengeRepository,
            UserAccountRepository userRepository,
            PasswordResetChallengeRepository passwordResetRepository,
            PasswordHistoryRepository passwordHistoryRepository,
            JavaMailSender mailSender,
            PasswordEncoder passwordEncoder) {

        this.challengeRepository = challengeRepository;
        this.userRepository = userRepository;
        this.passwordResetRepository = passwordResetRepository;
        this.passwordHistoryRepository = passwordHistoryRepository;
        this.mailSender = mailSender;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public void requestOtp(String rawEmail) {

        String email = normalizeEmail(rawEmail);

        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An account already exists for this email."
            );
        }

        Instant now = Instant.now();

        EmailOtpChallenge existing =
                challengeRepository.findByEmail(email).orElse(null);

        if (existing != null &&
                Duration.between(existing.getLastSentAt(), now)
                        .compareTo(RESEND_COOLDOWN) < 0) {

            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Please wait 60 seconds before requesting another OTP."
            );
        }

        String otp = String.format(
                "%06d",
                secureRandom.nextInt(1_000_000)
        );

        String otpHash = sha256(otp);

        if (existing == null) {

            challengeRepository.save(
                    new EmailOtpChallenge(
                            email,
                            otpHash,
                            now.plus(OTP_LIFETIME),
                            now
                    )
            );

        } else {

            existing.issueNewOtp(
                    otpHash,
                    now.plus(OTP_LIFETIME),
                    now
            );

            challengeRepository.save(existing);
        }

        try {

            SimpleMailMessage message = new SimpleMailMessage();

            message.setFrom(senderAddress);
            message.setTo(email);

            message.setSubject(
                    "Your Preck verification code"
            );

            message.setText(
                    "Your Preck verification code is: " + otp
                    + "\n\nThis code expires in 5 minutes."
                    + 
                    " Do not share it with anyone."
                    + "\nIf you did not request this, you can ignore this email."
            );

            mailSender.send(message);

        } catch (Exception ex) {

    ex.printStackTrace();

    throw new ResponseStatusException(
            HttpStatus.SERVICE_UNAVAILABLE,
            "Unable to send verification email. Check the email server configuration and try again.",
            ex
    );
}
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public String verifyOtp(String rawEmail, String otp) {

        String email = normalizeEmail(rawEmail);

        EmailOtpChallenge challenge =
                challengeRepository.findByEmail(email)
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "No active OTP request was found. Request a new OTP."
                                )
                        );

        Instant now = Instant.now();

        if (challenge.getVerifiedAt() != null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "This OTP has already been verified. Continue registration."
            );
        }

        if (!challenge.getExpiresAt().isAfter(now)) {

            throw new ResponseStatusException(
                    HttpStatus.GONE,
                    "OTP expired. Request a new OTP."
            );
        }

        if (challenge.getAttempts() >= MAX_ATTEMPTS) {

            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Maximum OTP attempts reached. Request a new OTP after the cooldown."
            );
        }

        if (!constantTimeEquals(challenge.getOtpHash(), sha256(otp))) {

            challenge.incrementAttempts();
            challengeRepository.save(challenge);

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Incorrect OTP."
            );
        }

        String verificationToken =
                UUID.randomUUID().toString()
                + UUID.randomUUID();

        challenge.markVerified(
                sha256(verificationToken),
                now.plus(VERIFICATION_TOKEN_LIFETIME),
                now
        );

        challengeRepository.save(challenge);

        return verificationToken;
    }

    @Transactional
    public void completeRegistration(
            String rawEmail,
            String verificationToken,
            String password) {

        String email = normalizeEmail(rawEmail);

        if (userRepository.existsByEmail(email)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An account already exists for this email."
            );
        }

        EmailOtpChallenge challenge =
                challengeRepository.findByEmail(email)
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Verify your email before creating an account."
                                )
                        );

        Instant now = Instant.now();

        if (challenge.getVerifiedAt() == null
                || challenge.getVerificationTokenHash() == null
                || challenge.getVerificationTokenExpiresAt() == null
                || !challenge.getVerificationTokenExpiresAt().isAfter(now)
                || !constantTimeEquals(
                        challenge.getVerificationTokenHash(),
                        sha256(verificationToken)
                )) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Email verification is missing or expired. Please verify your email again."
            );
        }

       UserAccount newAccount = userRepository.save(
        new UserAccount(
                email,
                passwordEncoder.encode(password)
        )
);

        challengeRepository.delete(challenge);
    }


    /** Sends a password-reset OTP only when the account exists. The API response remains generic. */
    @Transactional
    public void requestPasswordResetOtp(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        if (!userRepository.existsByEmail(email)) {
            return;
        }

        Instant now = Instant.now();
        PasswordResetChallenge existing = passwordResetRepository.findByEmail(email).orElse(null);
        if (existing != null && Duration.between(existing.getLastSentAt(), now).compareTo(RESEND_COOLDOWN) < 0) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Please wait 60 seconds before requesting another OTP.");
        }

        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));
        if (existing == null) {
            passwordResetRepository.save(new PasswordResetChallenge(email, sha256(otp), now.plus(OTP_LIFETIME), now));
        } else {
            existing.issueNewOtp(sha256(otp), now.plus(OTP_LIFETIME), now);
            passwordResetRepository.save(existing);
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(senderAddress);
            message.setTo(email);
            message.setSubject("Your DevPulse password reset code");
            message.setText("Your DevPulse password reset code is: " + otp
                    + "\n\nThis code expires in 5 minutes. Do not share it with anyone."
                    + "\nIf you did not request this, you can ignore this email.");
            mailSender.send(message);
       } catch (Exception ex) {

    ex.printStackTrace();

    throw new ResponseStatusException(
            HttpStatus.SERVICE_UNAVAILABLE,
            "Unable to send verification email. Check the email server configuration and try again.",
            ex
    );
}
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public String verifyPasswordResetOtp(String rawEmail, String otp) {
        String email = normalizeEmail(rawEmail);
        PasswordResetChallenge challenge = passwordResetRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Invalid or expired OTP. Request a new code."));
        Instant now = Instant.now();

        if (challenge.getVerifiedAt() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "This OTP has already been verified. Continue with password reset.");
        }
        if (!challenge.getExpiresAt().isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.GONE, "OTP expired. Request a new OTP.");
        }
        if (challenge.getAttempts() >= MAX_ATTEMPTS) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Maximum OTP attempts reached. Request a new OTP after the cooldown.");
        }
        if (!constantTimeEquals(challenge.getOtpHash(), sha256(otp))) {
            challenge.incrementAttempts();
            passwordResetRepository.save(challenge);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Incorrect OTP.");
        }

        String resetToken = UUID.randomUUID().toString() + UUID.randomUUID();
        challenge.markVerified(sha256(resetToken), now.plus(VERIFICATION_TOKEN_LIFETIME), now);
        passwordResetRepository.save(challenge);
        return resetToken;
    }

    @Transactional
    public void resetPassword(String rawEmail, String resetToken, String newPassword) {
        String email = normalizeEmail(rawEmail);
        PasswordResetChallenge challenge = passwordResetRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Password reset authorization is missing or expired. Verify your OTP again."));
        Instant now = Instant.now();
        if (challenge.getVerifiedAt() == null || challenge.getResetTokenHash() == null
                || challenge.getResetTokenExpiresAt() == null
                || !challenge.getResetTokenExpiresAt().isAfter(now)
                || !constantTimeEquals(challenge.getResetTokenHash(), sha256(resetToken))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password reset authorization is missing or expired. Verify your OTP again.");
        }

        UserAccount account = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Password reset could not be completed. Request a new code."));
        updatePasswordWithHistory(account, newPassword);
        passwordResetRepository.delete(challenge);
    }

@Transactional
public void changePassword(
        Long userId,
        String currentPassword,
        String newPassword) {

    UserAccount account = userRepository.findById(userId)
            .orElseThrow(() -> new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Account not found."
            ));

    if (!"ACTIVE".equals(account.getAccountStatus())) {
        throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "This account is not active."
        );
    }

    if (!passwordEncoder.matches(
            currentPassword,
            account.getPasswordHash())) {

        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Current password is incorrect."
        );
    }

  updatePasswordWithHistory(account, newPassword);
}


private void updatePasswordWithHistory(UserAccount account, String newPassword) {

    // Check the current password.
    if (passwordEncoder.matches(newPassword, account.getPasswordHash())) {
        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "You cannot reuse your current password."
        );
    }

    // Check the previous four passwords.
    var previousPasswords =
            passwordHistoryRepository.findTop4ByUserIdOrderByChangedAtDesc(
                    account.getUserId()
            );

    for (PasswordHistory history : previousPasswords) {
        if (passwordEncoder.matches(newPassword, history.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "You cannot reuse any of your previous four passwords."
            );
        }
    }

    // Save the current password hash before replacing it.
    passwordHistoryRepository.save(
            new PasswordHistory(
                    account.getUserId(),
                    account.getPasswordHash()
            )
    );

    // Update the current password.
    account.updatePasswordHash(passwordEncoder.encode(newPassword));
    userRepository.save(account);

    // Retain only the four most recent previous password hashes.
    var latestHistory =
            passwordHistoryRepository.findTop4ByUserIdOrderByChangedAtDesc(
                    account.getUserId()
            );

    var retainedIds = latestHistory.stream()
            .map(PasswordHistory::getId)
            .toList();

    passwordHistoryRepository.deleteByUserIdAndIdNotIn(
            account.getUserId(),
            retainedIds
    );
}


    private String normalizeEmail(String email) {

        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String sha256(String value) {

        try {

            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));

            return HexFormat.of().formatHex(digest);

        } catch (Exception ex) {

            throw new IllegalStateException(
                    "Unable to process secure verification data.",
                    ex
            );
        }
    }

    private boolean constantTimeEquals(String left, String right) {

        return MessageDigest.isEqual(
                left.getBytes(StandardCharsets.UTF_8),
                right.getBytes(StandardCharsets.UTF_8)
        );
    }
}
