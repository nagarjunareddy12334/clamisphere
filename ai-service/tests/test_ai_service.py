import os
from fastapi.testclient import TestClient

os.environ["AI_ENABLE_PADDLEOCR"] = "false"
os.environ["AI_ENABLE_HF_TRANSFORMERS"] = "false"
os.environ["AI_SERVICE_API_KEY"] = "test-key"

from app.main import app  # noqa: E402

client = TestClient(app)
HEADERS = {"X-AI-API-Key": "test-key"}


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "UP"


def test_ocr_extracts_invoice_and_total():
    sample_bill = (
        b"Hospital: Metro Care General Hospital\n"
        b"Patient Name: Aarav Sharma\n"
        b"Invoice Number: INV-MC-2026-9910\n"
        b"Date: 2026-11-15\n"
        b"Total Amount Due: $4,250.75\n"
    )
    resp = client.post(
        "/api/v1/ai/ocr",
        headers=HEADERS,
        files={"file": ("medical_bill.txt", sample_bill, "text/plain")},
        data={"declared_type": "Medical Bill"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["extractedInvoiceNumber"] == "INV-MC-2026-9910"
    assert data["extractedDate"] == "2026-11-15"
    assert data["extractedTotalAmount"] == 4250.75
    assert "Metro Care General Hospital" in (data["extractedHospitalName"] or "")


def test_document_classification():
    resp = client.post(
        "/api/v1/ai/classify",
        headers=HEADERS,
        json={
            "text": "Rx Amoxicillin 500mg tablet twice daily for 7 days. Pharmacy refill 0.",
            "filename": "rx_note.pdf",
            "declaredType": "Prescription",
        },
    )
    assert resp.status_code == 200
    assert resp.json()["predictedCategory"] == "Prescription"


def test_duplicate_detection_flags_matching_invoice_and_fingerprint():
    resp = client.post(
        "/api/v1/ai/duplicate-check",
        headers=HEADERS,
        json={
            "claimId": "c-new",
            "claimNumber": "CLM-2026-0099",
            "patientId": "pat-1",
            "hospitalId": "hosp-1",
            "invoiceNumber": "INV-881",
            "claimedAmount": 1200.0,
            "serviceDate": "2026-11-10",
            "documentFingerprints": ["abc123sha"],
            "existingClaims": [
                {
                    "claimId": "c-old",
                    "claimNumber": "CLM-2026-0050",
                    "patientId": "pat-1",
                    "hospitalId": "hosp-1",
                    "invoiceNumber": "INV-881",
                    "claimedAmount": 1200.0,
                    "serviceDate": "2026-11-10",
                    "documentFingerprints": ["abc123sha"],
                }
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["duplicateFlagged"] is True
    assert data["matchCount"] == 1
    assert data["matches"][0]["matchedClaimNumber"] == "CLM-2026-0050"


def test_risk_assessment_and_shap_explainability():
    resp = client.post(
        "/api/v1/ai/explain",
        headers=HEADERS,
        json={
            "claimId": "c-risk-1",
            "claimedAmount": 145000.0,
            "annualCoverageLimit": 250000.0,
            "utilizedAmount": 50000.0,
            "policyValid": False,
            "duplicateFlagged": True,
            "duplicateSignalCount": 2,
            "missingDocumentCount": 2,
            "inNetworkHospital": False,
            "recentSubmissionCount30d": 4,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert 0 <= data["riskScore"] <= 100
    assert data["riskCategory"] in {"MEDIUM", "HIGH", "CRITICAL"}
    assert len(data["shapExplanations"]) == 8
    assert "Advisory Only" in data["advisorySummary"]
