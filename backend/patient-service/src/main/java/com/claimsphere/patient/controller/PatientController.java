package com.claimsphere.patient.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/patients")
public class PatientController {

    private final JdbcTemplate jdbcTemplate;

    public PatientController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record UpdatePatientRequest(
            @NotBlank String firstName,
            @NotBlank String lastName,
            String gender,
            String bloodGroup,
            String addressLine1,
            String city,
            String state,
            String postalCode,
            String emergencyContactName,
            String emergencyContactPhone
    ) {}

    public record CreatePatientRequest(
            @NotBlank String firstName,
            @NotBlank String lastName,
            @NotNull LocalDate dateOfBirth,
            String gender,
            String bloodGroup,
            String addressLine1,
            String city,
            String state,
            String postalCode,
            String emergencyContactName,
            String emergencyContactPhone
    ) {}

    @GetMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMyProfile(@AuthenticationPrincipal AuthenticatedUser user) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT p.*, u.email, u.phone
                FROM patients p
                JOIN users u ON u.id = p.user_id
                WHERE p.user_id = ?
                """, user.userId());
        if (rows.isEmpty()) throw new ResourceNotFoundException("Patient profile not found");
        Map<String, Object> profile = new LinkedHashMap<>(rows.get(0));
        profile.put("enrolledPolicies", fetchPatientPolicies((UUID) profile.get("id")));
        return ResponseEntity.ok(ApiResponse.ok(profile));
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<ApiResponse<Void>> updateMyProfile(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody UpdatePatientRequest req
    ) {
        int updated = jdbcTemplate.update(
                """
                UPDATE patients SET first_name = ?, last_name = ?, gender = ?, blood_group = ?,
                    address_line1 = ?, city = ?, state = ?, postal_code = ?,
                    emergency_contact_name = ?, emergency_contact_phone = ?, updated_at = NOW()
                WHERE user_id = ?
                """,
                req.firstName(), req.lastName(), req.gender(), req.bloodGroup(),
                req.addressLine1(), req.city(), req.state(), req.postalCode(),
                req.emergencyContactName(), req.emergencyContactPhone(), user.userId()
        );
        if (updated == 0) throw new ResourceNotFoundException("Patient profile not found");
        jdbcTemplate.update("UPDATE users SET full_name = ?, updated_at = NOW() WHERE id = ?",
                req.firstName() + " " + req.lastName(), user.userId());
        return ResponseEntity.ok(ApiResponse.ok("Patient profile updated", null));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('HOSPITAL', 'REVIEWER', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listPatients(@RequestParam(required = false) String search) {
        String baseSql = """
                SELECT p.*, u.email, u.phone
                FROM patients p
                LEFT JOIN users u ON u.id = p.user_id
                ORDER BY p.created_at DESC
                """;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(baseSql);
        if (search != null && !search.isBlank()) {
            String q = search.toLowerCase();
            rows = rows.stream().filter(r ->
                    String.valueOf(r.get("first_name")).toLowerCase().contains(q)
                    || String.valueOf(r.get("last_name")).toLowerCase().contains(q)
                    || String.valueOf(r.get("medical_record_number")).toLowerCase().contains(q)
            ).toList();
        }
        return ResponseEntity.ok(ApiResponse.ok(rows));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('HOSPITAL', 'REVIEWER', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getPatientById(@PathVariable UUID id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT p.*, u.email, u.phone FROM patients p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?", id);
        if (rows.isEmpty()) throw new ResourceNotFoundException("Patient not found");
        Map<String, Object> profile = new LinkedHashMap<>(rows.get(0));
        profile.put("enrolledPolicies", fetchPatientPolicies(id));
        return ResponseEntity.ok(ApiResponse.ok(profile));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('HOSPITAL', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createPatient(@Valid @RequestBody CreatePatientRequest req) {
        UUID id = UUID.randomUUID();
        String mrn = "MRN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
                """
                INSERT INTO patients (id, medical_record_number, first_name, last_name, date_of_birth, gender, blood_group,
                    address_line1, city, state, postal_code, emergency_contact_name, emergency_contact_phone)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, mrn, req.firstName(), req.lastName(), java.sql.Date.valueOf(req.dateOfBirth()),
                req.gender(), req.bloodGroup(), req.addressLine1(), req.city(), req.state(),
                req.postalCode(), req.emergencyContactName(), req.emergencyContactPhone()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Patient created", Map.of("id", id, "medicalRecordNumber", mrn)));
    }

    private List<Map<String, Object>> fetchPatientPolicies(UUID patientId) {
        return jdbcTemplate.queryForList(
                """
                SELECT pp.id, pp.policy_number, pp.start_date, pp.end_date, pp.utilized_amount, pp.status,
                       ip.id AS policy_id, ip.policy_code, ip.name AS policy_name, ip.plan_type,
                       ip.annual_coverage_limit, ip.deductible_amount, ip.co_pay_percentage
                FROM patient_policies pp
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE pp.patient_id = ?
                ORDER BY pp.created_at DESC
                """, patientId);
    }
}
