package com.devpulse.controller;

import com.devpulse.dto.ChangePasswordRequest;
import com.devpulse.dto.CompleteRegistrationRequest;
import com.devpulse.dto.DeleteAccountRequest;
import com.devpulse.dto.LoginRequest;
import com.devpulse.dto.RequestOtpRequest;
import com.devpulse.dto.RequestPasswordResetOtpRequest;
import com.devpulse.dto.ResetPasswordRequest;
import com.devpulse.dto.VerifyOtpRequest;
import com.devpulse.dto.VerifyPasswordResetOtpRequest;
import com.devpulse.entity.UserAccount;
import com.devpulse.repository.UserAccountRepository;
import com.devpulse.service.AccountActivityService;
import com.devpulse.service.AccountDeletionService;
import com.devpulse.service.EmailOtpService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final EmailOtpService emailOtpService;
    private final UserAccountRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AccountActivityService activityService;
    private final AccountDeletionService accountDeletionService;

    public AuthController(
            EmailOtpService emailOtpService,
            UserAccountRepository userRepository,
            PasswordEncoder passwordEncoder,
            AccountActivityService activityService,
            AccountDeletionService accountDeletionService,
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository) {

        this.emailOtpService = emailOtpService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.activityService = activityService;
        this.accountDeletionService = accountDeletionService;
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
    }

    @GetMapping("/csrf-token")
    public ResponseEntity<Map<String, String>> getCsrfToken(CsrfToken csrfToken) {
        String token = (csrfToken != null && csrfToken.getToken() != null)
                ? csrfToken.getToken()
                : "";
        return ResponseEntity.ok(Map.of("token", token));
    }

        @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {

        String email = request.email().trim().toLowerCase(Locale.ROOT);

        // 1. Check if the user is registered before attempting authentication
        UserAccount user = userRepository.findByEmail(email)
                .orElseThrow(() -> {
                    activityService.record(
                            null,
                            email,
                            "LOGIN_FAILED",
                            "Login attempt for unregistered email."
                    );
                    return new ResponseStatusException(
                            HttpStatus.NOT_FOUND,
                            "No user found Kindly register"
                    );
                });

        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.password())
            );

            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);

            securityContextRepository.saveContext(context, httpRequest, httpResponse);

            activityService.record(
                    user.getUserId(),
                    email,
                    "LOGIN_SUCCESS",
                    "User logged in successfully."
            );

            return ResponseEntity.ok(Map.of(
                    "message", "Login successful.",
                    "userId", user.getUserId(),
                    "email", user.getEmail()
            ));

        } catch (AuthenticationException ex) {
            SecurityContextHolder.clearContext();

            activityService.record(
                    user.getUserId(),
                    email,
                    "LOGIN_FAILED",
                    "Invalid password attempt."
            );

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid email or password."
            );
        }
    }


    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(
            HttpServletRequest request,
            HttpServletResponse response) {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        if (authentication != null
                && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())) {

            String email = authentication.getName();

            userRepository.findByEmail(email).ifPresent(user ->
                    activityService.record(
                            user.getUserId(),
                            email,
                            "LOGOUT",
                            "User logged out successfully."
                    )
            );
        }

        SecurityContextHolder.clearContext();

        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }

        return ResponseEntity.ok(Map.of("message", "Logged out successfully."));
    }

    @PostMapping("/forgot-password/request-otp")
    public ResponseEntity<Map<String, String>> requestPasswordResetOtp(
            @Valid @RequestBody RequestPasswordResetOtpRequest request) {

        emailOtpService.requestPasswordResetOtp(request.email());

        return ResponseEntity.ok(Map.of(
                "message",
                "If an account exists for this email, a password reset code has been sent. It expires in 5 minutes."
        ));
    }

    @PostMapping("/forgot-password/verify-otp")
    public ResponseEntity<Map<String, String>> verifyPasswordResetOtp(
            @Valid @RequestBody VerifyPasswordResetOtpRequest request) {

        String resetToken = emailOtpService.verifyPasswordResetOtp(
                request.email(), request.otp()
        );

        return ResponseEntity.ok(Map.of(
                "message", "OTP verified. You can now create a new password.",
                "resetToken", resetToken
        ));
    }

    @PostMapping("/forgot-password/reset")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {

        emailOtpService.resetPassword(
                request.email(), request.resetToken(), request.password()
        );

        String email = request.email().trim().toLowerCase(Locale.ROOT);

        userRepository.findByEmail(email).ifPresent(user ->
                activityService.record(
                        user.getUserId(),
                        email,
                        "PASSWORD_RESET",
                        "Account password was reset successfully."
                )
        );

        return ResponseEntity.ok(Map.of(
                "message",
                "Password reset successfully. You can now log in."
        ));
    }

    @PostMapping("/register/request-otp")
    public ResponseEntity<Map<String, String>> requestOtp(
            @Valid @RequestBody RequestOtpRequest request) {

        emailOtpService.requestOtp(request.email());

        return ResponseEntity.ok(Map.of(
                "message", "Verification code sent. It expires in 5 minutes."
        ));
    }

    @PostMapping("/register/verify-otp")
    public ResponseEntity<Map<String, String>> verifyOtp(
            @Valid @RequestBody VerifyOtpRequest request) {

        String token = emailOtpService.verifyOtp(
                request.email(), request.otp()
        );

        return ResponseEntity.ok(Map.of(
                "message", "Email verified. Create your password to finish registration.",
                "verificationToken", token
        ));
    }

    @PostMapping("/register/complete")
    public ResponseEntity<Map<String, String>> completeRegistration(
            @Valid @RequestBody CompleteRegistrationRequest request) {

        emailOtpService.completeRegistration(
                request.email(),
                request.verificationToken(),
                request.password()
        );

        String email = request.email().trim().toLowerCase(Locale.ROOT);

        userRepository.findByEmail(email).ifPresent(user ->
                activityService.record(
                        user.getUserId(),
                        email,
                        "REGISTRATION_COMPLETED",
                        "Account registration completed successfully."
                )
        );

        return ResponseEntity.ok(Map.of(
                "message", "Registration completed successfully. You can now log in."
        ));
    }

    @PostMapping("/change-password")
    public ResponseEntity<Map<String, String>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication) {

        if (authentication == null
                || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in to change your password."
            );
        }

        String email = authentication.getName();

        UserAccount user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Account not found."
                ));

        emailOtpService.changePassword(
                user.getUserId(),
                request.currentPassword(),
                request.newPassword()
        );

        activityService.record(
                user.getUserId(),
                email,
                "PASSWORD_CHANGED",
                "Account password changed successfully."
        );

        return ResponseEntity.ok(Map.of(
                "message",
                "Password changed successfully."
        ));
    }

    @DeleteMapping("/delete-account")
    public ResponseEntity<Map<String, String>> deleteAccount(
            @Valid @RequestBody DeleteAccountRequest request,
            Authentication authentication,
            HttpServletRequest httpRequest) {

        if (authentication == null
                || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in to delete your account."
            );
        }

        accountDeletionService.deleteAccount(
                authentication.getName(),
                request.currentPassword()
        );

        SecurityContextHolder.clearContext();

        HttpSession session = httpRequest.getSession(false);
        if (session != null) {
            session.invalidate();
        }

        return ResponseEntity.ok(Map.of(
                "message",
                "Your DevPulse account has been permanently deleted."
        ));
    }
}
