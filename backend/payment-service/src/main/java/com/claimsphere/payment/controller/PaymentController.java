package com.claimsphere.payment.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.AuthenticatedUser;
import com.claimsphere.payment.service.SettlementService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final JdbcTemplate jdbcTemplate;
    private final SettlementService settlementService;

    public PaymentController(JdbcTemplate jdbcTemplate, SettlementService settlementService) {
        this.jdbcTemplate = jdbcTemplate;
        this.settlementService = settlementService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listPayments(@AuthenticationPrincipal AuthenticatedUser user) {
        if (user.hasRole("ROLE_ADMIN") || user.hasRole("ROLE_REVIEWER")) {
            return ResponseEntity.ok(ApiResponse.ok(jdbcTemplate.queryForList(
                    """
                    SELECT pay.*, c.claim_number, p.first_name || ' ' || p.last_name AS patient_name
                    FROM payments pay
                    JOIN claims c ON c.id = pay.claim_id
                    JOIN patients p ON p.id = c.patient_id
                    ORDER BY pay.initiated_at DESC
                    """)));
        }
        return ResponseEntity.ok(ApiResponse.ok(jdbcTemplate.queryForList(
                """
                SELECT pay.*, c.claim_number
                FROM payments pay
                JOIN claims c ON c.id = pay.claim_id
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                WHERE p.user_id = ? OR h.user_id = ?
                ORDER BY pay.initiated_at DESC
                """, user.userId(), user.userId())));
    }

    @GetMapping("/claim/{claimId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getByClaim(@PathVariable UUID claimId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM payments WHERE claim_id = ?", claimId);
        if (rows.isEmpty()) throw new ResourceNotFoundException("No payment record found for claim");
        return ResponseEntity.ok(ApiResponse.ok(rows.get(0)));
    }

    @PostMapping("/claim/{claimId}/settle")
    @PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> settleClaim(@PathVariable UUID claimId) {
        return ResponseEntity.ok(ApiResponse.ok("Payment settled", settlementService.initiateOrSettleForClaim(claimId, true)));
    }
}
