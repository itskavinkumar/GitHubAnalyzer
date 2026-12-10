
package com.devpulse.controller;

import com.devpulse.entity.AccountActivityLog;
import com.devpulse.repository.AccountActivityLogRepository;
import com.devpulse.entity.UserAccount;
import com.devpulse.repository.UserAccountRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/account-activity")
public class AccountActivityController {

    private final AccountActivityLogRepository activityRepository;
    private final UserAccountRepository userRepository;

    public AccountActivityController(
            AccountActivityLogRepository activityRepository,
            UserAccountRepository userRepository) {
        this.activityRepository = activityRepository;
        this.userRepository = userRepository;
    }

    @GetMapping
    public List<AccountActivityLog> getMyActivity(
            Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in."
            );
        }

        String email = authentication.getName();

        UserAccount user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Account not found."
                ));

        return activityRepository
                .findTop50ByUserIdOrderByCreatedAtDesc(user.getUserId());
    }
}
