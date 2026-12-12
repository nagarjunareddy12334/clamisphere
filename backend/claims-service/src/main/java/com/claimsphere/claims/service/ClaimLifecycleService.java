package com.claimsphere.claims.service;

import com.claimsphere.claims.dto.ClaimDtos.*;
import com.claimsphere.common.event.ClaimLifecycleEvent;
import com.claimsphere.common.event.KafkaTopics;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.exception.UnauthorizedActionException;
import com.claimsphere.common.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
public class ClaimLifecycleService {

    private static final Logger log = LoggerFactory.getLogger(ClaimLifecycleService.class);

    private final JdbcTemplate jdbcTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final RestTemplate restTemplate;
    private final String policyServiceUrl;
    private final String aiIntegrationServiceUrl;

    public ClaimLifecycleService(
            JdbcTemplate jdbcTemplate,
            KafkaTemplate<String, Object> kafkaTemplate,
            RestTemplate restTemplate,
            @Value("${claimsphere.services.policy-url:http://localhost:8085}") String policyServiceUrl,
            @Value("${claimsphere.services.ai-integration-url:http://localhost:8090}") String aiIntegrationServiceUrl
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.kafkaTemplate = kafkaTemplate;
        this.restTemplate = restTemplate;
        this.policyServiceUrl = policyServiceUrl;
        this.aiIntegrationServiceUrl = aiIntegrationServiceUrl;
    }

    @Transactional
    public Map<String, Object> submitClaim(SubmitClaimRequest req, AuthenticatedUser actor) {
        UUID patientId = resolvePatientId(req.patientId(), actor);
        UUID hospitalId = resolveHospitalId(req.hospitalId(), actor);
        String hospitalName = req.hospitalNameText();
        if (hospitalId != null && (hospitalName == null || hospitalName.isBlank())) {
            hospitalName = jdbcTemplate.query("SELECT name FROM hospitals WHERE id = ?",
                    rs -> rs.next() ? rs.getString("name") : null, hospitalId);
        }

        PolicyCheck policyCheck = validatePolicy(req.patientPolicyId(), req.categoryId(), req.claimedAmount(), req.serviceDate());

        UUID claimId = UUID.randomUUID();
        String claimNumber = "CLM-" + LocalDate.now().getYear() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String priority = (req.priority() != null && !req.priority().isBlank()) ? req.priority().toUpperCase() : "NORMAL";

        jdbcTemplate.update(
                """
                INSERT INTO claims (
                    id, claim_number, patient_id, hospital_id, patient_policy_id, category_id, submitted_by_user_id,
                    hospital_name_text, invoice_number, admission_date, discharge_date, service_date,
                    diagnosis_code, diagnosis_description, treatment_summary, claimed_amount, priority, status,
                    policy_valid, policy_validation_notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', ?, ?)
                """,
                claimId, claimNumber, patientId, hospitalId, req.patientPolicyId(), req.categoryId(), actor.userId(),
                hospitalName, req.invoiceNumber(),
                req.admissionDate() != null ? Date.valueOf(req.admissionDate()) : null,
                req.dischargeDate() != null ? Date.valueOf(req.dischargeDate()) : null,
                Date.valueOf(req.serviceDate()),
                req.diagnosisCode(), req.diagnosisDescription(), req.treatmentSummary(),
                req.claimedAmount(), priority, policyCheck.valid(), policyCheck.notes()
        );

        insertStatusHistory(claimId, null, "SUBMITTED", actor.userId(), "Claim submitted");
        recordAudit(actor, "CLAIM_SUBMITTED", "CLAIM", claimId.toString());

        publishEvent(KafkaTopics.CLAIM_SUBMITTED, buildEvent("CLAIM_SUBMITTED", claimId, claimNumber, patientId, hospitalId, actor.userId(), null, "SUBMITTED", req.claimedAmount(), null, "Claim submitted"));

        return getClaimDetail(claimId, actor);
    }

    public List<Map<String, Object>> listClaims(
            AuthenticatedUser actor,
            String status,
            UUID hospitalId,
            String priority,
            String riskCategory,
            String search
    ) {
        StringBuilder sql = new StringBuilder("""
                SELECT c.*,
                       p.first_name || ' ' || p.last_name AS patient_name,
                       p.medical_record_number,
                       COALESCE(h.name, c.hospital_name_text) AS hospital_display_name,
                       cc.name AS category_name,
                       pp.policy_number,
                       ip.name AS policy_name
                FROM claims c
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                JOIN claim_categories cc ON cc.id = c.category_id
                JOIN patient_policies pp ON pp.id = c.patient_policy_id
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE 1=1
                """);
        List<Object> params = new ArrayList<>();

        if (actor.hasRole("ROLE_PATIENT") && !actor.hasRole("ROLE_ADMIN") && !actor.hasRole("ROLE_REVIEWER")) {
            sql.append(" AND p.user_id = ?");
            params.add(actor.userId());
        } else if (actor.hasRole("ROLE_HOSPITAL") && !actor.hasRole("ROLE_ADMIN") && !actor.hasRole("ROLE_REVIEWER")) {
            sql.append(" AND (h.user_id = ? OR c.submitted_by_user_id = ?)");
            params.add(actor.userId());
            params.add(actor.userId());
        }

        if (status != null && !status.isBlank()) {
            sql.append(" AND c.status = ?");
            params.add(status);
        }
        if (hospitalId != null) {
            sql.append(" AND c.hospital_id = ?");
            params.add(hospitalId);
        }
        if (priority != null && !priority.isBlank()) {
            sql.append(" AND c.priority = ?");
            params.add(priority);
        }
        if (riskCategory != null && !riskCategory.isBlank()) {
            sql.append(" AND c.ai_risk_category = ?");
            params.add(riskCategory);
        }
        if (search != null && !search.isBlank()) {
            sql.append(" AND (LOWER(c.claim_number) LIKE ? OR LOWER(COALESCE(c.invoice_number, '')) LIKE ? OR LOWER(p.first_name || ' ' || p.last_name) LIKE ? OR LOWER(c.diagnosis_description) LIKE ?)");
            String pattern = "%" + search.toLowerCase() + "%";
            params.add(pattern);
            params.add(pattern);
            params.add(pattern);
            params.add(pattern);
        }

        sql.append(" ORDER BY c.submitted_at DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    public Map<String, Object> getClaimDetail(UUID claimId, AuthenticatedUser actor) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT c.*,
                       p.user_id AS patient_user_id,
                       p.first_name || ' ' || p.last_name AS patient_name,
                       p.medical_record_number, p.date_of_birth, p.gender, p.blood_group,
                       h.user_id AS hospital_user_id,
                       COALESCE(h.name, c.hospital_name_text) AS hospital_display_name,
                       h.registration_number AS hospital_registration_number, h.network_tier, h.verified AS hospital_verified,
                       cc.code AS category_code, cc.name AS category_name,
                       pp.policy_number, pp.start_date AS policy_start_date, pp.end_date AS policy_end_date, pp.utilized_amount,
                       ip.name AS policy_name, ip.annual_coverage_limit, ip.deductible_amount, ip.co_pay_percentage
                FROM claims c
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                JOIN claim_categories cc ON cc.id = c.category_id
                JOIN patient_policies pp ON pp.id = c.patient_policy_id
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE c.id = ?
                """, claimId);

        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Claim not found: " + claimId);
        }
        Map<String, Object> claim = new LinkedHashMap<>(rows.get(0));
        enforceReadAccess(claim, actor);

        claim.put("documents", jdbcTemplate.queryForList(
                """
                SELECT d.*, o.raw_text, o.extracted_invoice_number, o.extracted_date,
                       o.extracted_hospital_name, o.extracted_patient_name, o.extracted_total_amount,
                       o.extracted_fields_json::text AS extracted_fields, o.ocr_confidence, o.processing_time_ms
                FROM claim_documents d
                LEFT JOIN ocr_results o ON o.document_id = d.id
                WHERE d.claim_id = ?
                ORDER BY d.uploaded_at DESC
                """, claimId));

        claim.put("duplicates", jdbcTemplate.queryForList(
                """
                SELECT dd.*, mc.claim_number AS matched_claim_number, mc.invoice_number AS matched_invoice_number,
                       mc.claimed_amount AS matched_claimed_amount, mc.service_date AS matched_service_date,
                       dd.matched_signals_json::text AS matched_signals
                FROM duplicate_detections dd
                LEFT JOIN claims mc ON mc.id = dd.matched_claim_id
                WHERE dd.claim_id = ?
                ORDER BY dd.similarity_score DESC
                """, claimId));

        List<Map<String, Object>> riskRows = jdbcTemplate.queryForList(
                """
                SELECT id, claim_id, risk_score, risk_category, model_version,
                       detected_indicators_json::text AS detected_indicators,
                       shap_base_value, shap_explanations_json::text AS shap_explanations,
                       advisory_summary, processing_time_ms, assessed_at
                FROM ai_risk_assessments WHERE claim_id = ?
                """, claimId);
        claim.put("riskAssessment", riskRows.isEmpty() ? null : riskRows.get(0));

        claim.put("reviews", jdbcTemplate.queryForList(
                """
                SELECT cr.*, u.full_name AS reviewer_name, u.email AS reviewer_email
                FROM claim_reviews cr
                JOIN users u ON u.id = cr.reviewer_id
                WHERE cr.claim_id = ?
                ORDER BY cr.created_at DESC
                """, claimId));

        claim.put("statusHistory", jdbcTemplate.queryForList(
                """
                SELECT csh.*, u.full_name AS changed_by_name
                FROM claim_status_history csh
                LEFT JOIN users u ON u.id = csh.changed_by_user_id
                WHERE csh.claim_id = ?
                ORDER BY csh.changed_at ASC
                """, claimId));

        List<Map<String, Object>> payments = jdbcTemplate.queryForList("SELECT * FROM payments WHERE claim_id = ?", claimId);
        claim.put("payment", payments.isEmpty() ? null : payments.get(0));

        return claim;
    }

    @Transactional
    public Map<String, Object> reviewClaim(UUID claimId, ReviewActionRequest req, AuthenticatedUser reviewer) {
        if (!reviewer.hasRole("ROLE_REVIEWER") && !reviewer.hasRole("ROLE_ADMIN")) {
            throw new UnauthorizedActionException("Only authorized insurance reviewers can adjudicate claims.");
        }

        Map<String, Object> claim = fetchBasicClaim(claimId);
        String previousStatus = String.valueOf(claim.get("status"));
        String action = req.action().trim().toUpperCase();
        String newStatus;
        BigDecimal approvedAmount = null;

        switch (action) {
            case "APPROVE" -> {
                BigDecimal claimed = (BigDecimal) claim.get("claimed_amount");
                approvedAmount = req.approvedAmount() != null ? req.approvedAmount() : claimed;
                if (approvedAmount.compareTo(BigDecimal.ZERO) <= 0 || approvedAmount.compareTo(claimed) > 0) {
                    throw new BusinessValidationException("Approved amount must be > 0 and <= claimed amount ($" + claimed + ")");
                }
                newStatus = "APPROVED";
                jdbcTemplate.update(
                        "UPDATE claims SET status = ?, approved_amount = ?, reviewer_remarks = ?, assigned_reviewer_id = ?, updated_at = NOW() WHERE id = ?",
                        newStatus, approvedAmount, req.remarks(), reviewer.userId(), claimId
                );
                jdbcTemplate.update(
                        "UPDATE patient_policies SET utilized_amount = utilized_amount + ? WHERE id = ?",
                        approvedAmount, claim.get("patient_policy_id")
                );
            }
            case "REJECT" -> {
                if (req.remarks() == null || req.remarks().isBlank()) {
                    throw new BusinessValidationException("Mandatory rejection reason is required.");
                }
                newStatus = "REJECTED";
                jdbcTemplate.update(
                        "UPDATE claims SET status = ?, reviewer_remarks = ?, rejection_reason = ?, assigned_reviewer_id = ?, updated_at = NOW() WHERE id = ?",
                        newStatus, req.remarks(), req.remarks(), reviewer.userId(), claimId
                );
            }
            case "REQUEST_CLARIFICATION" -> {
                newStatus = "CLARIFICATION_REQUESTED";
                jdbcTemplate.update(
                        "UPDATE claims SET status = ?, reviewer_remarks = ?, assigned_reviewer_id = ?, updated_at = NOW() WHERE id = ?",
                        newStatus, req.remarks(), reviewer.userId(), claimId
                );
            }
            case "FORWARD_INVESTIGATION" -> {
                newStatus = "UNDER_INVESTIGATION";
                jdbcTemplate.update(
                        "UPDATE claims SET status = ?, reviewer_remarks = ?, assigned_reviewer_id = ?, updated_at = NOW() WHERE id = ?",
                        newStatus, req.remarks(), reviewer.userId(), claimId
                );
            }
            default -> throw new BusinessValidationException("Unsupported review action: " + action);
        }

        jdbcTemplate.update(
                """
                INSERT INTO claim_reviews (claim_id, reviewer_id, action, previous_status, new_status, recommended_amount, remarks)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                claimId, reviewer.userId(), action, previousStatus, newStatus, approvedAmount, req.remarks()
        );
        insertStatusHistory(claimId, previousStatus, newStatus, reviewer.userId(), req.remarks());
        recordAudit(reviewer, "CLAIM_REVIEW_" + action, "CLAIM", claimId.toString());

        publishEvent(KafkaTopics.CLAIM_REVIEWED, buildEvent(
                "CLAIM_" + action,
                claimId,
                String.valueOf(claim.get("claim_number")),
                (UUID) claim.get("patient_id"),
                (UUID) claim.get("hospital_id"),
                reviewer.userId(),
                previousStatus,
                newStatus,
                (BigDecimal) claim.get("claimed_amount"),
                approvedAmount,
                req.remarks()
        ));

        return getClaimDetail(claimId, reviewer);
    }

    @Transactional
    public Map<String, Object> submitClarificationResponse(UUID claimId, ClarificationResponseRequest req, AuthenticatedUser actor) {
        Map<String, Object> claim = fetchBasicClaim(claimId);
        enforceReadAccess(claim, actor);
        String previousStatus = String.valueOf(claim.get("status"));
        if (!"CLARIFICATION_REQUESTED".equals(previousStatus)) {
            throw new BusinessValidationException("Claim is not awaiting clarification.");
        }
        jdbcTemplate.update(
                "UPDATE claims SET status = 'UNDER_REVIEW', updated_at = NOW() WHERE id = ?",
                claimId
        );
        jdbcTemplate.update(
                """
                INSERT INTO claim_reviews (claim_id, reviewer_id, action, previous_status, new_status, remarks)
                VALUES (?, ?, 'CLARIFICATION_RESPONSE', ?, 'UNDER_REVIEW', ?)
                """,
                claimId, actor.userId(), previousStatus, req.responseNotes()
        );
        insertStatusHistory(claimId, previousStatus, "UNDER_REVIEW", actor.userId(), "Clarification submitted: " + req.responseNotes());
        recordAudit(actor, "CLAIM_CLARIFICATION_RESPONDED", "CLAIM", claimId.toString());
        return getClaimDetail(claimId, actor);
    }

    public Map<String, Object> triggerAiAnalysis(UUID claimId, AuthenticatedUser actor, String bearerToken) {
        Map<String, Object> claim = fetchBasicClaim(claimId);
        enforceReadAccess(claim, actor);
        try {
            HttpHeaders headers = new HttpHeaders();
            if (bearerToken != null) headers.set("Authorization", bearerToken);
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    aiIntegrationServiceUrl + "/api/v1/ai-integration/claims/" + claimId + "/process",
                    HttpMethod.POST,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<>() {}
            );
            log.info("Triggered AI pipeline for claim {} -> status {}", claimId, resp.getStatusCode());
        } catch (Exception ex) {
            log.warn("AI integration trigger failed for claim {}: {}", claimId, ex.getMessage());
        }
        return getClaimDetail(claimId, actor);
    }

    private UUID resolvePatientId(UUID requestedPatientId, AuthenticatedUser actor) {
        if (actor.hasRole("ROLE_PATIENT") && requestedPatientId == null) {
            UUID id = jdbcTemplate.query("SELECT id FROM patients WHERE user_id = ?",
                    rs -> rs.next() ? (UUID) rs.getObject("id") : null, actor.userId());
            if (id == null) throw new ResourceNotFoundException("Patient profile not found for user");
            return id;
        }
        if (requestedPatientId == null) {
            throw new BusinessValidationException("patientId is required when submitting on behalf of a patient");
        }
        return requestedPatientId;
    }

    private UUID resolveHospitalId(UUID requestedHospitalId, AuthenticatedUser actor) {
        if (actor.hasRole("ROLE_HOSPITAL") && requestedHospitalId == null) {
            return jdbcTemplate.query("SELECT id FROM hospitals WHERE user_id = ?",
                    rs -> rs.next() ? (UUID) rs.getObject("id") : null, actor.userId());
        }
        return requestedHospitalId;
    }

    private record PolicyCheck(boolean valid, String notes) {}

    private PolicyCheck validatePolicy(UUID patientPolicyId, Long categoryId, BigDecimal claimedAmount, LocalDate serviceDate) {
        try {
            Map<String, Object> payload = Map.of(
                    "patientPolicyId", patientPolicyId,
                    "categoryId", categoryId,
                    "claimedAmount", claimedAmount,
                    "serviceDate", serviceDate.toString()
            );
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    policyServiceUrl + "/api/v1/policies/validate",
                    HttpMethod.POST,
                    new HttpEntity<>(payload),
                    new ParameterizedTypeReference<>() {}
            );
            if (resp.getBody() != null && resp.getBody().get("data") instanceof Map<?, ?> data) {
                boolean valid = Boolean.TRUE.equals(data.get("valid"));
                String notes = String.valueOf(data.get("notes"));
                return new PolicyCheck(valid, notes);
            }
        } catch (Exception ex) {
            log.warn("Policy validation fallback triggered: {}", ex.getMessage());
        }
        // Fallback direct DB check
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT pp.status, ip.annual_coverage_limit, pp.utilized_amount FROM patient_policies pp JOIN insurance_policies ip ON ip.id = pp.policy_id WHERE pp.id = ?",
                patientPolicyId);
        if (rows.isEmpty()) return new PolicyCheck(false, "Patient policy enrollment not found");
        Map<String, Object> pol = rows.get(0);
        BigDecimal remaining = ((BigDecimal) pol.get("annual_coverage_limit")).subtract((BigDecimal) pol.get("utilized_amount"));
        boolean valid = "ACTIVE".equals(pol.get("status")) && claimedAmount.compareTo(remaining) <= 0;
        return new PolicyCheck(valid, valid ? "Policy active; remaining balance $" + remaining : "Policy inactive or limit exceeded");
    }

    private Map<String, Object> fetchBasicClaim(UUID claimId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT c.*, p.user_id AS patient_user_id, h.user_id AS hospital_user_id
                FROM claims c
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                WHERE c.id = ?
                """, claimId);
        if (rows.isEmpty()) throw new ResourceNotFoundException("Claim not found");
        return rows.get(0);
    }

    private void enforceReadAccess(Map<String, Object> claim, AuthenticatedUser actor) {
        if (actor.hasRole("ROLE_ADMIN") || actor.hasRole("ROLE_REVIEWER")) {
            return;
        }
        UUID patientUserId = (UUID) claim.get("patient_user_id");
        UUID hospitalUserId = (UUID) claim.get("hospital_user_id");
        UUID submittedBy = (UUID) claim.get("submitted_by_user_id");
        if (actor.userId().equals(patientUserId) || actor.userId().equals(hospitalUserId) || actor.userId().equals(submittedBy)) {
            return;
        }
        throw new UnauthorizedActionException("You are not authorized to access this claim.");
    }

    private void insertStatusHistory(UUID claimId, String fromStatus, String toStatus, UUID actorId, String reason) {
        jdbcTemplate.update(
                "INSERT INTO claim_status_history (claim_id, from_status, to_status, changed_by_user_id, change_reason) VALUES (?, ?, ?, ?, ?)",
                claimId, fromStatus, toStatus, actorId, reason
        );
    }

    private void recordAudit(AuthenticatedUser actor, String action, String resourceType, String resourceId) {
        jdbcTemplate.update(
                "INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, service_name, action, resource_type, resource_id) VALUES (?, ?, ?, 'claims-service', ?, ?, ?)",
                actor.userId(), actor.email(), actor.roles().isEmpty() ? "USER" : actor.roles().get(0), action, resourceType, resourceId
        );
    }

    private ClaimLifecycleEvent buildEvent(
            String eventType, UUID claimId, String claimNumber, UUID patientId, UUID hospitalId,
            UUID actorUserId, String previousStatus, String newStatus, BigDecimal claimedAmount,
            BigDecimal approvedAmount, String remarks
    ) {
        UUID patientUserId = jdbcTemplate.query("SELECT user_id FROM patients WHERE id = ?",
                rs -> rs.next() ? (UUID) rs.getObject("user_id") : null, patientId);
        UUID hospitalUserId = hospitalId == null ? null : jdbcTemplate.query("SELECT user_id FROM hospitals WHERE id = ?",
                rs -> rs.next() ? (UUID) rs.getObject("user_id") : null, hospitalId);
        return new ClaimLifecycleEvent(
                UUID.randomUUID(), eventType, claimId, claimNumber, patientId, patientUserId,
                hospitalId, hospitalUserId, actorUserId, previousStatus, newStatus,
                claimedAmount, approvedAmount, remarks, Map.of(), Instant.now()
        );
    }

    private void publishEvent(String topic, ClaimLifecycleEvent event) {
        try {
            kafkaTemplate.send(topic, event.claimId().toString(), event);
        } catch (Exception ex) {
            log.warn("Kafka publish failed for topic {}: {}", topic, ex.getMessage());
        }
    }
}
