
package com.devpulse.repository;

import com.devpulse.entity.AccountActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AccountActivityLogRepository
        extends JpaRepository<AccountActivityLog, Long> {

    List<AccountActivityLog> findTop50ByUserIdOrderByCreatedAtDesc(Long userId);

    List<AccountActivityLog> findTop50ByEmailOrderByCreatedAtDesc(String email);
void deleteByUserId(Long userId);

void deleteByEmail(String email);

}
