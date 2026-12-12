package com.claimsphere.common.event;

public final class KafkaTopics {
    public static final String CLAIM_SUBMITTED = "claimsphere.claim.submitted";
    public static final String CLAIM_AI_COMPLETED = "claimsphere.claim.ai-completed";
    public static final String CLAIM_REVIEWED = "claimsphere.claim.reviewed";
    public static final String PAYMENT_SETTLED = "claimsphere.payment.settled";

    private KafkaTopics() {
    }
}
