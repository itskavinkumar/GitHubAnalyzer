package com.devpulse.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DeleteAccountRequest(

        @NotBlank(message = "Current password is required.")
        @Size(max = 72, message = "Password cannot exceed 72 characters.")
        String currentPassword

) {}