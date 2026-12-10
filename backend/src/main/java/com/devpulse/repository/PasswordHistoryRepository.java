
package com.devpulse.repository;

import com.devpulse.entity.PasswordHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PasswordHistoryRepository
        extends JpaRepository<PasswordHistory, Long> {

    List<PasswordHistory> findTop4ByUserIdOrderByChangedAtDesc(Long userId);

    void deleteByUserIdAndIdNotIn(Long userId, List<Long> ids);
    void deleteByUserId(Long userId);
}
