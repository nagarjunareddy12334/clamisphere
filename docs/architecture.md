# ClaimSphere Architecture Document

## 1. Executive Overview

**ClaimSphere** is an AI-assisted healthcare insurance claims management platform connecting **Patients**, **Hospitals**, **Insurance Reviewers**, and **Administrators**. It automates document ingestion, OCR extraction, document classification, policy validation, duplicate detection, ML risk scoring, and SHAP explainability while strictly preserving **human-in-the-loop decision authority** (AI never approves or rejects claims independently).

## 2. System Context & Microservices Architecture

```mermaid
flowchart TB
    UI["React + TypeScript + Tailwind SPA"] --> GW["Spring Cloud API Gateway (:8080)"]

    GW --> AUTH["auth-service (:8081)"]
    GW --> USER["user-service (:8082)"]
    GW --> PAT["patient-service (:8083)"]
    GW --> HOSP["hospital-service (:8084)"]
    GW --> POL["policy-service (:8085)"]
    GW --> CLM["claims-service (:8086)"]
    GW --> DOC["document-service (:8087)"]
    GW --> PAY["payment-service (:8088)"]
    GW --> NOTIF["notification-service (:8089)"]
    GW --> AIINT["ai-integration-service (:8090)"]

    AIINT -->|REST + API Key| PYAI["Python FastAPI AI/ML Service (:8000)"]
    PYAI --> OCR["PaddleOCR Engine"]
    PYAI --> HF["HF Transformers Classifier"]
    PYAI --> XGB["XGBoost Risk + SHAP Explainer"]

    DOC --> S3["MinIO / AWS S3 / Azure Blob"]

    CLM <-->|Async Events| KFK["Apache Kafka"]
    AIINT <-->|Async Events| KFK
    PAY <-->|Async Events| KFK
    NOTIF <-->|Async Events| KFK

    AUTH & USER & PAT & HOSP & POL & CLM & DOC & PAY & NOTIF & AIINT --> PG[("PostgreSQL 16")]
    PROM["Prometheus"] -->|Scrape /actuator/prometheus & /metrics| GW & CLM & AIINT & PYAI
    GRAF["Grafana"] --> PROM
```

## 3. Core Services & Responsibilities

| Service | Port | Responsibility |
| --- | --- | --- |
| `api-gateway` | 8080 | Unified API entry point, CORS, route forwarding, JWT validation propagation |
| `auth-service` | 8081 | Registration, BCrypt password hashing, JWT token issuance & validation |
| `user-service` | 8082 | Admin user/role management, audit log queries, system configuration CRUD |
| `patient-service` | 8083 | Patient demographics, MRN management, enrolled policy views |
| `hospital-service` | 8084 | Hospital registration, verification status, hospital patient & claim stats |
| `policy-service` | 8085 | Insurance policies, coverage matrices, claim categories, real-time policy validation |
| `claims-service` | 8086 | Claim submission, lifecycle state machine, duplicate records, reviewer actions |
| `document-service` | 8087 | File validation, SHA-256 fingerprinting, S3/Azure/Local secure storage & download |
| `payment-service` | 8088 | Automated payout calculation (deductible & co-pay), settlement tracking |
| `notification-service` | 8089 | Kafka-driven user notifications, read/unread state management |
| `ai-integration-service` | 8090 | Orchestrates FastAPI OCR, classification, duplicate check, risk & SHAP calls |
| `ai-service` (FastAPI) | 8000 | PaddleOCR extraction, HF document classification, duplicate engine, XGBoost + SHAP |

## 4. Event-Driven Claim Lifecycle (Kafka Topics)

- `claimsphere.claim.submitted` — Emitted by `claims-service` when a new claim is submitted; consumed by `notification-service` and `ai-integration-service`.
- `claimsphere.claim.ai-completed` — Emitted by `ai-integration-service` after OCR, classification, duplicate check, and ML risk scoring complete; updates claim status to `UNDER_REVIEW`.
- `claimsphere.claim.reviewed` — Emitted by `claims-service` on `APPROVE`, `REJECT`, `REQUEST_CLARIFICATION`, or `FORWARD_INVESTIGATION`; consumed by `notification-service` and `payment-service`.
- `claimsphere.payment.settled` — Emitted by `payment-service` once settlement completes; consumed by `claims-service` and `notification-service`.

## 5. AI/ML Pipeline & Ethical Guardrails

1. **OCR Processing**: PaddleOCR extracts raw text from bills, prescriptions, and discharge summaries, followed by structured parsing for invoice numbers, service dates, hospital names, patient names, and total amounts.
2. **Document Classification**: Hugging Face Transformers zero-shot/sequence classifier categorizes documents into `Medical Bill`, `Prescription`, `Discharge Summary`, `Diagnostic Report`, or `Insurance Form`.
3. **Duplicate Claim Detection**: Multi-factor matching over claim reference numbers, invoice numbers, patient IDs, hospital IDs, SHA-256 document fingerprints, and amount/date proximity.
4. **ML Risk Assessment & SHAP Explainability**: Scikit-learn preprocessing + XGBoost classifier produces a 0–100 risk score and category (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`). `shap.TreeExplainer` computes per-feature Shapley contributions so reviewers understand *why* a claim was flagged.
5. **Synthetic Data Disclaimer**: Because proprietary insurer claim histories cannot be shipped publicly, `ai-service/training/` includes a documented synthetic demonstration dataset generator and reproducible training script. All model metrics are explicitly labeled as synthetic demonstration metrics.

## 6. Security Architecture

- **Stateless JWT (HS256)** issued by `auth-service` and validated across services via `common-lib` security filter.
- **Role-Based Access Control (RBAC)** enforcing `ROLE_PATIENT`, `ROLE_HOSPITAL`, `ROLE_REVIEWER`, and `ROLE_ADMIN`, plus resource-level ownership checks so patients only view their own claims/documents.
- **Immutable Audit Logs** recording all sensitive actions (logins, document uploads, AI evaluations, reviewer decisions, config edits).
- **CI/CD Security**: Dependency scanning, Trivy container image scanning, least-privilege GitHub Actions permissions, and environment-scoped secrets with production manual approval gates.
