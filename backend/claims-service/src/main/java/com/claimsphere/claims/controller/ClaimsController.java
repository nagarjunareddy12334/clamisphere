package com.claimsphere.claims.controller;

import com.claimsphere.claims.dto.ClaimDtos.*;
import com.claimsphere.claims.service.ClaimLifecycleService;
import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/claims")
@Tag(name = "Claims Management", description = "Submit, track, review, and adjudicate healthcare claims")
public class ClaimsController {

    private final ClaimLifecycleService claimService;

    public ClaimsController(ClaimLifecycleService claimService) {
        this.claimService = claimService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'HOSPITAL', 'ADMIN')")
    @Operation(summary = "Submit a new healthcare insurance claim")
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitClaim(
            @Valid @RequestBody SubmitClaimRequest req,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Claim submitted successfully", claimService.submitClaim(req, user)));
    }

    @GetMapping
    @Operation(summary = "List claims filtered by user role and query parameters")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listClaims(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID hospitalId,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String riskCategory,
            @RequestParam(required = false) String search
    ) {
        return ResponseEntity.ok(ApiResponse.ok(claimService.listClaims(user, status, hospitalId, priority, riskCategory, search)));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get complete claim dossier including documents, OCR, duplicates, SHAP risk, and reviews")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getClaim(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.ok(ApiResponse.ok(claimService.getClaimDetail(id, user)));
    }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasAnyRole('REVIEWER', 'ADMIN')")
    @Operation(summary = "Human reviewer adjudication: approve, reject, request clarification, or forward")
    public ResponseEntity<ApiResponse<Map<String, Object>>> reviewClaim(
            @PathVariable UUID id,
            @Valid @RequestBody ReviewActionRequest req,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Claim review recorded", claimService.reviewClaim(id, req, user)));
    }

    @PostMapping("/{id}/clarify-response")
    @PreAuthorize("hasAnyRole('PATIENT', 'HOSPITAL')")
    @Operation(summary = "Respond to reviewer clarification request")
    public ResponseEntity<ApiResponse<Map<String, Object>>> respondClarification(
            @PathVariable UUID id,
            @Valid @RequestBody ClarificationResponseRequest req,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Clarification submitted", claimService.submitClarificationResponse(id, req, user)));
    }

    @PostMapping("/{id}/trigger-ai")
    @Operation(summary = "Trigger OCR, classification, duplicate detection, and ML risk assessment")
    public ResponseEntity<ApiResponse<Map<String, Object>>> triggerAi(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestHeader(value = "Authorization", required = false) String authorization
    ) {
        return ResponseEntity.ok(ApiResponse.ok("AI analysis completed", claimService.triggerAiAnalysis(id, user, authorization)));
    }
}
