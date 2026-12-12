package com.claimsphere.policy.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.AuthenticatedUser;
import com.claimsphere.policy.service.PolicyValidationService;
import com.claimsphere.policy.service.PolicyValidationService.ValidationRequest;
import com.claimsphere.policy.service.PolicyValidationService.ValidationResult;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class PolicyController {

    private final JdbcTemplate jdbcTemplate;
    private final PolicyValidationService validationService;

    public PolicyController(JdbcTemplate jdbcTemplate, PolicyValidationService validationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.validationService = validationService;
    }

    public record CreatePolicyRequest(
            @NotBlank String policyCode,
            @NotBlank String name,
            @NotBlank String planType,
            String description,
            @NotNull @DecimalMin("100.00") BigDecimal annualCoverageLimit,
            @NotNull BigDecimal deductibleAmount,
            @NotNull BigDecimal coPayPercentage,
            int waitingPeriodDays,
            @NotNull BigDecimal monthlyPremium
    ) {}

    public record CreateCategoryRequest(@NotBlank String code, @NotBlank String name, String description, @NotNull BigDecimal defaultCoPayPercent) {}
    public record EnrollRequest(@NotNull UUID policyId, UUID patientId) {}
    public record CoverageRuleRequest(@NotNull Long categoryId, @NotNull BigDecimal maxLimitPerClaim, @NotNull BigDecimal annualSubLimit, BigDecimal coPayOverride, boolean requiresPreAuth) {}

    @GetMapping("/policies")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listPolicies() {
        List<Map<String, Object>> policies = jdbcTemplate.queryForList("SELECT * FROM insurance_policies ORDER BY created_at DESC");
        for (Map<String, Object> p : policies) {
            p.put("coverages", jdbcTemplate.queryForList(
                    """
                    SELECT pc.*, cc.code AS category_code, cc.name AS category_name
                    FROM policy_coverage pc JOIN claim_categories cc ON cc.id = pc.category_id
                    WHERE pc.policy_id = ?
                    """, p.get("id")));
        }
        return ResponseEntity.ok(ApiResponse.ok(policies));
    }

    @PostMapping("/policies")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createPolicy(@Valid @RequestBody CreatePolicyRequest req) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO insurance_policies (id, policy_code, name, plan_type, description, annual_coverage_limit, deductible_amount, co_pay_percentage, waiting_period_days, monthly_premium, active)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                """,
                id, req.policyCode(), req.name(), req.planType(), req.description(),
                req.annualCoverageLimit(), req.deductibleAmount(), req.coPayPercentage(),
                req.waitingPeriodDays(), req.monthlyPremium()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Policy created", Map.of("id", id, "policyCode", req.policyCode())));
    }

    @PutMapping("/policies/{id}/coverage")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> upsertCoverage(@PathVariable UUID id, @Valid @RequestBody CoverageRuleRequest req) {
        jdbcTemplate.update(
                """
                INSERT INTO policy_coverage (policy_id, category_id, max_limit_per_claim, annual_sub_limit, co_pay_override, requires_pre_auth)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT (policy_id, category_id) DO UPDATE SET
                    max_limit_per_claim = EXCLUDED.max_limit_per_claim,
                    annual_sub_limit = EXCLUDED.annual_sub_limit,
                    co_pay_override = EXCLUDED.co_pay_override,
                    requires_pre_auth = EXCLUDED.requires_pre_auth
                """,
                id, req.categoryId(), req.maxLimitPerClaim(), req.annualSubLimit(), req.coPayOverride(), req.requiresPreAuth()
        );
        return ResponseEntity.ok(ApiResponse.ok("Coverage rule saved", null));
    }

    @GetMapping("/policies/my")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getMyPolicies(@AuthenticationPrincipal AuthenticatedUser user) {
        List<Map<String, Object>> policies = jdbcTemplate.queryForList(
                """
                SELECT pp.*, ip.policy_code, ip.name AS policy_name, ip.plan_type, ip.description,
                       ip.annual_coverage_limit, ip.deductible_amount, ip.co_pay_percentage, ip.waiting_period_days
                FROM patient_policies pp
                JOIN patients p ON p.id = pp.patient_id
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE p.user_id = ?
                ORDER BY pp.created_at DESC
                """, user.userId());
        return ResponseEntity.ok(ApiResponse.ok(policies));
    }

    @GetMapping("/policies/patient/{patientId}")
    @PreAuthorize("hasAnyRole('HOSPITAL', 'REVIEWER', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getPatientPolicies(@PathVariable UUID patientId) {
        List<Map<String, Object>> policies = jdbcTemplate.queryForList(
                """
                SELECT pp.*, ip.policy_code, ip.name AS policy_name, ip.plan_type,
                       ip.annual_coverage_limit, ip.deductible_amount, ip.co_pay_percentage
                FROM patient_policies pp
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE pp.patient_id = ?
                ORDER BY pp.created_at DESC
                """, patientId);
        return ResponseEntity.ok(ApiResponse.ok(policies));
    }

    @PostMapping("/policies/enroll")
    @PreAuthorize("hasAnyRole('PATIENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> enroll(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody EnrollRequest req
    ) {
        UUID patientId = req.patientId();
        if (patientId == null) {
            patientId = jdbcTemplate.query("SELECT id FROM patients WHERE user_id = ?",
                    rs -> rs.next() ? (UUID) rs.getObject("id") : null, user.userId());
        }
        if (patientId == null) throw new ResourceNotFoundException("Patient record not found");

        UUID enrollmentId = UUID.randomUUID();
        String policyNumber = "POL-CS-" + LocalDate.now().getYear() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        LocalDate start = LocalDate.now();
        LocalDate end = start.plusYears(1);
        jdbcTemplate.update(
                """
                INSERT INTO patient_policies (id, patient_id, policy_id, policy_number, start_date, end_date, utilized_amount, status)
                VALUES (?, ?, ?, ?, ?, ?, 0.00, 'ACTIVE')
                """,
                enrollmentId, patientId, req.policyId(), policyNumber, java.sql.Date.valueOf(start), java.sql.Date.valueOf(end)
        );
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Enrolled in policy", Map.of("id", enrollmentId, "policyNumber", policyNumber)));
    }

    @PostMapping("/policies/validate")
    public ResponseEntity<ApiResponse<ValidationResult>> validatePolicy(@Valid @RequestBody ValidationRequest req) {
        return ResponseEntity.ok(ApiResponse.ok(validationService.validateClaimAgainstPolicy(req)));
    }

    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listCategories() {
        return ResponseEntity.ok(ApiResponse.ok(
                jdbcTemplate.queryForList("SELECT * FROM claim_categories ORDER BY name ASC")
        ));
    }

    @PostMapping("/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createCategory(@Valid @RequestBody CreateCategoryRequest req) {
        Integer exists = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM claim_categories WHERE code = ?", Integer.class, req.code());
        if (exists != null && exists > 0) throw new BusinessValidationException("Category code already exists");
        jdbcTemplate.update(
                "INSERT INTO claim_categories (code, name, description, default_co_pay_percent, active) VALUES (?, ?, ?, ?, TRUE)",
                req.code().toUpperCase(), req.name(), req.description(), req.defaultCoPayPercent()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Category created", Map.of("code", req.code().toUpperCase())));
    }
}
