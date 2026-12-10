
package com.devpulse.service;

import com.devpulse.entity.AccountActivityLog;
import com.devpulse.repository.AccountActivityLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountActivityService {

    private final AccountActivityLogRepository repository;

    public AccountActivityService(AccountActivityLogRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long userId, String email, String activityType, String description) {
        repository.save(
                new AccountActivityLog(userId, email, activityType, description)
        );
    }
}
