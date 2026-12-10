package com.devpulse.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RequestPasswordResetOtpRequest(
        @NotBlank @Email @Size(max = 254) String email
) {}
