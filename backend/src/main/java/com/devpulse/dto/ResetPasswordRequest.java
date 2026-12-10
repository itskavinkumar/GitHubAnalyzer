package com.devpulse.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResetPasswordRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 128) String resetToken,
        @NotBlank @Size(min = 10, max = 72, message = "Password must be between 10 and 72 characters") String password
) {}
