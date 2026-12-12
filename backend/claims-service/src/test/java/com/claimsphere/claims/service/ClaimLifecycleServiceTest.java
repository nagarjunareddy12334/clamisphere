package com.claimsphere.claims.service;

import com.claimsphere.claims.dto.ClaimDtos.ReviewActionRequest;
import com.claimsphere.common.exception.BusinessValidationException;
import com.claimsphere.common.exception.UnauthorizedActionException;
import com.claimsphere.common.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClaimLifecycleServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock
    private RestTemplate restTemplate;

    private ClaimLifecycleService service;

    @BeforeEach
    void setUp() {
        service = new ClaimLifecycleService(jdbcTemplate, kafkaTemplate, restTemplate, "http://localhost:8085", "http://localhost:8090");
    }

    @Test
    void patientCannotApproveOrRejectClaim() {
        AuthenticatedUser patient = new AuthenticatedUser(UUID.randomUUID(), "p@test.io", "Patient", List.of("ROLE_PATIENT"));
        assertThrows(UnauthorizedActionException.class,
                () -> service.reviewClaim(UUID.randomUUID(), new ReviewActionRequest("APPROVE", "Looks good", BigDecimal.TEN), patient));
    }

    @Test
    void reviewerRejectionRequiresMandatoryReason() {
        UUID claimId = UUID.randomUUID();
        AuthenticatedUser reviewer = new AuthenticatedUser(UUID.randomUUID(), "r@test.io", "Reviewer", List.of("ROLE_REVIEWER"));
        when(jdbcTemplate.queryForList(contains("FROM claims c"), eq(claimId)))
                .thenReturn(List.of(Map.of(
                        "id", claimId,
                        "claim_number", "CLM-2026-0001",
                        "status", "UNDER_REVIEW",
                        "claimed_amount", new BigDecimal("500.00"),
                        "patient_id", UUID.randomUUID(),
                        "patient_policy_id", UUID.randomUUID()
                )));

        assertThrows(BusinessValidationException.class,
                () -> service.reviewClaim(claimId, new ReviewActionRequest("REJECT", "   ", null), reviewer));
    }
}
