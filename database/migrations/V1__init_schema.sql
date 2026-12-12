-- ==============================================================================
-- ClaimSphere PostgreSQL Schema Migration V1
-- Normalized relational schema covering Auth, Users, Patients, Hospitals,
-- Policies, Claims, Documents, OCR, AI Risk & SHAP, Reviews, Payments,
-- Notifications, Audit Logs, and System Configurations.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Roles & Users
CREATE TABLE roles (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(40) NOT NULL UNIQUE,
    description VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

-- 2. Patients
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    medical_record_number VARCHAR(60) NOT NULL UNIQUE,
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80) NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(20),
    blood_group VARCHAR(10),
    address_line1 VARCHAR(200),
    city VARCHAR(80),
    state VARCHAR(80),
    postal_code VARCHAR(20),
    country VARCHAR(80) DEFAULT 'USA',
    emergency_contact_name VARCHAR(120),
    emergency_contact_phone VARCHAR(30),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 3. Hospitals
CREATE TABLE hospitals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    registration_number VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    tax_id VARCHAR(60) NOT NULL,
    email VARCHAR(180) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    address_line1 VARCHAR(200) NOT NULL,
    city VARCHAR(80) NOT NULL,
    state VARCHAR(80) NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    network_tier VARCHAR(30) NOT NULL DEFAULT 'IN_NETWORK',
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 4. Claim Categories & Insurance Policies
CREATE TABLE claim_categories (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    default_co_pay_percent NUMERIC(5,2) NOT NULL DEFAULT 10.00,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE insurance_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    policy_code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    plan_type VARCHAR(40) NOT NULL, -- INDIVIDUAL, FAMILY, CORPORATE, SENIOR
    description TEXT,
    annual_coverage_limit NUMERIC(14,2) NOT NULL,
    deductible_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    co_pay_percentage NUMERIC(5,2) NOT NULL DEFAULT 10.00,
    waiting_period_days INTEGER NOT NULL DEFAULT 0,
    monthly_premium NUMERIC(10,2) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE policy_coverage (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    policy_id UUID NOT NULL REFERENCES insurance_policies(id) ON DELETE CASCADE,
    category_id BIGINT NOT NULL REFERENCES claim_categories(id) ON DELETE CASCADE,
    max_limit_per_claim NUMERIC(14,2) NOT NULL,
    annual_sub_limit NUMERIC(14,2) NOT NULL,
    co_pay_override NUMERIC(5,2),
    requires_pre_auth BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (policy_id, category_id)
);

CREATE TABLE patient_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    policy_id UUID NOT NULL REFERENCES insurance_policies(id) ON DELETE RESTRICT,
    policy_number VARCHAR(60) NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    utilized_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, EXPIRED, SUSPENDED
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 5. Claims
CREATE TABLE claims (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_number VARCHAR(50) NOT NULL UNIQUE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    patient_policy_id UUID NOT NULL REFERENCES patient_policies(id) ON DELETE RESTRICT,
    category_id BIGINT NOT NULL REFERENCES claim_categories(id) ON DELETE RESTRICT,
    submitted_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    assigned_reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    hospital_name_text VARCHAR(180),
    invoice_number VARCHAR(100),
    admission_date DATE,
    discharge_date DATE,
    service_date DATE NOT NULL,
    diagnosis_code VARCHAR(30),
    diagnosis_description TEXT NOT NULL,
    treatment_summary TEXT,
    claimed_amount NUMERIC(14,2) NOT NULL,
    approved_amount NUMERIC(14,2),
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL', -- LOW, NORMAL, HIGH, URGENT
    status VARCHAR(40) NOT NULL DEFAULT 'SUBMITTED',
    -- SUBMITTED, AI_PROCESSING, UNDER_REVIEW, CLARIFICATION_REQUESTED,
    -- UNDER_INVESTIGATION, APPROVED, REJECTED, PAYMENT_PROCESSING, SETTLED
    policy_valid BOOLEAN,
    policy_validation_notes TEXT,
    duplicate_flagged BOOLEAN NOT NULL DEFAULT FALSE,
    ai_risk_score NUMERIC(5,2),
    ai_risk_category VARCHAR(20),
    reviewer_remarks TEXT,
    rejection_reason TEXT,
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_claims_patient ON claims(patient_id);
CREATE INDEX idx_claims_hospital ON claims(hospital_id);
CREATE INDEX idx_claims_status ON claims(status);
CREATE INDEX idx_claims_invoice ON claims(invoice_number);
CREATE INDEX idx_claims_submitted_at ON claims(submitted_at DESC);

-- 6. Claim Documents & OCR Results
CREATE TABLE claim_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    uploaded_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    storage_provider VARCHAR(30) NOT NULL,
    storage_key VARCHAR(500) NOT NULL,
    sha256_fingerprint VARCHAR(64) NOT NULL,
    declared_document_type VARCHAR(60) NOT NULL,
    ai_predicted_type VARCHAR(60),
    ai_classification_confidence NUMERIC(5,4),
    uploaded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_claim_docs_claim ON claim_documents(claim_id);
CREATE INDEX idx_claim_docs_sha256 ON claim_documents(sha256_fingerprint);

CREATE TABLE ocr_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL UNIQUE REFERENCES claim_documents(id) ON DELETE CASCADE,
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    raw_text TEXT,
    extracted_invoice_number VARCHAR(100),
    extracted_date DATE,
    extracted_hospital_name VARCHAR(180),
    extracted_patient_name VARCHAR(180),
    extracted_total_amount NUMERIC(14,2),
    extracted_fields_json JSONB,
    ocr_confidence NUMERIC(5,4),
    processing_time_ms INTEGER,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 7. Duplicate Detections & AI Risk Assessments
CREATE TABLE duplicate_detections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    matched_claim_id UUID REFERENCES claims(id) ON DELETE SET NULL,
    match_reason VARCHAR(255) NOT NULL,
    similarity_score NUMERIC(5,4) NOT NULL,
    matched_signals_json JSONB,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_risk_assessments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL UNIQUE REFERENCES claims(id) ON DELETE CASCADE,
    risk_score NUMERIC(5,2) NOT NULL,
    risk_category VARCHAR(20) NOT NULL, -- LOW, MEDIUM, HIGH, CRITICAL
    model_version VARCHAR(60) NOT NULL,
    detected_indicators_json JSONB NOT NULL,
    shap_base_value NUMERIC(10,4),
    shap_explanations_json JSONB NOT NULL,
    advisory_summary TEXT NOT NULL,
    processing_time_ms INTEGER,
    assessed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 8. Claim Reviews & Status History
CREATE TABLE claim_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action VARCHAR(50) NOT NULL, -- REQUEST_CLARIFICATION, FORWARD_INVESTIGATION, APPROVE, REJECT, NOTE
    previous_status VARCHAR(40) NOT NULL,
    new_status VARCHAR(40) NOT NULL,
    recommended_amount NUMERIC(14,2),
    remarks TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE claim_status_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    from_status VARCHAR(40),
    to_status VARCHAR(40) NOT NULL,
    changed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    change_reason TEXT,
    changed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 9. Payments & Settlements
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    claim_id UUID NOT NULL UNIQUE REFERENCES claims(id) ON DELETE RESTRICT,
    payment_reference VARCHAR(80) NOT NULL UNIQUE,
    payee_type VARCHAR(20) NOT NULL, -- PATIENT, HOSPITAL
    payee_id UUID NOT NULL,
    approved_amount NUMERIC(14,2) NOT NULL,
    deductible_applied NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    co_pay_applied NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    net_settlement_amount NUMERIC(14,2) NOT NULL,
    payment_method VARCHAR(40) NOT NULL DEFAULT 'ACH_TRANSFER',
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, PROCESSING, SETTLED, FAILED
    failure_reason TEXT,
    initiated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    settled_at TIMESTAMP WITH TIME ZONE
);

-- 10. Notifications, Audit Logs, System Configurations
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claim_id UUID REFERENCES claims(id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(40) NOT NULL,
    read_flag BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(recipient_user_id, read_flag, created_at DESC);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(180),
    actor_role VARCHAR(40),
    service_name VARCHAR(60) NOT NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(60) NOT NULL,
    resource_id VARCHAR(100),
    details_json JSONB,
    ip_address VARCHAR(60),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE TABLE system_configurations (
    config_key VARCHAR(100) PRIMARY KEY,
    config_value TEXT NOT NULL,
    description VARCHAR(255),
    updated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
