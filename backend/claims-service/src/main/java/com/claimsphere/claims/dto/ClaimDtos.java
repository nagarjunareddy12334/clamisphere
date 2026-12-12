package com.claimsphere.claims.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public final class ClaimDtos {

    public record SubmitClaimRequest(
            UUID patientId,
            UUID hospitalId,
            @NotNull UUID patientPolicyId,
            @NotNull Long categoryId,
            String hospitalNameText,
            String invoiceNumber,
            LocalDate admissionDate,
            LocalDate dischargeDate,
            @NotNull LocalDate serviceDate,
            String diagnosisCode,
            @NotBlank String diagnosisDescription,
            String treatmentSummary,
            @NotNull @DecimalMin("1.00") BigDecimal claimedAmount,
            String priority
    ) {}

    public record ReviewActionRequest(
            @NotBlank String action, // APPROVE, REJECT, REQUEST_CLARIFICATION, FORWARD_INVESTIGATION
            @NotBlank String remarks,
            BigDecimal approvedAmount
    ) {}

    public record ClarificationResponseRequest(
            @NotBlank String responseNotes
    ) {}
}
