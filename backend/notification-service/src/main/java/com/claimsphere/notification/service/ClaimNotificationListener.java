package com.claimsphere.notification.service;

import com.claimsphere.common.event.ClaimLifecycleEvent;
import com.claimsphere.common.event.KafkaTopics;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class ClaimNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(ClaimNotificationListener.class);
    private final JdbcTemplate jdbcTemplate;

    public ClaimNotificationListener(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @KafkaListener(
            topics = {KafkaTopics.CLAIM_SUBMITTED, KafkaTopics.CLAIM_AI_COMPLETED, KafkaTopics.CLAIM_REVIEWED, KafkaTopics.PAYMENT_SETTLED},
            groupId = "notification-service-group"
    )
    public void handleClaimEvent(ClaimLifecycleEvent event) {
        log.info("Creating notifications for event {} on claim {}", event.eventType(), event.claimNumber());
        String title = buildTitle(event);
        String message = buildMessage(event);

        if (event.patientUserId() != null) {
            insertNotification(event.patientUserId(), event.claimId(), title, message, event.eventType());
        }
        if (event.hospitalUserId() != null && !event.hospitalUserId().equals(event.patientUserId())) {
            insertNotification(event.hospitalUserId(), event.claimId(), title, message, event.eventType());
        }
    }

    private void insertNotification(UUID userId, UUID claimId, String title, String message, String type) {
        jdbcTemplate.update(
                "INSERT INTO notifications (recipient_user_id, claim_id, title, message, notification_type) VALUES (?, ?, ?, ?, ?)",
                userId, claimId, title, message, type
        );
    }

    private String buildTitle(ClaimLifecycleEvent e) {
        return switch (e.eventType()) {
            case "CLAIM_SUBMITTED" -> "Claim Submitted: " + e.claimNumber();
            case "AI_ANALYSIS_COMPLETED" -> "AI Pre-Check Complete: " + e.claimNumber();
            case "CLAIM_APPROVE" -> "Claim Approved: " + e.claimNumber();
            case "CLAIM_REJECT" -> "Claim Rejected: " + e.claimNumber();
            case "CLAIM_REQUEST_CLARIFICATION" -> "Clarification Requested: " + e.claimNumber();
            case "CLAIM_FORWARD_INVESTIGATION" -> "Claim Under Investigation: " + e.claimNumber();
            case "PAYMENT_SETTLED" -> "Settlement Completed: " + e.claimNumber();
            default -> "Claim Update: " + e.claimNumber();
        };
    }

    private String buildMessage(ClaimLifecycleEvent e) {
        return switch (e.eventType()) {
            case "CLAIM_SUBMITTED" -> "Claim " + e.claimNumber() + " for $" + e.claimedAmount() + " has been received and queued for AI verification.";
            case "AI_ANALYSIS_COMPLETED" -> "Automated OCR and risk advisory checks completed for " + e.claimNumber() + ". Now awaiting authorized reviewer decision.";
            case "CLAIM_APPROVE" -> "Claim " + e.claimNumber() + " was approved for $" + e.approvedAmount() + ". Payment processing has started.";
            case "CLAIM_REJECT" -> "Claim " + e.claimNumber() + " was rejected. Reason: " + e.remarks();
            case "CLAIM_REQUEST_CLARIFICATION" -> "Reviewer requested additional information for " + e.claimNumber() + ": " + e.remarks();
            case "CLAIM_FORWARD_INVESTIGATION" -> "Claim " + e.claimNumber() + " has been forwarded for specialist investigation.";
            case "PAYMENT_SETTLED" -> "Net settlement of $" + e.approvedAmount() + " for " + e.claimNumber() + " has been settled. " + e.remarks();
            default -> "Status changed to " + e.newStatus();
        };
    }
}
