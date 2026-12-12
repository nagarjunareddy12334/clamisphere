package com.claimsphere.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class AuthDtos {

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record PatientRegisterRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8) String password,
            @NotBlank String firstName,
            @NotBlank String lastName,
            @NotNull LocalDate dateOfBirth,
            String phone,
            String gender,
            String bloodGroup,
            String city,
            String state
    ) {}

    public record HospitalRegisterRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8) String password,
            @NotBlank String hospitalName,
            @NotBlank String registrationNumber,
            @NotBlank String taxId,
            @NotBlank String phone,
            @NotBlank String addressLine1,
            @NotBlank String city,
            @NotBlank String state,
            @NotBlank String postalCode
    ) {}

    public record AuthResponse(
            String token,
            String tokenType,
            long expiresInMs,
            UserSummary user
    ) {}

    public record UserSummary(
            UUID id,
            String email,
            String fullName,
            List<String> roles
    ) {}
}
