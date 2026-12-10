# DevPulse password reset API

The password reset flow is separate from registration OTP verification and uses a dedicated `password_reset_challenges` table. Hibernate creates the table when `spring.jpa.hibernate.ddl-auto=update` is enabled.

## Flow

1. `POST /api/auth/forgot-password/request-otp` with `{ "email": "user@example.com" }`
   - Always returns a generic success message for an unknown email to reduce account enumeration.
   - For an existing account, sends a six-digit OTP by email.
2. `POST /api/auth/forgot-password/verify-otp` with `{ "email": "user@example.com", "otp": "123456" }`
   - Returns a short-lived `resetToken` after successful verification.
3. `POST /api/auth/forgot-password/reset` with `{ "email": "user@example.com", "resetToken": "...", "password": "new password" }`
   - Hashes the new password with the configured BCrypt encoder and consumes the reset authorization.

OTP lifetime: 5 minutes. Resend cooldown: 60 seconds. Maximum verification attempts: 5. Reset token lifetime: 10 minutes. Password length: 10–72 characters as validated by the request DTO.

The existing registration OTP endpoints and login endpoint are unchanged.
