# ClaimSphere — AI-Powered Healthcare Insurance Claims Management Platform

ClaimSphere is a full-stack, microservices-based healthcare insurance claims platform connecting **Patients**, **Hospitals**, **Insurance Reviewers**, and **Administrators** with real **PaddleOCR**, **Hugging Face Transformers**, **XGBoost**, **SHAP**, **Apache Kafka**, **PostgreSQL**, **S3/MinIO/Azure Blob**, **Kubernetes/Helm**, **Prometheus/Grafana**, and **GitHub Actions CI/CD**.

> **Human-in-the-Loop Policy:** AI/ML insights (OCR extractions, document classifications, duplicate alerts, risk scores, and SHAP explanations) are strictly advisory. Only authorized human reviewers can approve, reject, or forward claims.

---

## Repository Structure

```text
├── frontend/                   # React 18 + TypeScript + Tailwind CSS + Recharts SPA
├── backend/                    # Java 21 + Spring Boot 3.3.5 multi-module microservices
│   ├── common-lib/             # Shared JWT security, exceptions, DTOs, Kafka event schemas
│   ├── api-gateway/            # Spring Cloud Gateway (:8080)
│   ├── auth-service/           # JWT auth, registration, Flyway DB migrations (:8081)
│   ├── user-service/           # Admin user/role mgmt, audit logs, configs (:8082)
│   ├── patient-service/        # Patient profiles & enrolled policy views (:8083)
│   ├── hospital-service/       # Provider profiles, verification & stats (:8084)
│   ├── policy-service/         # Policies, coverage limits, categories & validation (:8085)
│   ├── claims-service/         # Claim lifecycle, Kafka producer/consumer, reviews (:8086)
│   ├── document-service/       # File validation, SHA-256 fingerprinting, S3/Azure/Local (:8087)
│   ├── payment-service/        # Deductible/co-pay calculation & settlement tracking (:8088)
│   ├── notification-service/   # Kafka consumer & Notification Center API (:8089)
│   └── ai-integration-service/ # Orchestrates FastAPI OCR, classify, duplicate, XGBoost+SHAP (:8090)
├── ai-service/                 # Python FastAPI AI/ML service (:8000)
│   ├── app/                    # OCR, classifier, duplicate detector, XGBoost + SHAP explainer
│   ├── training/               # Synthetic dataset generator & reproducible training script
│   └── tests/                  # Pytest unit & API test suite
├── database/migrations/        # PostgreSQL Flyway migrations (V1 schema, V2 seed data)
├── monitoring/                 # Prometheus config, alert rules, Grafana provisioning & dashboard
├── k8s/                        # Raw Kubernetes manifests (PVCs, Ingress, HPA, Deployments)
├── helm/claimsphere/           # Helm chart with dev/staging/prod values
├── postman/                    # End-to-end Postman collection
├── docs/                       # Architecture & API documentation
├── .github/workflows/          # Frontend, Backend, AI, and Helm CD GitHub Actions pipelines
├── docker-compose.yml          # Full local stack orchestration
└── .env.example                # Environment variable template
```

---

## Quick Start (Docker Compose)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Build and start all services (PostgreSQL, Kafka, MinIO, Python AI Service, 11 Spring Boot microservices, React Frontend, Prometheus, Grafana):
   ```bash
   docker compose up --build -d
   ```
3. Access the applications:
   - **Frontend Portal:** http://localhost:3000
   - **API Gateway:** http://localhost:8080
   - **Python AI FastAPI Docs:** http://localhost:8000/docs
   - **Prometheus:** http://localhost:9090
   - **Grafana:** http://localhost:3001 (default credentials in `.env.example`)
   - **MinIO Console:** http://localhost:9001

### Demo Accounts (Seeded Synthetic Data)

Password for all demo accounts: `ClaimSphere@2026`

| Role | Email | Portal |
| --- | --- | --- |
| Patient | `patient@claimsphere.io` | `/patient/dashboard` |
| Hospital | `hospital@claimsphere.io` | `/hospital/dashboard` |
| Insurance Reviewer | `reviewer@claimsphere.io` | `/reviewer/dashboard` |
| Administrator | `admin@claimsphere.io` | `/admin/dashboard` |

---

## Local Development & Testing

### Frontend (React + TypeScript + Vitest)
```bash
cd frontend
npm ci
npm run build
npm test
npm run dev
```

### Java Backend (Java 21 + Maven + JUnit/Mockito)
```bash
cd backend
mvn clean verify
```

### Python AI Service (FastAPI + XGBoost + SHAP + Pytest)
```bash
cd ai-service
pip install -r requirements.txt
python -m training.generate_dataset
python -m training.train_model
pytest -v
uvicorn app.main:app --reload --port 8000
```
*Note on Synthetic ML Dataset:* `training/generate_dataset.py` produces a synthetic, de-identified demonstration dataset (`data/synthetic_claims.csv`) solely to make the XGBoost + SHAP pipeline reproducible without proprietary insurer records. Synthetic validation metrics must never be represented as real-world clinical or actuarial performance.

---

## CI/CD & Kubernetes Deployment

- **GitHub Actions Workflows** (`.github/workflows/`):
  - `frontend-ci-cd.yml` — TypeScript check, Vitest, production build, `npm audit`, Trivy scan, SHA-tagged Docker push.
  - `backend-ci-cd.yml` — PostgreSQL migration check, Maven JUnit/Mockito tests, Trivy scan, matrix Docker build/push for all 11 services.
  - `ai-service-ci-cd.yml` — Ruff + Bandit security checks, synthetic model training verification, Pytest, Trivy scan, Docker push.
  - `deploy-cd.yml` + `reusable-helm-deploy.yml` — Multi-environment (`development`, `staging`, `production`) Helm deployment with production approval gate, rollout verification, smoke tests, and automated `helm rollback` on failure.

- **Deploy with Helm manually:**
  ```bash
  helm upgrade --install claimsphere ./helm/claimsphere \
    -n claimsphere-staging --create-namespace \
    -f helm/claimsphere/values.yaml \
    -f helm/claimsphere/values-staging.yaml \
    --set global.imageTag=<GIT_SHA>
  ```

See [docs/architecture.md](docs/architecture.md) and [docs/api.md](docs/api.md) for architecture diagrams and sample payloads.
