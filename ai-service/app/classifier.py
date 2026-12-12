import os
from typing import Dict, List

CATEGORIES: List[str] = [
    "Medical Bill",
    "Prescription",
    "Discharge Summary",
    "Diagnostic Report",
    "Insurance Form",
]

KEYWORD_PROFILES: Dict[str, List[str]] = {
    "Medical Bill": ["invoice", "bill", "total", "amount due", "charges", "tax", "payable", "room rent", "subtotal"],
    "Prescription": ["rx", "prescription", "dosage", "tablet", "mg", "twice daily", "refill", "pharmacy", "sig"],
    "Discharge Summary": ["discharge", "admission", "hospital course", "condition at discharge", "follow up", "diagnosis", "attending"],
    "Diagnostic Report": ["lab", "radiology", "mri", "ct scan", "hemoglobin", "pathology", "specimen", "reference range"],
    "Insurance Form": ["policy number", "claimant", "subscriber", "authorization", "insurance form", "declaration", "signature"],
}

_HF_PIPELINE = None


def _get_hf_pipeline():
    global _HF_PIPELINE
    if os.getenv("AI_ENABLE_HF_TRANSFORMERS", "false").lower() != "true":
        return None
    if _HF_PIPELINE is None:
        try:
            from transformers import pipeline
            model_name = os.getenv("AI_HF_MODEL_NAME", "facebook/bart-large-mnli")
            _HF_PIPELINE = pipeline("zero-shot-classification", model=model_name)
        except Exception:
            _HF_PIPELINE = False
    return _HF_PIPELINE if _HF_PIPELINE is not False else None


def classify_document(text: str, filename: str = "", declared_type: str = "") -> Dict:
    combined = f"{filename} {text}".strip()
    hf = _get_hf_pipeline()
    if hf is not None and len(combined) > 15:
        result = hf(combined[:1500], candidate_labels=CATEGORIES)
        scores = dict(zip(result["labels"], [round(float(s), 4) for s in result["scores"]]))
        top_label = result["labels"][0]
        return {
            "predictedCategory": top_label,
            "confidence": round(float(result["scores"][0]), 4),
            "scores": scores,
            "engine": "huggingface-transformers",
        }

    lower = combined.lower()
    raw_scores: Dict[str, float] = {}
    for cat, keywords in KEYWORD_PROFILES.items():
        hits = sum(1 for kw in keywords if kw in lower)
        bonus = 0.25 if declared_type and declared_type.lower() == cat.lower() else 0.0
        raw_scores[cat] = 0.2 + hits * 0.35 + bonus

    total = sum(raw_scores.values()) or 1.0
    probs = {k: round(v / total, 4) for k, v in raw_scores.items()}
    best = max(probs, key=probs.get)
    return {
        "predictedCategory": best,
        "confidence": probs[best],
        "scores": probs,
        "engine": "lexical-fallback",
    }
