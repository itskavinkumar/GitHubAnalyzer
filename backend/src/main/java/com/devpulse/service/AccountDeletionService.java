package com.devpulse.service;

import com.devpulse.entity.UserAccount;
import com.devpulse.repository.AccountActivityLogRepository;
import com.devpulse.repository.EmailOtpChallengeRepository;
import com.devpulse.repository.PasswordHistoryRepository;
import com.devpulse.repository.PasswordResetChallengeRepository;
import com.devpulse.repository.UserAccountRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountDeletionService {

    private final UserAccountRepository userRepository;
    private final PasswordHistoryRepository passwordHistoryRepository;
    private final AccountActivityLogRepository activityRepository;
    private final EmailOtpChallengeRepository emailOtpRepository;
    private final PasswordResetChallengeRepository passwordResetRepository;
    private final PasswordEncoder passwordEncoder;

    public AccountDeletionService(
            UserAccountRepository userRepository,
            PasswordHistoryRepository passwordHistoryRepository,
            AccountActivityLogRepository activityRepository,
            EmailOtpChallengeRepository emailOtpRepository,
            PasswordResetChallengeRepository passwordResetRepository,
            PasswordEncoder passwordEncoder) {

        this.userRepository = userRepository;
        this.passwordHistoryRepository = passwordHistoryRepository;
        this.activityRepository = activityRepository;
        this.emailOtpRepository = emailOtpRepository;
        this.passwordResetRepository = passwordResetRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public void deleteAccount(String email, String currentPassword) {

        UserAccount account = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Account not found."
                ));

        if (!passwordEncoder.matches(
                currentPassword,
                account.getPasswordHash())) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Current password is incorrect."
            );
        }

        Long userId = account.getUserId();
        String accountEmail = account.getEmail();

        passwordHistoryRepository.deleteByUserId(userId);

        activityRepository.deleteByUserId(userId);
        activityRepository.deleteByEmail(accountEmail);

        emailOtpRepository.deleteByEmail(accountEmail);
        passwordResetRepository.deleteByEmail(accountEmail);

        userRepository.delete(account);
    }
}