package com.claimsphere.hospital.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/v1/hospitals")
public class HospitalController {

    private final JdbcTemplate jdbcTemplate;

    public HospitalController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record UpdateHospitalRequest(
            @NotBlank String name,
            @NotBlank String phone,
            @NotBlank String addressLine1,
            @NotBlank String city,
            @NotBlank String state,
            @NotBlank String postalCode
    ) {}

    public record VerifyHospitalRequest(boolean verified, String networkTier) {}

    @GetMapping("/me")
    @PreAuthorize("hasRole('HOSPITAL')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMyHospital(@AuthenticationPrincipal AuthenticatedUser user) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM hospitals WHERE user_id = ?", user.userId());
        if (rows.isEmpty()) throw new ResourceNotFoundException("Hospital profile not found");
        Map<String, Object> hospital = new LinkedHashMap<>(rows.get(0));
        UUID hospitalId = (UUID) hospital.get("id");

        hospital.put("totalClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE hospital_id = ?", Long.class, hospitalId));
        hospital.put("clarificationsNeeded", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE hospital_id = ? AND status = 'CLARIFICATION_REQUESTED'", Long.class, hospitalId));
        hospital.put("settledAmount", jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(p.net_settlement_amount), 0) FROM payments p JOIN claims c ON c.id = p.claim_id WHERE c.hospital_id = ? AND p.status = 'SETTLED'",
                BigDecimal.class, hospitalId));
        return ResponseEntity.ok(ApiResponse.ok(hospital));
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('HOSPITAL')")
    public ResponseEntity<ApiResponse<Void>> updateMyHospital(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody UpdateHospitalRequest req
    ) {
        int updated = jdbcTemplate.update(
                "UPDATE hospitals SET name = ?, phone = ?, address_line1 = ?, city = ?, state = ?, postal_code = ?, updated_at = NOW() WHERE user_id = ?",
                req.name(), req.phone(), req.addressLine1(), req.city(), req.state(), req.postalCode(), user.userId()
        );
        if (updated == 0) throw new ResourceNotFoundException("Hospital profile not found");
        return ResponseEntity.ok(ApiResponse.ok("Hospital updated", null));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listHospitals() {
        return ResponseEntity.ok(ApiResponse.ok(
                jdbcTemplate.queryForList("SELECT * FROM hospitals ORDER BY name ASC")
        ));
    }

    @PatchMapping("/{id}/verify")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> verifyHospital(@PathVariable UUID id, @RequestBody VerifyHospitalRequest req) {
        int updated = jdbcTemplate.update(
                "UPDATE hospitals SET verified = ?, network_tier = COALESCE(?, network_tier), updated_at = NOW() WHERE id = ?",
                req.verified(), req.networkTier(), id
        );
        if (updated == 0) throw new ResourceNotFoundException("Hospital not found");
        return ResponseEntity.ok(ApiResponse.ok("Hospital verification updated", null));
    }
}
