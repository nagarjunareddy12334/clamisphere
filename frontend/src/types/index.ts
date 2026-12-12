export type UserRole = 'ROLE_PATIENT' | 'ROLE_HOSPITAL' | 'ROLE_REVIEWER' | 'ROLE_ADMIN';

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  roles: UserRole[];
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  expiresInMs: number;
  user: UserSummary;
}

export interface PatientPolicy {
  id: string;
  policy_id: string;
  policy_number: string;
  policy_code: string;
  policy_name: string;
  plan_type: string;
  description?: string;
  start_date: string;
  end_date: string;
  utilized_amount: number;
  annual_coverage_limit: number;
  deductible_amount: number;
  co_pay_percentage: number;
  waiting_period_days?: number;
  status: string;
}

export interface ClaimSummary {
  id: string;
  claim_number: string;
  patient_id: string;
  patient_name: string;
  medical_record_number?: string;
  hospital_id?: string;
  hospital_display_name: string;
  category_id: number;
  category_name: string;
  policy_number: string;
  policy_name: string;
  invoice_number?: string;
  service_date: string;
  diagnosis_code?: string;
  diagnosis_description: string;
  claimed_amount: number;
  approved_amount?: number;
  priority: string;
  status: string;
  policy_valid?: boolean;
  policy_validation_notes?: string;
  duplicate_flagged: boolean;
  ai_risk_score?: number;
  ai_risk_category?: string;
  reviewer_remarks?: string;
  rejection_reason?: string;
  submitted_at: string;
}

export interface ShapExplanationItem {
  feature: string;
  value: number;
  shap_value: number;
  impact: 'INCREASES_RISK' | 'DECREASES_RISK';
  description: string;
}

export interface ClaimDocument {
  id: string;
  claim_id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  sha256_fingerprint: string;
  declared_document_type: string;
  ai_predicted_type?: string;
  ai_classification_confidence?: number;
  raw_text?: string;
  extracted_invoice_number?: string;
  extracted_date?: string;
  extracted_hospital_name?: string;
  extracted_patient_name?: string;
  extracted_total_amount?: number;
  ocr_confidence?: number;
  uploaded_at: string;
}

export interface NotificationItem {
  id: string;
  claim_id?: string;
  title: string;
  message: string;
  notification_type: string;
  read_flag: boolean;
  created_at: string;
}
