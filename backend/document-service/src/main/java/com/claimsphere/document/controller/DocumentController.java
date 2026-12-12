package com.claimsphere.document.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.ResourceNotFoundException;
import com.claimsphere.common.exception.UnauthorizedActionException;
import com.claimsphere.common.security.AuthenticatedUser;
import com.claimsphere.document.storage.DocumentStorageClient;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;

@RestController
@RequestMapping("/api/v1/documents")
public class DocumentController {

    private static final Set<String> ALLOWED_TYPES = Set.of(
            "application/pdf", "image/png", "image/jpeg", "image/jpg", "text/plain"
    );

    private final JdbcTemplate jdbcTemplate;
    private final DocumentStorageClient storageClient;

    public DocumentController(JdbcTemplate jdbcTemplate, DocumentStorageClient storageClient) {
        this.jdbcTemplate = jdbcTemplate;
        this.storageClient = storageClient;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<Map<String, Object>>> uploadDocument(
            @RequestParam("claimId") UUID claimId,
            @RequestParam(value = "declaredDocumentType", defaultValue = "Medical Bill") String declaredDocumentType,
            @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal AuthenticatedUser user
    ) throws IOException {
        if (file.isEmpty()) {
            throw new BusinessValidationException("Uploaded file cannot be empty.");
        }
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "application/octet-stream";
        if (!ALLOWED_TYPES.contains(contentType)) {
            throw new BusinessValidationException("Unsupported file format: " + contentType + ". Allowed: PDF, PNG, JPG, TXT.");
        }
        if (file.getSize() > 15L * 1024 * 1024) {
            throw new BusinessValidationException("File exceeds maximum allowed size of 15MB.");
        }

        byte[] bytes = file.getBytes();
        String sha256 = sha256Hex(bytes);
        UUID docId = UUID.randomUUID();
        String safeName = Objects.requireNonNullElse(file.getOriginalFilename(), "document.bin").replaceAll("[^a-zA-Z0-9._-]", "_");
        String storageKey = "claims/" + claimId + "/" + docId + "_" + safeName;

        storageClient.store(storageKey, bytes, contentType);
        String providerUsed = storageClient.activeProvider();

        jdbcTemplate.update(
                """
                INSERT INTO claim_documents (
                    id, claim_id, uploaded_by_user_id, original_filename, content_type, file_size_bytes,
                    storage_provider, storage_key, sha256_fingerprint, declared_document_type
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                docId, claimId, user.userId(), safeName, contentType, file.getSize(),
                providerUsed, storageKey, sha256, declaredDocumentType
        );

        jdbcTemplate.update(
                "INSERT INTO audit_logs (actor_user_id, actor_email, service_name, action, resource_type, resource_id) VALUES (?, ?, 'document-service', 'DOCUMENT_UPLOADED', 'DOCUMENT', ?)",
                user.userId(), user.email(), docId.toString()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Document uploaded", Map.of(
                "id", docId,
                "claimId", claimId,
                "filename", safeName,
                "sha256Fingerprint", sha256,
                "declaredDocumentType", declaredDocumentType
        )));
    }

    @GetMapping("/claim/{claimId}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listByClaim(@PathVariable UUID claimId) {
        return ResponseEntity.ok(ApiResponse.ok(
                jdbcTemplate.queryForList("SELECT * FROM claim_documents WHERE claim_id = ? ORDER BY uploaded_at DESC", claimId)
        ));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<byte[]> download(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "false") boolean inline,
            @AuthenticationPrincipal AuthenticatedUser user
    ) throws IOException {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT d.*, p.user_id AS patient_user_id, h.user_id AS hospital_user_id, c.submitted_by_user_id
                FROM claim_documents d
                JOIN claims c ON c.id = d.claim_id
                JOIN patients p ON p.id = c.patient_id
                LEFT JOIN hospitals h ON h.id = c.hospital_id
                WHERE d.id = ?
                """, id);
        if (rows.isEmpty()) throw new ResourceNotFoundException("Document not found");
        Map<String, Object> doc = rows.get(0);

        if (!user.hasRole("ROLE_ADMIN") && !user.hasRole("ROLE_REVIEWER")) {
            UUID uid = user.userId();
            if (!uid.equals(doc.get("patient_user_id")) && !uid.equals(doc.get("hospital_user_id")) && !uid.equals(doc.get("submitted_by_user_id"))) {
                throw new UnauthorizedActionException("Access denied to document.");
            }
        }

        byte[] content = storageClient.load(String.valueOf(doc.get("storage_provider")), String.valueOf(doc.get("storage_key")));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(String.valueOf(doc.get("content_type"))));
        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(String.valueOf(doc.get("original_filename")))
                .build();
        headers.setContentDisposition(disposition);
        return new ResponseEntity<>(content, headers, HttpStatus.OK);
    }

    private String sha256Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(bytes);
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
