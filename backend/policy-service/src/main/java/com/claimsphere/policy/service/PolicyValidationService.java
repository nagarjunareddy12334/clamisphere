package com.claimsphere.policy.service;

import com.claimsphere.common.exception.ResourceNotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@Service
public class PolicyValidationService {

    private final JdbcTemplate jdbcTemplate;

    public PolicyValidationService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record ValidationRequest(
            UUID patientPolicyId,
            Long categoryId,
            BigDecimal claimedAmount,
            LocalDate serviceDate
    ) {}

    public record ValidationResult(
            boolean valid,
            String status,
            BigDecimal remainingAnnualLimit,
            BigDecimal maxPerClaimLimit,
            List<String> notes
    ) {}

    public ValidationResult validateClaimAgainstPolicy(ValidationRequest req) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT pp.id, pp.policy_number, pp.start_date, pp.end_date, pp.utilized_amount, pp.status,
                       ip.id AS policy_id, ip.annual_coverage_limit, ip.waiting_period_days, ip.active
                FROM patient_policies pp
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE pp.id = ?
                """, req.patientPolicyId());

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Patient policy enrollment not found");
        }
        Map<String, Object> pol = rows.get(0);
        List<String> notes = new ArrayList<>();
        boolean valid = true;

        String status = String.valueOf(pol.get("status"));
        boolean active = Boolean.TRUE.equals(pol.get("active"));
        if (!"ACTIVE".equalsIgnoreCase(status) || !active) {
            valid = false;
            notes.add("Policy is not active (status=" + status + ")");
        }

        LocalDate start = ((java.sql.Date) pol.get("start_date")).toLocalDate();
        LocalDate end = ((java.sql.Date) pol.get("end_date")).toLocalDate();
        if (req.serviceDate().isBefore(start) || req.serviceDate().isAfter(end)) {
            valid = false;
            notes.add("Service date " + req.serviceDate() + " is outside policy validity (" + start + " to " + end + ")");
        }

        int waitingDays = ((Number) pol.get("waiting_period_days")).intValue();
        if (req.serviceDate().isBefore(start.plusDays(waitingDays))) {
            valid = false;
            notes.add("Service date falls within policy waiting period (" + waitingDays + " days)");
        }

        BigDecimal annualLimit = (BigDecimal) pol.get("annual_coverage_limit");
        BigDecimal utilized = (BigDecimal) pol.get("utilized_amount");
        BigDecimal remaining = annualLimit.subtract(utilized);
        if (req.claimedAmount().compareTo(remaining) > 0) {
            valid = false;
            notes.add("Claimed amount $" + req.claimedAmount() + " exceeds remaining annual limit $" + remaining);
        }

        UUID policyId = (UUID) pol.get("policy_id");
        List<Map<String, Object>> covRows = jdbcTemplate.queryForList(
                "SELECT max_limit_per_claim, requires_pre_auth FROM policy_coverage WHERE policy_id = ? AND category_id = ?",
                policyId, req.categoryId());

        BigDecimal perClaimLimit = annualLimit;
        if (covRows.isEmpty()) {
            notes.add("No category-specific sub-limit found; falling back to policy annual limit.");
        } else {
            perClaimLimit = (BigDecimal) covRows.get(0).get("max_limit_per_claim");
            if (req.claimedAmount().compareTo(perClaimLimit) > 0) {
                valid = false;
                notes.add("Claimed amount $" + req.claimedAmount() + " exceeds category per-claim limit $" + perClaimLimit);
            }
            if (Boolean.TRUE.equals(covRows.get(0).get("requires_pre_auth"))) {
                notes.add("Category requires pre-authorization verification by reviewer.");
            }
        }

        if (valid && notes.isEmpty()) {
            notes.add("Policy " + pol.get("policy_number") + " valid; coverage and limits verified.");
        }
        return new ValidationResult(valid, status, remaining, perClaimLimit, notes);
    }
}
