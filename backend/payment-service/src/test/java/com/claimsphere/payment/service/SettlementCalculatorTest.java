package com.claimsphere.payment.service;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.assertEquals;

class SettlementCalculatorTest {

    @Test
    void computesDeductibleAndCoPayAccurately() {
        SettlementService service = new SettlementService(null, null);
        var breakdown = service.calculatePayout(
                new BigDecimal("10500.00"),
                new BigDecimal("500.00"),
                new BigDecimal("10.00")
        );
        assertEquals(new BigDecimal("500.00"), breakdown.deductible());
        assertEquals(new BigDecimal("1000.00"), breakdown.coPay());
        assertEquals(new BigDecimal("9000.00"), breakdown.netSettlement());
    }
}
