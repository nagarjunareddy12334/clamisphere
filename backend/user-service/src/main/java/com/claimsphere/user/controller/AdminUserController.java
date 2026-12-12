package com.claimsphere.user.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class AdminUserController {

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;

    public AdminUserController(JdbcTemplate jdbcTemplate, PasswordEncoder passwordEncoder) {
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
    }

    public record CreateUserRequest(
            @NotBlank @Email String email,
            @NotBlank String password,
            @NotBlank String fullName,
            String phone,
            @NotBlank String role
    ) {}

    public record UpdateRolesRequest(List<String> roles) {}
    public record UpdateStatusRequest(boolean active) {}
    public record UpdateConfigRequest(@NotBlank String configValue, String description) {}

    @GetMapping("/users")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listUsers(@RequestParam(required = false) String role) {
        String sql = """
                SELECT u.id, u.email, u.full_name, u.phone, u.active, u.last_login_at, u.created_at,
                       COALESCE(array_agg(r.name) FILTER (WHERE r.name IS NOT NULL), '{}') AS roles
                FROM users u
                LEFT JOIN user_roles ur ON ur.user_id = u.id
                LEFT JOIN roles r ON r.id = ur.role_id
                GROUP BY u.id
                ORDER BY u.created_at DESC
                """;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql);
        if (role != null && !role.isBlank()) {
            rows = rows.stream()
                    .filter(r -> Arrays.asList((String[]) r.get("roles")).contains(role))
                    .toList();
        }
        return ResponseEntity.ok(ApiResponse.ok(rows));
    }

    @PostMapping("/users")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createUser(
            @Valid @RequestBody CreateUserRequest req,
            @AuthenticationPrincipal AuthenticatedUser actor
    ) {
        Integer existing = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE LOWER(email) = LOWER(?)", Integer.class, req.email());
        if (existing != null && existing > 0) {
            throw new BusinessValidationException("Email already exists");
        }
        Long roleId = jdbcTemplate.query("SELECT id FROM roles WHERE name = ?", rs -> rs.next() ? rs.getLong("id") : null, req.role());
        if (roleId == null) {
            throw new BusinessValidationException("Invalid role: " + req.role());
        }
        UUID userId = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO users (id, email, password_hash, full_name, phone, active, email_verified) VALUES (?, ?, ?, ?, ?, TRUE, TRUE)",
                userId, req.email().toLowerCase(), passwordEncoder.encode(req.password()), req.fullName(), req.phone()
        );
        jdbcTemplate.update("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", userId, roleId);
        recordAudit(actor, "CREATE_USER", "USER", userId.toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("User created", Map.of("id", userId, "email", req.email(), "role", req.role())));
    }

    @PatchMapping("/users/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> updateStatus(
            @PathVariable UUID id,
            @RequestBody UpdateStatusRequest req,
            @AuthenticationPrincipal AuthenticatedUser actor
    ) {
        int updated = jdbcTemplate.update("UPDATE users SET active = ?, updated_at = NOW() WHERE id = ?", req.active(), id);
        if (updated == 0) throw new ResourceNotFoundException("User not found");
        recordAudit(actor, req.active() ? "ACTIVATE_USER" : "DEACTIVATE_USER", "USER", id.toString());
        return ResponseEntity.ok(ApiResponse.ok("User status updated", null));
    }

    @PutMapping("/users/{id}/roles")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> updateRoles(
            @PathVariable UUID id,
            @RequestBody UpdateRolesRequest req,
            @AuthenticationPrincipal AuthenticatedUser actor
    ) {
        if (req.roles() == null || req.roles().isEmpty()) {
            throw new BusinessValidationException("At least one role is required");
        }
        jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", id);
        for (String roleName : req.roles()) {
            Long roleId = jdbcTemplate.query("SELECT id FROM roles WHERE name = ?", rs -> rs.next() ? rs.getLong("id") : null, roleName);
            if (roleId == null) throw new BusinessValidationException("Unknown role: " + roleName);
            jdbcTemplate.update("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)", id, roleId);
        }
        recordAudit(actor, "UPDATE_USER_ROLES", "USER", id.toString());
        return ResponseEntity.ok(ApiResponse.ok("Roles updated", null));
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listAuditLogs(
            @RequestParam(defaultValue = "100") int limit
    ) {
        List<Map<String, Object>> logs = jdbcTemplate.queryForList(
                "SELECT id, actor_user_id, actor_email, actor_role, service_name, action, resource_type, resource_id, details_json::text AS details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT ?",
                Math.min(limit, 500)
        );
        return ResponseEntity.ok(ApiResponse.ok(logs));
    }

    @GetMapping("/configs")
    @PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listConfigs() {
        return ResponseEntity.ok(ApiResponse.ok(
                jdbcTemplate.queryForList("SELECT config_key, config_value, description, updated_at FROM system_configurations ORDER BY config_key")
        ));
    }

    @PutMapping("/configs/{key}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> updateConfig(
            @PathVariable String key,
            @Valid @RequestBody UpdateConfigRequest req,
            @AuthenticationPrincipal AuthenticatedUser actor
    ) {
        jdbcTemplate.update(
                """
                INSERT INTO system_configurations (config_key, config_value, description, updated_by_user_id, updated_at)
                VALUES (?, ?, ?, ?, NOW())
                ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value,
                    description = COALESCE(EXCLUDED.description, system_configurations.description),
                    updated_by_user_id = EXCLUDED.updated_by_user_id,
                    updated_at = NOW()
                """,
                key, req.configValue(), req.description(), actor.userId()
        );
        recordAudit(actor, "UPDATE_CONFIG", "SYSTEM_CONFIG", key);
        return ResponseEntity.ok(ApiResponse.ok("Configuration updated", null));
    }

    @GetMapping("/admin/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAdminStats() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Long.class));
        stats.put("totalPatients", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM patients", Long.class));
        stats.put("totalHospitals", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM hospitals", Long.class));
        stats.put("totalClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims", Long.class));
        stats.put("pendingReviewClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE status IN ('SUBMITTED', 'AI_PROCESSING', 'UNDER_REVIEW', 'UNDER_INVESTIGATION')", Long.class));
        stats.put("approvedClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE status IN ('APPROVED', 'PAYMENT_PROCESSING', 'SETTLED')", Long.class));
        stats.put("rejectedClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE status = 'REJECTED'", Long.class));
        stats.put("flaggedDuplicates", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE duplicate_flagged = TRUE", Long.class));
        stats.put("highRiskClaims", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claims WHERE ai_risk_category IN ('HIGH', 'CRITICAL')", Long.class));
        stats.put("totalClaimedAmount", jdbcTemplate.queryForObject("SELECT COALESCE(SUM(claimed_amount), 0) FROM claims", java.math.BigDecimal.class));
        stats.put("totalSettledAmount", jdbcTemplate.queryForObject("SELECT COALESCE(SUM(net_settlement_amount), 0) FROM payments WHERE status = 'SETTLED'", java.math.BigDecimal.class));
        stats.put("avgAiRiskScore", jdbcTemplate.queryForObject("SELECT COALESCE(ROUND(AVG(risk_score), 2), 0) FROM ai_risk_assessments", java.math.BigDecimal.class));
        stats.put("avgAiLatencyMs", jdbcTemplate.queryForObject("SELECT COALESCE(ROUND(AVG(processing_time_ms), 0), 0) FROM ai_risk_assessments", java.math.BigDecimal.class));
        stats.put("claimsByStatus", jdbcTemplate.queryForList("SELECT status, COUNT(*) AS count FROM claims GROUP BY status ORDER BY count DESC"));
        return ResponseEntity.ok(ApiResponse.ok(stats));
    }

    private void recordAudit(AuthenticatedUser actor, String action, String resourceType, String resourceId) {
        jdbcTemplate.update(
                "INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, service_name, action, resource_type, resource_id) VALUES (?, ?, ?, 'user-service', ?, ?, ?)",
                actor.userId(), actor.email(), actor.roles().isEmpty() ? "USER" : actor.roles().get(0), action, resourceType, resourceId
        );
    }
}
