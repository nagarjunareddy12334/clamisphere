from datetime import date
from typing import Any, Dict, List


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return date.fromisoformat(val[:10])
    except ValueError:
        return None


def detect_duplicates(payload: Dict[str, Any], threshold: float = 0.70) -> Dict[str, Any]:
    claim_number = (payload.get("claimNumber") or "").strip().lower()
    invoice_number = (payload.get("invoiceNumber") or "").strip().lower()
    patient_id = str(payload.get("patientId") or "")
    hospital_id = str(payload.get("hospitalId") or "")
    claimed_amount = float(payload.get("claimedAmount") or 0.0)
    service_date = _parse_date(payload.get("serviceDate"))
    fingerprints = set(payload.get("documentFingerprints") or [])

    matches: List[Dict[str, Any]] = []

    for existing in payload.get("existingClaims") or []:
        score = 0.0
        signals: List[str] = []

        ex_claim_num = (existing.get("claimNumber") or "").strip().lower()
        ex_invoice = (existing.get("invoiceNumber") or "").strip().lower()
        ex_patient = str(existing.get("patientId") or "")
        ex_hospital = str(existing.get("hospitalId") or "")
        ex_amount = float(existing.get("claimedAmount") or 0.0)
        ex_date = _parse_date(existing.get("serviceDate"))
        ex_prints = set(existing.get("documentFingerprints") or [])

        if claim_number and ex_claim_num and claim_number == ex_claim_num:
            score += 0.95
            signals.append(f"Exact claim reference match ({ex_claim_num})")

        if invoice_number and ex_invoice and invoice_number == ex_invoice:
            score += 0.55
            signals.append(f"Matching invoice number ({existing.get('invoiceNumber')})")

        overlap_prints = fingerprints.intersection(ex_prints)
        if overlap_prints:
            score += 0.60
            signals.append(f"Identical SHA-256 document fingerprint ({len(overlap_prints)} file(s))")

        if patient_id and ex_patient == patient_id:
            score += 0.20
            signals.append("Same patient identifier")

        if hospital_id and ex_hospital and ex_hospital == hospital_id:
            score += 0.10
            signals.append("Same hospital provider")

        if claimed_amount > 0 and ex_amount > 0:
            diff_ratio = abs(claimed_amount - ex_amount) / max(claimed_amount, ex_amount)
            if diff_ratio <= 0.03:
                score += 0.20
                signals.append(f"Near-identical claim amount (${ex_amount:,.2f})")

        if service_date and ex_date and abs((service_date - ex_date).days) <= 2:
            score += 0.15
            signals.append(f"Service date within 2 days ({ex_date.isoformat()})")

        capped_score = round(min(score, 0.9999), 4)
        if capped_score >= threshold or overlap_prints or (invoice_number and ex_invoice == invoice_number):
            matches.append({
                "matchedClaimId": existing.get("claimId"),
                "matchedClaimNumber": existing.get("claimNumber"),
                "similarityScore": capped_score,
                "signals": signals,
                "reason": "; ".join(signals) if signals else "Multiple overlapping claim attributes",
            })

    matches.sort(key=lambda m: m["similarityScore"], reverse=True)
    return {
        "duplicateFlagged": len(matches) > 0,
        "matchCount": len(matches),
        "matches": matches[:10],
    }
