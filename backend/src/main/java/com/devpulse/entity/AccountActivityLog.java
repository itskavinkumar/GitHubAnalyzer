
package com.devpulse.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
    name = "account_activity_logs",
    indexes = {
        @Index(
            name = "idx_activity_user_time",
            columnList = "user_id, created_at"
        ),
        @Index(
            name = "idx_activity_email_time",
            columnList = "email, created_at"
        )
    }
)
public class AccountActivityLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(name = "activity_type", nullable = false, length = 50)
    private String activityType;

    @Column(length = 500)
    private String description;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected AccountActivityLog() {}

    public AccountActivityLog(
            Long userId,
            String email,
            String activityType,
            String description) {

        this.userId = userId;
        this.email = email;
        this.activityType = activityType;
        this.description = description;
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getEmail() {
        return email;
    }

    public String getActivityType() {
        return activityType;
    }

    public String getDescription() {
        return description;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
