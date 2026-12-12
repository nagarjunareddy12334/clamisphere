import math
import os
import time
from pathlib import Path
from typing import Any, Dict, List

import joblib
import numpy as np
import pandas as pd
import shap

from training.generate_dataset import FEATURE_COLUMNS
from training.train_model import train_and_save

FEATURE_DESCRIPTIONS = {
    "claim_amount_ratio": "Ratio of claimed amount to annual policy coverage limit",
    "remaining_limit_ratio": "Fraction of annual coverage limit still remaining",
    "policy_valid": "Whether policy active status, dates, and limits validated",
    "duplicate_signal_count": "Number of duplicate claim/document/invoice signals found",
    "missing_document_count": "Missing supporting medical documentation count",
    "in_network_hospital": "Whether provider is a verified in-network hospital",
    "recent_submission_count": "Number of claims submitted by patient in last 30 days",
    "claimed_amount_log": "Log-scaled claimed dollar amount",
}

_MODEL_ARTIFACT = None
_SHAP_EXPLAINER = None


def _load_model_and_explainer():
    global _MODEL_ARTIFACT, _SHAP_EXPLAINER
    if _MODEL_ARTIFACT is None:
        default_path = Path(__file__).resolve().parent.parent / "models" / "risk_model.joblib"
        model_path = Path(os.getenv("AI_RISK_MODEL_PATH", str(default_path)))
        if model_path.exists():
            _MODEL_ARTIFACT = joblib.load(model_path)
        else:
            _MODEL_ARTIFACT = train_and_save(model_path)
        _SHAP_EXPLAINER = shap.TreeExplainer(_MODEL_ARTIFACT["model"])
    return _MODEL_ARTIFACT, _SHAP_EXPLAINER


def _build_feature_row(payload: Dict[str, Any]) -> pd.DataFrame:
    claimed_amount = float(payload.get("claimedAmount") or 0.0)
    annual_limit = max(float(payload.get("annualCoverageLimit") or 250000.0), 1.0)
    utilized_amount = float(payload.get("utilizedAmount") or 0.0)
    policy_valid = 1 if payload.get("policyValid", True) else 0
    dup_count = int(payload.get("duplicateSignalCount") or (1 if payload.get("duplicateFlagged") else 0))
    missing_docs = int(payload.get("missingDocumentCount") or 0)
    in_network = 1 if payload.get("inNetworkHospital", True) else 0
    recent_count = int(payload.get("recentSubmissionCount30d") or 0)

    row = {
        "claim_amount_ratio": round(min(claimed_amount / annual_limit, 2.0), 4),
        "remaining_limit_ratio": round(max(0.0, (annual_limit - utilized_amount) / annual_limit), 4),
        "policy_valid": policy_valid,
        "duplicate_signal_count": dup_count,
        "missing_document_count": missing_docs,
        "in_network_hospital": in_network,
        "recent_submission_count": recent_count,
        "claimed_amount_log": round(math.log1p(max(claimed_amount, 0.0)), 4),
    }
    return pd.DataFrame([row], columns=FEATURE_COLUMNS)


def _categorize_score(score: float) -> str:
    if score >= 80:
        return "CRITICAL"
    if score >= 60:
        return "HIGH"
    if score >= 35:
        return "MEDIUM"
    return "LOW"


def assess_and_explain(payload: Dict[str, Any]) -> Dict[str, Any]:
    start = time.perf_counter()
    artifact, explainer = _load_model_and_explainer()
    model = artifact["model"]

    features_df = _build_feature_row(payload)
    prob_high_risk = float(model.predict_proba(features_df)[0][1])
    risk_score = round(prob_high_risk * 100.0, 2)
    risk_category = _categorize_score(risk_score)

    shap_values_raw = explainer.shap_values(features_df)
    if isinstance(shap_values_raw, list):
        shap_vals = np.asarray(shap_values_raw[1][0], dtype=float)
        base_val = float(np.asarray(explainer.expected_value[1]).item())
    else:
        shap_vals = np.asarray(shap_values_raw[0], dtype=float)
        ev = np.asarray(explainer.expected_value)
        base_val = float(ev.flatten()[0])

    explanations: List[Dict[str, Any]] = []
    for idx, col in enumerate(FEATURE_COLUMNS):
        sv = float(shap_vals[idx])
        val = float(features_df.iloc[0][col])
        explanations.append({
            "feature": col,
            "value": round(val, 4),
            "shap_value": round(sv, 4),
            "impact": "INCREASES_RISK" if sv > 0 else "DECREASES_RISK",
            "description": FEATURE_DESCRIPTIONS.get(col, col),
        })
    explanations.sort(key=lambda e: abs(e["shap_value"]), reverse=True)

    indicators: List[str] = []
    row0 = features_df.iloc[0]
    if row0["duplicate_signal_count"] > 0:
        indicators.append(f"Potential duplicate indicators detected ({int(row0['duplicate_signal_count'])})")
    if row0["policy_valid"] == 0:
        indicators.append("Policy validation warning or coverage limit discrepancy")
    if row0["missing_document_count"] > 0:
        indicators.append(f"Missing {int(row0['missing_document_count'])} supporting medical document(s)")
    if row0["claim_amount_ratio"] > 0.35:
        indicators.append(f"High claim-to-annual-limit ratio ({row0['claim_amount_ratio']:.0%})")
    if row0["in_network_hospital"] == 0:
        indicators.append("Out-of-network or unverified hospital provider")
    if row0["recent_submission_count"] >= 3:
        indicators.append(f"Elevated 30-day submission frequency ({int(row0['recent_submission_count'])} claims)")
    if not indicators:
        indicators.append("No major anomaly indicators detected")

    advisory_summary = (
        f"Advisory Only (Human Reviewer Decision Required): XGBoost risk score is {risk_score}/100 ({risk_category}). "
        f"Top driver: {explanations[0]['description']} ({explanations[0]['impact']})."
    )
    elapsed_ms = max(int((time.perf_counter() - start) * 1000), 1)

    return {
        "riskScore": risk_score,
        "riskCategory": risk_category,
        "modelVersion": artifact["model_version"],
        "detectedIndicators": indicators,
        "shapBaseValue": round(base_val, 4),
        "shapExplanations": explanations,
        "advisorySummary": advisory_summary,
        "syntheticDataNotice": artifact.get("disclaimer"),
        "processingTimeMs": elapsed_ms,
    }
