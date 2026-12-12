# ClaimSphere API Reference & Sample Requests

Base URL (via API Gateway): `http://localhost:8080/api/v1`

OpenAPI / Swagger UI is available on each microservice (e.g., `http://localhost:8086/swagger-ui.html`, `http://localhost:8000/docs` for Python FastAPI AI Service).

## 1. Authentication (`auth-service`)

### Login
`POST /api/v1/auth/login`
```json
{
  "email": "patient@claimsphere.io",
  "password": "ClaimSphere@2026"
}
```
Response `200 OK`:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<JWT_TOKEN>",
    "tokenType": "Bearer",
    "expiresInMs": 86400000,
    "user": {
      "id": "11111111-1111-1111-1111-111111111101",
      "email": "patient@claimsphere.io",
      "fullName": "Aarav Sharma",
      "roles": ["ROLE_PATIENT"]
    }
  }
}
```

## 2. Claims Lifecycle (`claims-service` & `document-service`)

### Submit Claim
`POST /api/v1/claims` (Bearer JWT required)
```json
{
  "patientPolicyId": "55555555-5555-5555-5555-555555555501",
  "categoryId": 1,
  "hospitalId": "33333333-3333-3333-3333-333333333301",
  "invoiceNumber": "INV-MC-2026-9910",
  "serviceDate": "2026-11-15",
  "diagnosisCode": "K35.80",
  "diagnosisDescription": "Acute appendicitis inpatient care",
  "claimedAmount": 4250.75,
  "priority": "HIGH"
}
```

### Upload Medical Document
`POST /api/v1/documents/upload` (`multipart/form-data`: `claimId`, `declaredDocumentType`, `file`)

### Trigger AI Processing (OCR + Classification + Duplicate Check + XGBoost + SHAP)
`POST /api/v1/claims/{claimId}/trigger-ai`

### Reviewer Adjudication (Human Reviewer Only)
`POST /api/v1/claims/{claimId}/review`
```json
{
  "action": "APPROVE",
  "approvedAmount": 4000.00,
  "remarks": "OCR bill amount verified against uploaded invoice INV-MC-2026-9910; within policy limit."
}
```
Other valid `action` values: `REJECT` (mandatory `remarks`), `REQUEST_CLARIFICATION`, `FORWARD_INVESTIGATION`.

## 3. Python FastAPI AI Service (`ai-service :8000`)

- `POST /api/v1/ai/ocr` (PaddleOCR + structured parser)
- `POST /api/v1/ai/classify` (Transformers / lexical classifier)
- `POST /api/v1/ai/duplicate-check` (Multi-signal duplicate claim detection)
- `POST /api/v1/ai/risk-assess` (XGBoost risk score 0–100)
- `POST /api/v1/ai/explain` (XGBoost + SHAP `TreeExplainer` feature attributions)
