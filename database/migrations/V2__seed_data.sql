-- ==============================================================================
-- ClaimSphere Seed Data V2 (Synthetic Development & Demonstration Dataset)
-- All patient/hospital records are synthetic and de-identified.
-- Demo account password for all seeded accounts: ClaimSphere@2026
-- ==============================================================================

-- Roles
INSERT INTO roles (name, description) VALUES
('ROLE_PATIENT', 'Insured patient able to manage policies and submit/track claims'),
('ROLE_HOSPITAL', 'Healthcare provider submitting claims and responding to clarifications'),
('ROLE_REVIEWER', 'Authorized insurance claims reviewer with AI advisory insights'),
('ROLE_ADMIN', 'Platform administrator managing users, policies, configs, and audits')
ON CONFLICT (name) DO NOTHING;

-- Demo Users (BCrypt hash of 'ClaimSphere@2026' cost 10)
INSERT INTO users (id, email, password_hash, full_name, phone, active, email_verified) VALUES
('11111111-1111-1111-1111-111111111101', 'patient@claimsphere.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Aarav Sharma', '+1-555-0101', TRUE, TRUE),
('11111111-1111-1111-1111-111111111102', 'hospital@claimsphere.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Metro Care General Hospital', '+1-555-0202', TRUE, TRUE),
('11111111-1111-1111-1111-111111111103', 'reviewer@claimsphere.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Dr. Elena Vance', '+1-555-0303', TRUE, TRUE),
('11111111-1111-1111-1111-111111111104', 'admin@claimsphere.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Marcus Sterling', '+1-555-0404', TRUE, TRUE)
ON CONFLICT (email) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT '11111111-1111-1111-1111-111111111101', id FROM roles WHERE name = 'ROLE_PATIENT'
ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role_id)
SELECT '11111111-1111-1111-1111-111111111102', id FROM roles WHERE name = 'ROLE_HOSPITAL'
ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role_id)
SELECT '11111111-1111-1111-1111-111111111103', id FROM roles WHERE name = 'ROLE_REVIEWER'
ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role_id)
SELECT '11111111-1111-1111-1111-111111111104', id FROM roles WHERE name = 'ROLE_ADMIN'
ON CONFLICT DO NOTHING;

-- Patients
INSERT INTO patients (id, user_id, medical_record_number, first_name, last_name, date_of_birth, gender, blood_group, address_line1, city, state, postal_code, emergency_contact_name, emergency_contact_phone) VALUES
('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'MRN-SYN-10041', 'Aarav', 'Sharma', '1991-06-14', 'MALE', 'O+', '420 Cedar Grove Ave', 'Austin', 'TX', '78701', 'Meera Sharma', '+1-555-0199')
ON CONFLICT (medical_record_number) DO NOTHING;

-- Hospitals
INSERT INTO hospitals (id, user_id, registration_number, name, tax_id, email, phone, address_line1, city, state, postal_code, network_tier, verified) VALUES
('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111102', 'HSP-TX-88412', 'Metro Care General Hospital', '74-9988123', 'billing@metrocare.example.org', '+1-555-0202', '1200 Medical Parkway', 'Austin', 'TX', '78705', 'IN_NETWORK', TRUE)
ON CONFLICT (registration_number) DO NOTHING;

-- Claim Categories
INSERT INTO claim_categories (code, name, description, default_co_pay_percent, active) VALUES
('INPATIENT', 'Inpatient Hospitalization', 'Room, ICU, surgical procedures, and inpatient nursing care', 10.00, TRUE),
('OUTPATIENT', 'Outpatient Consultation', 'Specialist visits, clinic consultations, and day procedures', 15.00, TRUE),
('DIAGNOSTIC', 'Diagnostics & Imaging', 'MRI, CT scan, pathology labs, and blood panels', 10.00, TRUE),
('PHARMACY', 'Prescription Medications', 'Covered outpatient and discharge prescription drugs', 20.00, TRUE),
('EMERGENCY', 'Emergency Room Care', 'Urgent trauma and emergency department interventions', 5.00, TRUE)
ON CONFLICT (code) DO NOTHING;

-- Insurance Policies
INSERT INTO insurance_policies (id, policy_code, name, plan_type, description, annual_coverage_limit, deductible_amount, co_pay_percentage, waiting_period_days, monthly_premium, active) VALUES
('44444444-4444-4444-4444-444444444401', 'CS-GOLD-2026', 'ClaimSphere Gold Comprehensive', 'INDIVIDUAL', 'Comprehensive inpatient, outpatient, emergency, and diagnostic coverage with low deductible.', 250000.00, 500.00, 10.00, 30, 420.00, TRUE),
('44444444-4444-4444-4444-444444444402', 'CS-CORP-2026', 'ClaimSphere Enterprise Shield', 'CORPORATE', 'Group health plan with zero waiting period and high surgical limits.', 500000.00, 250.00, 5.00, 0, 610.00, TRUE)
ON CONFLICT (policy_code) DO NOTHING;

-- Policy Coverage Matrix
INSERT INTO policy_coverage (policy_id, category_id, max_limit_per_claim, annual_sub_limit, co_pay_override, requires_pre_auth)
SELECT '44444444-4444-4444-4444-444444444401', id,
    CASE code WHEN 'INPATIENT' THEN 150000.00 WHEN 'EMERGENCY' THEN 75000.00 WHEN 'DIAGNOSTIC' THEN 25000.00 WHEN 'OUTPATIENT' THEN 15000.00 ELSE 10000.00 END,
    CASE code WHEN 'INPATIENT' THEN 250000.00 WHEN 'EMERGENCY' THEN 150000.00 WHEN 'DIAGNOSTIC' THEN 50000.00 WHEN 'OUTPATIENT' THEN 35000.00 ELSE 20000.00 END,
    default_co_pay_percent,
    CASE code WHEN 'INPATIENT' THEN TRUE ELSE FALSE END
FROM claim_categories
ON CONFLICT DO NOTHING;

-- Patient Policy Enrollment
INSERT INTO patient_policies (id, patient_id, policy_id, policy_number, start_date, end_date, utilized_amount, status) VALUES
('55555555-5555-5555-5555-555555555501', '22222222-2222-2222-2222-222222222201', '44444444-4444-4444-4444-444444444401', 'POL-CS-2026-00941', '2026-01-01', '2026-12-31', 4250.00, 'ACTIVE')
ON CONFLICT (policy_number) DO NOTHING;

-- Sample Claim for Reviewer Queue & Patient Tracking Demonstration
INSERT INTO claims (id, claim_number, patient_id, hospital_id, patient_policy_id, category_id, submitted_by_user_id, assigned_reviewer_id, hospital_name_text, invoice_number, admission_date, discharge_date, service_date, diagnosis_code, diagnosis_description, treatment_summary, claimed_amount, approved_amount, priority, status, policy_valid, policy_validation_notes, duplicate_flagged, ai_risk_score, ai_risk_category, reviewer_remarks)
SELECT
    '66666666-6666-6666-6666-666666666601',
    'CLM-2026-000101',
    '22222222-2222-2222-2222-222222222201',
    '33333333-3333-3333-3333-333333333301',
    '55555555-5555-5555-5555-555555555501',
    id,
    '11111111-1111-1111-1111-111111111102',
    '11111111-1111-1111-1111-111111111103',
    'Metro Care General Hospital',
    'INV-MC-2026-4410',
    '2026-11-10',
    '2026-11-13',
    '2026-11-10',
    'K35.80',
    'Acute appendicitis without perforation',
    'Laparoscopic appendectomy and 3-day inpatient recovery.',
    14850.00,
    NULL,
    'HIGH',
    'UNDER_REVIEW',
    TRUE,
    'Policy POL-CS-2026-00941 active; Inpatient category limit $150,000 satisfied.',
    FALSE,
    24.50,
    'LOW',
    'Awaiting final verification of discharge summary line items.'
FROM claim_categories WHERE code = 'INPATIENT'
ON CONFLICT (claim_number) DO NOTHING;

INSERT INTO ai_risk_assessments (claim_id, risk_score, risk_category, model_version, detected_indicators_json, shap_base_value, shap_explanations_json, advisory_summary, processing_time_ms)
VALUES (
    '66666666-6666-6666-6666-666666666601',
    24.50,
    'LOW',
    'xgb-claimsphere-synth-v1.0',
    '["In-network verified hospital", "Policy active and within limit", "No duplicate invoice detected"]'::jsonb,
    0.2850,
    '[
      {"feature": "duplicate_signal_count", "value": 0, "shap_value": -0.142, "impact": "DECREASES_RISK", "description": "No duplicate claim or invoice signals detected"},
      {"feature": "in_network_hospital", "value": 1, "shap_value": -0.095, "impact": "DECREASES_RISK", "description": "Verified in-network provider"},
      {"feature": "claim_amount_zscore", "value": 0.62, "shap_value": 0.088, "impact": "INCREASES_RISK", "description": "Slightly above median inpatient surgical amount"},
      {"feature": "missing_document_count", "value": 0, "shap_value": -0.064, "impact": "DECREASES_RISK", "description": "Required bill and discharge documentation present"}
    ]'::jsonb,
    'Advisory only: Claim shows low anomaly risk (24.5/100). All policy checks passed; human reviewer verification required before approval.',
    142
)
ON CONFLICT (claim_id) DO NOTHING;

-- System Configurations
INSERT INTO system_configurations (config_key, config_value, description) VALUES
('ai.risk.high_threshold', '70', 'Risk score threshold (0-100) above which claims are flagged HIGH priority'),
('ai.duplicate.similarity_threshold', '0.78', 'Minimum similarity score to flag potential duplicate claims'),
('documents.max_upload_mb', '15', 'Maximum file size per uploaded medical document in MB'),
('settlement.auto_initiate_on_approval', 'true', 'Automatically initiate payment record via Kafka when reviewer approves claim')
ON CONFLICT (config_key) DO NOTHING;
