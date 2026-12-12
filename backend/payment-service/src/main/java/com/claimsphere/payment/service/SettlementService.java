package com.claimsphere.payment.service;

import com.claimsphere.common.event.ClaimLifecycleEvent;
import com.claimsphere.common.event.KafkaTopics;
import com.claimsphere.common.exception.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

@Service
public class SettlementService {

    private static final Logger log = LoggerFactory.getLogger(SettlementService.class);

    private final JdbcTemplate jdbcTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    public SettlementService(JdbcTemplate jdbcTemplate, KafkaTemplate<String, Object> kafkaTemplate) {
        this.jdbcTemplate = jdbcTemplate;
        this.kafkaTemplate = kafkaTemplate;
    }

    public record PayoutBreakdown(BigDecimal deductible, BigDecimal coPay, BigDecimal netSettlement) {}

    public PayoutBreakdown calculatePayout(BigDecimal approvedAmount, BigDecimal deductible, BigDecimal coPayPercent) {
        BigDecimal afterDeductible = approvedAmount.subtract(deductible).max(BigDecimal.ZERO);
        BigDecimal coPay = afterDeductible.multiply(coPayPercent)
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal net = afterDeductible.subtract(coPay).max(BigDecimal.ZERO);
        return new PayoutBreakdown(deductible.min(approvedAmount), coPay, net);
    }

    @KafkaListener(topics = KafkaTopics.CLAIM_REVIEWED, groupId = "payment-service-group")
    @Transactional
    public void onClaimReviewed(ClaimLifecycleEvent event) {
        if (!"APPROVED".equalsIgnoreCase(event.newStatus())) {
            return;
        }
        log.info("Initiating automated settlement for approved claim {}", event.claimNumber());
        initiateOrSettleForClaim(event.claimId(), true);
    }

    @Transactional
    public Map<String, Object> initiateOrSettleForClaim(UUID claimId, boolean autoSettle) {
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT * FROM payments WHERE claim_id = ?", claimId);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }

        List<Map<String, Object>> claimRows = jdbcTemplate.queryForList(
                """
                SELECT c.id, c.claim_number, c.patient_id, c.hospital_id, c.claimed_amount,
                       COALESCE(c.approved_amount, c.claimed_amount) AS approved_amount,
                       ip.deductible_amount, ip.co_pay_percentage,
                       p.user_id AS patient_user_id, h.user_id AS hospital_user_id
                FROM claims c
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                JOIN patient_policies pp ON pp.id = c.patient_policy_id
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE c.id = ?
                """, claimId);
        if (claimRows.isEmpty()) throw new ResourceNotFoundException("Claim not found for payment: " + claimId);

        Map<String, Object> c = claimRows.get(0);
        BigDecimal approved = (BigDecimal) c.get("approved_amount");
        BigDecimal deductible = (BigDecimal) c.get("deductible_amount");
        BigDecimal coPayPct = (BigDecimal) c.get("co_pay_percentage");
        PayoutBreakdown breakdown = calculatePayout(approved, deductible, coPayPct);

        UUID paymentId = UUID.randomUUID();
        String ref = "PAY-CS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        UUID hospitalId = (UUID) c.get("hospital_id");
        String payeeType = hospitalId != null ? "HOSPITAL" : "PATIENT";
        UUID payeeId = hospitalId != null ? hospitalId : (UUID) c.get("patient_id");
        String status = autoSettle ? "SETTLED" : "PROCESSING";

        jdbcTemplate.update(
                """
                INSERT INTO payments (
                    id, claim_id, payment_reference, payee_type, payee_id, approved_amount,
                    deductible_applied, co_pay_applied, net_settlement_amount, payment_method, status, settled_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACH_TRANSFER', ?, ?)
                """,
                paymentId, claimId, ref, payeeType, payeeId, approved,
                breakdown.deductible(), breakdown.coPay(), breakdown.netSettlement(),
                status, autoSettle ? java.sql.Timestamp.from(Instant.now()) : null
        );

        if (autoSettle) {
            jdbcTemplate.update("UPDATE claims SET status = 'SETTLED', updated_at = NOW() WHERE id = ?", claimId);
            ClaimLifecycleEvent settledEvent = new ClaimLifecycleEvent(
                    UUID.randomUUID(), "PAYMENT_SETTLED", claimId, String.valueOf(c.get("claim_number")),
                    (UUID) c.get("patient_id"), (UUID) c.get("patient_user_id"),
                    hospitalId, (UUID) c.get("hospital_user_id"), null,
                    "APPROVED", "SETTLED", (BigDecimal) c.get("claimed_amount"),
                    breakdown.netSettlement(), "Payment settled via " + ref, Map.of("paymentReference", ref), Instant.now()
            );
            try {
                kafkaTemplate.send(KafkaTopics.PAYMENT_SETTLED, claimId.toString(), settledEvent);
            } catch (Exception ex) {
                log.warn("Failed to publish PAYMENT_SETTLED: {}", ex.getMessage());
            }
        }

        return jdbcTemplate.queryForMap("SELECT * FROM payments WHERE id = ?", paymentId);
    }
}
