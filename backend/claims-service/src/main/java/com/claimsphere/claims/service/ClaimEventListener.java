package com.claimsphere.claims.service;

import com.claimsphere.common.event.ClaimLifecycleEvent;
import com.claimsphere.common.event.KafkaTopics;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class ClaimEventListener {

    private static final Logger log = LoggerFactory.getLogger(ClaimEventListener.class);
    private final JdbcTemplate jdbcTemplate;

    public ClaimEventListener(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @KafkaListener(topics = KafkaTopics.PAYMENT_SETTLED, groupId = "claims-service-group")
    public void onPaymentSettled(ClaimLifecycleEvent event) {
        log.info("Received PAYMENT_SETTLED event for claim {}", event.claimId());
        jdbcTemplate.update(
                "UPDATE claims SET status = 'SETTLED', updated_at = NOW() WHERE id = ?",
                event.claimId()
        );
        jdbcTemplate.update(
                "INSERT INTO claim_status_history (claim_id, from_status, to_status, change_reason) VALUES (?, 'APPROVED', 'SETTLED', ?)",
                event.claimId(), event.remarks()
        );
    }
}
