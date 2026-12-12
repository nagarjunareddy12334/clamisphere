package com.claimsphere.auth.controller;

import com.claimsphere.auth.dto.AuthDtos.*;
import com.claimsphere.auth.service.AuthService;
import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Login, registration, and JWT session endpoints")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate user and issue JWT token")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(ApiResponse.ok("Login successful", authService.login(request)));
    }

    @PostMapping("/register/patient")
    @Operation(summary = "Register a new patient account")
    public ResponseEntity<ApiResponse<AuthResponse>> registerPatient(@Valid @RequestBody PatientRegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Patient registered successfully", authService.registerPatient(request)));
    }

    @PostMapping("/register/hospital")
    @Operation(summary = "Register a new hospital provider account")
    public ResponseEntity<ApiResponse<AuthResponse>> registerHospital(@Valid @RequestBody HospitalRegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Hospital registered successfully", authService.registerHospital(request)));
    }

    @GetMapping("/me")
    @Operation(summary = "Get current authenticated user claims")
    public ResponseEntity<ApiResponse<UserSummary>> me(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(ApiResponse.ok(new UserSummary(user.userId(), user.email(), user.fullName(), user.roles())));
    }
}
