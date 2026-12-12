package com.claimsphere.common.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record ClaimLifecycleEvent(
        UUID eventId,
        String eventType,
        UUID claimId,
        String claimNumber,
        UUID patientId,
        UUID patientUserId,
        UUID hospitalId,
        UUID hospitalUserId,
        UUID actorUserId,
        String previousStatus,
        String newStatus,
        BigDecimal claimedAmount,
        BigDecimal approvedAmount,
        String remarks,
        Map<String, Object> metadata,
        Instant occurredAt
) {
}
