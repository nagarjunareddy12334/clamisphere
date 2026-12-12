package com.claimsphere.aiintegration.controller;

import com.claimsphere.aiintegration.service.AiPipelineOrchestrator;
import com.claimsphere.common.dto.ApiResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/ai-integration")
public class AiIntegrationController {

    private final AiPipelineOrchestrator orchestrator;
    private final JdbcTemplate jdbcTemplate;

    public AiIntegrationController(AiPipelineOrchestrator orchestrator, JdbcTemplate jdbcTemplate) {
        this.orchestrator = orchestrator;
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostMapping("/claims/{claimId}/process")
    public ResponseEntity<ApiResponse<Map<String, Object>>> processClaim(@PathVariable UUID claimId) {
        return ResponseEntity.ok(ApiResponse.ok("AI processing complete", orchestrator.processClaim(claimId)));
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAiStats() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalOcrDocuments", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ocr_results", Long.class));
        stats.put("avgOcrConfidence", jdbcTemplate.queryForObject("SELECT COALESCE(ROUND(AVG(ocr_confidence), 4), 0) FROM ocr_results", java.math.BigDecimal.class));
        stats.put("totalRiskAssessments", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM ai_risk_assessments", Long.class));
        stats.put("avgRiskScore", jdbcTemplate.queryForObject("SELECT COALESCE(ROUND(AVG(risk_score), 2), 0) FROM ai_risk_assessments", java.math.BigDecimal.class));
        stats.put("avgProcessingTimeMs", jdbcTemplate.queryForObject("SELECT COALESCE(ROUND(AVG(processing_time_ms), 0), 0) FROM ai_risk_assessments", java.math.BigDecimal.class));
        stats.put("riskDistribution", jdbcTemplate.queryForList("SELECT risk_category, COUNT(*) AS count FROM ai_risk_assessments GROUP BY risk_category"));
        stats.put("documentTypes", jdbcTemplate.queryForList("SELECT COALESCE(ai_predicted_type, declared_document_type) AS doc_type, COUNT(*) AS count FROM claim_documents GROUP BY 1"));
        return ResponseEntity.ok(ApiResponse.ok(stats));
    }
}
