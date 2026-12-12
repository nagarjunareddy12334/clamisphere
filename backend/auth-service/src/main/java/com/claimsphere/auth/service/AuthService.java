package com.claimsphere.auth.service;

import com.claimsphere.auth.dto.AuthDtos.*;
import com.claimsphere.auth.entity.Role;
import com.claimsphere.auth.entity.User;
import com.claimsphere.auth.repository.RoleRepository;
import com.claimsphere.auth.repository.UserRepository;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.UnauthorizedActionException;
import com.claimsphere.common.security.JwtTokenProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final JdbcTemplate jdbcTemplate;
    private final long jwtExpirationMs;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            JdbcTemplate jdbcTemplate,
            org.springframework.core.env.Environment env
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.jdbcTemplate = jdbcTemplate;
        this.jwtExpirationMs = Long.parseLong(env.getProperty("claimsphere.jwt.expiration-ms", "86400000"));
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email())
                .orElseThrow(() -> new UnauthorizedActionException("Invalid email or password"));

        if (!user.isActive()) {
            throw new UnauthorizedActionException("Account is deactivated. Contact administrator.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedActionException("Invalid email or password");
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        List<String> roles = user.getRoles().stream().map(Role::getName).sorted().toList();
        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getFullName(), roles);

        recordAudit(user.getId(), user.getEmail(), roles.isEmpty() ? "USER" : roles.get(0), "USER_LOGIN", "USER", user.getId().toString());
        return new AuthResponse(token, "Bearer", jwtExpirationMs, new UserSummary(user.getId(), user.getEmail(), user.getFullName(), roles));
    }

    @Transactional
    public AuthResponse registerPatient(PatientRegisterRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.email())) {
            throw new BusinessValidationException("Email already registered: " + request.email());
        }
        Role patientRole = roleRepository.findByName("ROLE_PATIENT")
                .orElseThrow(() -> new BusinessValidationException("ROLE_PATIENT is not configured"));

        User user = new User();
        user.setEmail(request.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName((request.firstName() + " " + request.lastName()).trim());
        user.setPhone(request.phone());
        user.setActive(true);
        user.setEmailVerified(true);
        user.setRoles(Set.of(patientRole));
        user = userRepository.save(user);

        UUID patientId = UUID.randomUUID();
        String mrn = "MRN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
                """
                INSERT INTO patients (id, user_id, medical_record_number, first_name, last_name, date_of_birth, gender, blood_group, city, state)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                patientId, user.getId(), mrn, request.firstName(), request.lastName(),
                java.sql.Date.valueOf(request.dateOfBirth()),
                request.gender(), request.bloodGroup(), request.city(), request.state()
        );

        recordAudit(user.getId(), user.getEmail(), "ROLE_PATIENT", "PATIENT_REGISTERED", "PATIENT", patientId.toString());

        List<String> roles = List.of("ROLE_PATIENT");
        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getFullName(), roles);
        return new AuthResponse(token, "Bearer", jwtExpirationMs, new UserSummary(user.getId(), user.getEmail(), user.getFullName(), roles));
    }

    @Transactional
    public AuthResponse registerHospital(HospitalRegisterRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.email())) {
            throw new BusinessValidationException("Email already registered: " + request.email());
        }
        Role hospitalRole = roleRepository.findByName("ROLE_HOSPITAL")
                .orElseThrow(() -> new BusinessValidationException("ROLE_HOSPITAL is not configured"));

        User user = new User();
        user.setEmail(request.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.hospitalName().trim());
        user.setPhone(request.phone());
        user.setActive(true);
        user.setEmailVerified(true);
        user.setRoles(Set.of(hospitalRole));
        user = userRepository.save(user);

        UUID hospitalId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO hospitals (id, user_id, registration_number, name, tax_id, email, phone, address_line1, city, state, postal_code, network_tier, verified)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN_NETWORK', FALSE)
                """,
                hospitalId, user.getId(), request.registrationNumber(), request.hospitalName(),
                request.taxId(), user.getEmail(), request.phone(), request.addressLine1(),
                request.city(), request.state(), request.postalCode()
        );

        recordAudit(user.getId(), user.getEmail(), "ROLE_HOSPITAL", "HOSPITAL_REGISTERED", "HOSPITAL", hospitalId.toString());

        List<String> roles = List.of("ROLE_HOSPITAL");
        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getFullName(), roles);
        return new AuthResponse(token, "Bearer", jwtExpirationMs, new UserSummary(user.getId(), user.getEmail(), user.getFullName(), roles));
    }

    private void recordAudit(UUID userId, String email, String role, String action, String resourceType, String resourceId) {
        jdbcTemplate.update(
                """
                INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, service_name, action, resource_type, resource_id)
                VALUES (?, ?, ?, 'auth-service', ?, ?, ?)
                """,
                userId, email, role, action, resourceType, resourceId
        );
    }
}
