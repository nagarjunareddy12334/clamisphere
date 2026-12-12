package com.claimsphere.policy.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PolicyValidationServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @InjectMocks
    private PolicyValidationService validationService;

    @Test
    void validatesActivePolicyWithinLimits() {
        UUID patientPolicyId = UUID.randomUUID();
        UUID policyId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("FROM patient_policies"), eq(patientPolicyId)))
                .thenReturn(List.of(Map.of(
                        "id", patientPolicyId,
                        "policy_number", "POL-CS-2026-001",
                        "start_date", Date.valueOf(LocalDate.of(2026, 1, 1)),
                        "end_date", Date.valueOf(LocalDate.of(2026, 12, 31)),
                        "utilized_amount", new BigDecimal("5000.00"),
                        "status", "ACTIVE",
                        "policy_id", policyId,
                        "annual_coverage_limit", new BigDecimal("250000.00"),
                        "waiting_period_days", 30,
                        "active", true
                )));

        when(jdbcTemplate.queryForList(contains("FROM policy_coverage"), eq(policyId), eq(1L)))
                .thenReturn(List.of(Map.of(
                        "max_limit_per_claim", new BigDecimal("150000.00"),
                        "requires_pre_auth", false
                )));

        var result = validationService.validateClaimAgainstPolicy(
                new PolicyValidationService.ValidationRequest(patientPolicyId, 1L, new BigDecimal("12000.00"), LocalDate.of(2026, 6, 15))
        );

        assertTrue(result.valid());
        assertEquals(new BigDecimal("245000.00"), result.remainingAnnualLimit());
    }

    @Test
    void rejectsClaimExceedingPerClaimLimit() {
        UUID patientPolicyId = UUID.randomUUID();
        UUID policyId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("FROM patient_policies"), eq(patientPolicyId)))
                .thenReturn(List.of(Map.of(
                        "id", patientPolicyId,
                        "policy_number", "POL-CS-2026-001",
                        "start_date", Date.valueOf(LocalDate.of(2026, 1, 1)),
                        "end_date", Date.valueOf(LocalDate.of(2026, 12, 31)),
                        "utilized_amount", BigDecimal.ZERO,
                        "status", "ACTIVE",
                        "policy_id", policyId,
                        "annual_coverage_limit", new BigDecimal("250000.00"),
                        "waiting_period_days", 0,
                        "active", true
                )));

        when(jdbcTemplate.queryForList(contains("FROM policy_coverage"), eq(policyId), eq(1L)))
                .thenReturn(List.of(Map.of(
                        "max_limit_per_claim", new BigDecimal("10000.00"),
                        "requires_pre_auth", false
                )));

        var result = validationService.validateClaimAgainstPolicy(
                new PolicyValidationService.ValidationRequest(patientPolicyId, 1L, new BigDecimal("25000.00"), LocalDate.of(2026, 6, 15))
        );

        assertFalse(result.valid());
        assertTrue(result.notes().stream().anyMatch(n -> n.contains("exceeds category per-claim limit")));
    }
}
