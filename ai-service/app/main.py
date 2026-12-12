import os
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from prometheus_fastapi_instrumentator import Instrumentator
from pydantic import BaseModel, Field

from app.classifier import classify_document
from app.duplicate_detector import detect_duplicates
from app.ocr_engine import run_ocr
from app.risk_explainer import assess_and_explain

app = FastAPI(
    title="ClaimSphere AI/ML Service",
    description="PaddleOCR extraction, Hugging Face document classification, duplicate detection, XGBoost risk scoring, and SHAP explainability. Advisory only.",
    version="1.0.0",
)

Instrumentator().instrument(app).expose(app, endpoint="/metrics")


def verify_api_key(x_ai_api_key: Optional[str] = Header(default=None)) -> None:
    expected = os.getenv("AI_SERVICE_API_KEY", "")
    if expected and x_ai_api_key != expected:
        raise HTTPException(status_code=401, detail="Invalid AI service API key")


class ClassifyRequest(BaseModel):
    text: str = ""
    filename: str = ""
    declaredType: str = ""


class DuplicateCheckRequest(BaseModel):
    claimId: str
    claimNumber: Optional[str] = None
    patientId: str
    hospitalId: Optional[str] = None
    invoiceNumber: Optional[str] = None
    claimedAmount: float = 0.0
    serviceDate: Optional[str] = None
    documentFingerprints: List[str] = Field(default_factory=list)
    existingClaims: List[Dict[str, Any]] = Field(default_factory=list)


class RiskRequest(BaseModel):
    claimId: Optional[str] = None
    claimedAmount: float = Field(ge=0.0)
    annualCoverageLimit: float = Field(default=250000.0, gt=0.0)
    utilizedAmount: float = Field(default=0.0, ge=0.0)
    policyValid: bool = True
    duplicateFlagged: bool = False
    duplicateSignalCount: int = 0
    documentCount: int = 1
    missingDocumentCount: int = 0
    inNetworkHospital: bool = True
    recentSubmissionCount30d: int = 0


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "UP", "service": "claimsphere-ai-service"}


@app.post("/api/v1/ai/ocr", dependencies=[Depends(verify_api_key)])
async def ocr_endpoint(
    file: UploadFile = File(...),
    declared_type: str = Form(default="Medical Bill"),
) -> Dict[str, Any]:
    content = await file.read()
    return run_ocr(content, file.filename or "document.bin", declared_type)


@app.post("/api/v1/ai/classify", dependencies=[Depends(verify_api_key)])
def classify_endpoint(req: ClassifyRequest) -> Dict[str, Any]:
    return classify_document(req.text, req.filename, req.declaredType)


@app.post("/api/v1/ai/duplicate-check", dependencies=[Depends(verify_api_key)])
def duplicate_check_endpoint(req: DuplicateCheckRequest) -> Dict[str, Any]:
    return detect_duplicates(req.model_dump())


@app.post("/api/v1/ai/risk-assess", dependencies=[Depends(verify_api_key)])
def risk_assess_endpoint(req: RiskRequest) -> Dict[str, Any]:
    result = assess_and_explain(req.model_dump())
    return {
        "riskScore": result["riskScore"],
        "riskCategory": result["riskCategory"],
        "modelVersion": result["modelVersion"],
        "detectedIndicators": result["detectedIndicators"],
        "advisorySummary": result["advisorySummary"],
        "processingTimeMs": result["processingTimeMs"],
    }


@app.post("/api/v1/ai/explain", dependencies=[Depends(verify_api_key)])
def explain_endpoint(req: RiskRequest) -> Dict[str, Any]:
    return assess_and_explain(req.model_dump())
