package com.claimsphere.aiintegration.service;

import com.claimsphere.common.event.ClaimLifecycleEvent;
import com.claimsphere.common.event.KafkaTopics;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.security.JwtTokenProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.Instant;
import java.util.*;

@Service
public class AiPipelineOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(AiPipelineOrchestrator.class);

    private final JdbcTemplate jdbcTemplate;
    private final RestTemplate restTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final JwtTokenProvider jwtTokenProvider;
    private final ObjectMapper objectMapper;
    private final String aiServiceUrl;
    private final String aiApiKey;
    private final String documentServiceUrl;

    public AiPipelineOrchestrator(
            JdbcTemplate jdbcTemplate,
            RestTemplate restTemplate,
            KafkaTemplate<String, Object> kafkaTemplate,
            JwtTokenProvider jwtTokenProvider,
            ObjectMapper objectMapper,
            @Value("${claimsphere.ai.url:http://localhost:8000}") String aiServiceUrl,
            @Value("${claimsphere.ai.api-key:dev-internal-ai-key-change-me}") String aiApiKey,
            @Value("${claimsphere.services.document-url:http://localhost:8087}") String documentServiceUrl
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.restTemplate = restTemplate;
        this.kafkaTemplate = kafkaTemplate;
        this.jwtTokenProvider = jwtTokenProvider;
        this.objectMapper = objectMapper;
        this.aiServiceUrl = aiServiceUrl;
        this.aiApiKey = aiApiKey;
        this.documentServiceUrl = documentServiceUrl;
    }

    @KafkaListener(topics = KafkaTopics.CLAIM_SUBMITTED, groupId = "ai-integration-group")
    public void onClaimSubmitted(ClaimLifecycleEvent event) {
        try {
            processClaim(event.claimId());
        } catch (Exception ex) {
            log.error("Async AI orchestration error for claim {}: {}", event.claimId(), ex.getMessage());
        }
    }

    @Transactional
    public Map<String, Object> processClaim(UUID claimId) {
        List<Map<String, Object>> claimRows = jdbcTemplate.queryForList(
                """
                SELECT c.*, p.user_id AS patient_user_id, p.first_name || ' ' || p.last_name AS patient_name,
                       h.user_id AS hospital_user_id, COALESCE(h.name, c.hospital_name_text) AS hospital_name,
                       COALESCE(h.verified, FALSE) AS hospital_verified,
                       pp.utilized_amount, ip.annual_coverage_limit
                FROM claims c
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                JOIN patient_policies pp ON pp.id = c.patient_policy_id
                JOIN insurance_policies ip ON ip.id = pp.policy_id
                WHERE c.id = ?
                """, claimId);
        if (claimRows.isEmpty()) throw new ResourceNotFoundException("Claim not found: " + claimId);
        Map<String, Object> claim = claimRows.get(0);

        jdbcTemplate.update("UPDATE claims SET status = 'AI_PROCESSING', updated_at = NOW() WHERE id = ? AND status = 'SUBMITTED'", claimId);

        List<Map<String, Object>> docs = jdbcTemplate.queryForList("SELECT * FROM claim_documents WHERE claim_id = ?", claimId);
        String serviceJwt = "Bearer " + jwtTokenProvider.generateToken(
                UUID.fromString("00000000-0000-0000-0000-000000000001"),
                "ai-orchestrator@claimsphere.internal",
                "AI Orchestrator",
                List.of("ROLE_ADMIN")
        );

        int ocrDocCount = 0;
        for (Map<String, Object> doc : docs) {
            processSingleDocument(claimId, doc, serviceJwt);
            ocrDocCount++;
        }

        // Duplicate detection against existing claims
        List<Map<String, Object>> existingClaims = jdbcTemplate.queryForList(
                """
                SELECT c.id, c.claim_number, c.patient_id, c.hospital_id, c.invoice_number, c.claimed_amount, c.service_date,
                       COALESCE(array_agg(d.sha256_fingerprint) FILTER (WHERE d.sha256_fingerprint IS NOT NULL), '{}') AS fingerprints
                FROM claims c
                LEFT JOIN claim_documents d ON d.claim_id = c.id
                WHERE c.id <> ?
                GROUP BY c.id
                ORDER BY c.submitted_at DESC
                LIMIT 200
                """, claimId);

        List<String> currentFingerprints = docs.stream()
                .map(d -> String.valueOf(d.get("sha256_fingerprint")))
                .toList();

        Map<String, Object> dupPayload = new LinkedHashMap<>();
        dupPayload.put("claimId", claimId.toString());
        dupPayload.put("claimNumber", claim.get("claim_number"));
        dupPayload.put("patientId", String.valueOf(claim.get("patient_id")));
        dupPayload.put("hospitalId", claim.get("hospital_id") != null ? String.valueOf(claim.get("hospital_id")) : null);
        dupPayload.put("invoiceNumber", claim.get("invoice_number"));
        dupPayload.put("claimedAmount", claim.get("claimed_amount"));
        dupPayload.put("serviceDate", String.valueOf(claim.get("service_date")));
        dupPayload.put("documentFingerprints", currentFingerprints);
        dupPayload.put("existingClaims", existingClaims.stream().map(ec -> Map.of(
                "claimId", String.valueOf(ec.get("id")),
                "claimNumber", String.valueOf(ec.get("claim_number")),
                "patientId", String.valueOf(ec.get("patient_id")),
                "hospitalId", ec.get("hospital_id") != null ? String.valueOf(ec.get("hospital_id")) : "",
                "invoiceNumber", ec.get("invoice_number") != null ? String.valueOf(ec.get("invoice_number")) : "",
                "claimedAmount", ec.get("claimed_amount"),
                "serviceDate", String.valueOf(ec.get("service_date")),
                "documentFingerprints", Arrays.asList((String[]) ec.get("fingerprints"))
        )).toList());

        Map<String, Object> dupResult = callAiPost("/api/v1/ai/duplicate-check", dupPayload);
        boolean duplicateFlagged = Boolean.TRUE.equals(dupResult.get("duplicateFlagged"));
        jdbcTemplate.update("DELETE FROM duplicate_detections WHERE claim_id = ?", claimId);
        if (dupResult.get("matches") instanceof List<?> matches) {
            for (Object mObj : matches) {
                if (mObj instanceof Map<?, ?> m) {
                    jdbcTemplate.update(
                            """
                            INSERT INTO duplicate_detections (claim_id, matched_claim_id, match_reason, similarity_score, matched_signals_json)
                            VALUES (?, ?::uuid, ?, ?, ?::jsonb)
                            """,
                            claimId,
                            String.valueOf(m.get("matchedClaimId")),
                            String.valueOf(m.get("reason")),
                            new BigDecimal(String.valueOf(m.get("similarityScore"))),
                            toJson(m.get("signals"))
                    );
                }
            }
        }

        // Risk assessment + SHAP explainability
        long priorClaimCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM claims WHERE patient_id = ? AND id <> ? AND submitted_at > NOW() - INTERVAL '30 days'",
                Long.class, claim.get("patient_id"), claimId);

        Map<String, Object> riskPayload = new LinkedHashMap<>();
        riskPayload.put("claimId", claimId.toString());
        riskPayload.put("claimedAmount", claim.get("claimed_amount"));
        riskPayload.put("annualCoverageLimit", claim.get("annual_coverage_limit"));
        riskPayload.put("utilizedAmount", claim.get("utilized_amount"));
        riskPayload.put("policyValid", Boolean.TRUE.equals(claim.get("policy_valid")));
        riskPayload.put("duplicateFlagged", duplicateFlagged);
        riskPayload.put("duplicateSignalCount", dupResult.getOrDefault("matchCount", 0));
        riskPayload.put("documentCount", ocrDocCount);
        riskPayload.put("missingDocumentCount", Math.max(0, 2 - ocrDocCount));
        riskPayload.put("inNetworkHospital", Boolean.TRUE.equals(claim.get("hospital_verified")));
        riskPayload.put("recentSubmissionCount30d", priorClaimCount);

        Map<String, Object> explainResult = callAiPost("/api/v1/ai/explain", riskPayload);
        BigDecimal riskScore = new BigDecimal(String.valueOf(explainResult.getOrDefault("riskScore", 25.0)));
        String riskCategory = String.valueOf(explainResult.getOrDefault("riskCategory", "LOW"));
        String modelVersion = String.valueOf(explainResult.getOrDefault("modelVersion", "xgb-claimsphere-synth-v1.0"));
        BigDecimal shapBase = new BigDecimal(String.valueOf(explainResult.getOrDefault("shapBaseValue", 0.25)));
        String advisorySummary = String.valueOf(explainResult.getOrDefault("advisorySummary", "Advisory only; human review required."));
        int latencyMs = ((Number) explainResult.getOrDefault("processingTimeMs", 50)).intValue();

        jdbcTemplate.update("DELETE FROM ai_risk_assessments WHERE claim_id = ?", claimId);
        jdbcTemplate.update(
                """
                INSERT INTO ai_risk_assessments (
                    claim_id, risk_score, risk_category, model_version, detected_indicators_json,
                    shap_base_value, shap_explanations_json, advisory_summary, processing_time_ms
                ) VALUES (?, ?, ?, ?, ?::jsonb, ?, ?::jsonb, ?, ?)
                """,
                claimId, riskScore, riskCategory, modelVersion,
                toJson(explainResult.getOrDefault("detectedIndicators", List.of())),
                shapBase,
                toJson(explainResult.getOrDefault("shapExplanations", List.of())),
                advisorySummary, latencyMs
        );

        String currentStatus = String.valueOf(claim.get("status"));
        String nextStatus = ("SUBMITTED".equals(currentStatus) || "AI_PROCESSING".equals(currentStatus)) ? "UNDER_REVIEW" : currentStatus;
        jdbcTemplate.update(
                """
                UPDATE claims SET duplicate_flagged = ?, ai_risk_score = ?, ai_risk_category = ?,
                    status = ?, updated_at = NOW()
                WHERE id = ?
                """,
                duplicateFlagged, riskScore, riskCategory, nextStatus, claimId
        );

        jdbcTemplate.update(
                "INSERT INTO claim_status_history (claim_id, from_status, to_status, change_reason) VALUES (?, ?, ?, ?)",
                claimId, currentStatus, nextStatus, "AI OCR, classification, duplicate, and SHAP risk checks completed"
        );

        publishAiCompleted(claim, nextStatus, riskScore, riskCategory);

        return Map.of(
                "claimId", claimId,
                "riskScore", riskScore,
                "riskCategory", riskCategory,
                "duplicateFlagged", duplicateFlagged,
                "status", nextStatus
        );
    }

    private void processSingleDocument(UUID claimId, Map<String, Object> doc, String serviceJwt) {
        UUID docId = (UUID) doc.get("id");
        String filename = String.valueOf(doc.get("original_filename"));
        String contentType = String.valueOf(doc.get("content_type"));

        try {
            HttpHeaders docHeaders = new HttpHeaders();
            docHeaders.set("Authorization", serviceJwt);
            ResponseEntity<byte[]> fileResp = restTemplate.exchange(
                    documentServiceUrl + "/api/v1/documents/" + docId + "/download",
                    HttpMethod.GET,
                    new HttpEntity<>(docHeaders),
                    byte[].class
            );
            byte[] fileBytes = fileResp.getBody();
            if (fileBytes == null) return;

            HttpHeaders aiHeaders = new HttpHeaders();
            aiHeaders.setContentType(MediaType.MULTIPART_FORM_DATA);
            aiHeaders.set("X-AI-API-Key", aiApiKey);

            MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
            body.add("file", new ByteArrayResource(fileBytes) {
                @Override
                public String getFilename() {
                    return filename;
                }
            });
            body.add("declared_type", String.valueOf(doc.get("declared_document_type")));

            ResponseEntity<Map<String, Object>> ocrResp = restTemplate.exchange(
                    aiServiceUrl + "/api/v1/ai/ocr",
                    HttpMethod.POST,
                    new HttpEntity<>(body, aiHeaders),
                    new ParameterizedTypeReference<>() {}
            );
            Map<String, Object> ocrData = ocrResp.getBody() != null ? ocrResp.getBody() : Map.of();
            String rawText = String.valueOf(ocrData.getOrDefault("rawText", ""));

            Map<String, Object> clsResult = callAiPost("/api/v1/ai/classify", Map.of(
                    "text", rawText,
                    "filename", filename,
                    "declaredType", String.valueOf(doc.get("declared_document_type"))
            ));

            String predictedType = String.valueOf(clsResult.getOrDefault("predictedCategory", doc.get("declared_document_type")));
            BigDecimal clsConfidence = new BigDecimal(String.valueOf(clsResult.getOrDefault("confidence", 0.85)));

            jdbcTemplate.update(
                    "UPDATE claim_documents SET ai_predicted_type = ?, ai_classification_confidence = ? WHERE id = ?",
                    predictedType, clsConfidence, docId
            );

            String extractedDateStr = ocrData.get("extractedDate") != null ? String.valueOf(ocrData.get("extractedDate")) : null;
            Date extractedDate = null;
            if (extractedDateStr != null && extractedDateStr.matches("\\d{4}-\\d{2}-\\d{2}")) {
                extractedDate = Date.valueOf(extractedDateStr);
            }

            BigDecimal extractedTotal = ocrData.get("extractedTotalAmount") != null
                    ? new BigDecimal(String.valueOf(ocrData.get("extractedTotalAmount")))
                    : null;

            jdbcTemplate.update("DELETE FROM ocr_results WHERE document_id = ?", docId);
            jdbcTemplate.update(
                    """
                    INSERT INTO ocr_results (
                        document_id, claim_id, raw_text, extracted_invoice_number, extracted_date,
                        extracted_hospital_name, extracted_patient_name, extracted_total_amount,
                        extracted_fields_json, ocr_confidence, processing_time_ms
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)
                    """,
                    docId, claimId, rawText,
                    ocrData.get("extractedInvoiceNumber") != null ? String.valueOf(ocrData.get("extractedInvoiceNumber")) : null,
                    extractedDate,
                    ocrData.get("extractedHospitalName") != null ? String.valueOf(ocrData.get("extractedHospitalName")) : null,
                    ocrData.get("extractedPatientName") != null ? String.valueOf(ocrData.get("extractedPatientName")) : null,
                    extractedTotal,
                    toJson(ocrData.getOrDefault("extractedFields", Map.of())),
                    new BigDecimal(String.valueOf(ocrData.getOrDefault("confidence", 0.88))),
                    ((Number) ocrData.getOrDefault("processingTimeMs", 110)).intValue()
            );
        } catch (Exception ex) {
            log.warn("Document OCR/Classification failed for {} ({}): {}", docId, contentType, ex.getMessage());
        }
    }

    private Map<String, Object> callAiPost(String path, Object payload) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-AI-API-Key", aiApiKey);
        ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                aiServiceUrl + path,
                HttpMethod.POST,
                new HttpEntity<>(payload, headers),
                new ParameterizedTypeReference<>() {}
        );
        return resp.getBody() != null ? resp.getBody() : Map.of();
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return "{}";
        }
    }

    private void publishAiCompleted(Map<String, Object> claim, String nextStatus, BigDecimal riskScore, String riskCategory) {
        try {
            ClaimLifecycleEvent evt = new ClaimLifecycleEvent(
                    UUID.randomUUID(),
                    "AI_ANALYSIS_COMPLETED",
                    (UUID) claim.get("id"),
                    String.valueOf(claim.get("claim_number")),
                    (UUID) claim.get("patient_id"),
                    (UUID) claim.get("patient_user_id"),
                    (UUID) claim.get("hospital_id"),
                    (UUID) claim.get("hospital_user_id"),
                    null,
                    String.valueOf(claim.get("status")),
                    nextStatus,
                    (BigDecimal) claim.get("claimed_amount"),
                    null,
                    "AI risk score " + riskScore + " (" + riskCategory + ")",
                    Map.of("riskScore", riskScore, "riskCategory", riskCategory),
                    Instant.now()
            );
            kafkaTemplate.send(KafkaTopics.CLAIM_AI_COMPLETED, evt.claimId().toString(), evt);
        } catch (Exception ex) {
            log.warn("Kafka publish failed for AI_ANALYSIS_COMPLETED: {}", ex.getMessage());
        }
    }
}
