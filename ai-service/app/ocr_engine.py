import io
import os
import re
import time
from typing import Any, Dict, List, Optional

import numpy as np
from PIL import Image

_PADDLE_OCR_INSTANCE = None


def _get_paddle_ocr():
    global _PADDLE_OCR_INSTANCE
    if os.getenv("AI_ENABLE_PADDLEOCR", "true").lower() != "true":
        return None
    if _PADDLE_OCR_INSTANCE is None:
        try:
            from paddleocr import PaddleOCR
            _PADDLE_OCR_INSTANCE = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
        except Exception:
            _PADDLE_OCR_INSTANCE = False
    return _PADDLE_OCR_INSTANCE if _PADDLE_OCR_INSTANCE is not False else None


def _extract_images_from_bytes(file_bytes: bytes, filename: str) -> List[Image.Image]:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        try:
            import fitz  # PyMuPDF
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            images = []
            for page in doc[:3]:
                pix = page.get_pixmap(dpi=150)
                images.append(Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB"))
            return images
        except Exception:
            return []
    try:
        return [Image.open(io.BytesIO(file_bytes)).convert("RGB")]
    except Exception:
        return []


def parse_structured_medical_text(raw_text: str) -> Dict[str, Any]:
    invoice_match = re.search(r"(?:Invoice|Inv|Bill)\s*(?:No|Number|#|:)?\s*[:#-]?\s*([A-Z0-9-]{4,30})", raw_text, re.IGNORECASE)
    date_iso = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", raw_text)
    date_us = re.search(r"\b(\d{1,2}/\d{1,2}/20\d{2})\b", raw_text)
    hospital_match = re.search(r"(?:Hospital|Medical Center|Clinic|Provider)\s*[:\-]?\s*([A-Za-z0-9 &.,'-]{4,80})", raw_text, re.IGNORECASE)
    patient_match = re.search(r"(?:Patient Name|Patient)\s*[:\-]?\s*([A-Za-z .'-]{3,60})", raw_text, re.IGNORECASE)
    total_matches = re.findall(r"(?:Total|Amount Due|Grand Total|Net Payable|Bill Amount)\s*[:\-]?\s*\$?\s*([0-9,]+(?:\.[0-9]{1,2})?)", raw_text, re.IGNORECASE)

    extracted_date: Optional[str] = None
    if date_iso:
        extracted_date = date_iso.group(1)
    elif date_us:
        m, d, y = date_us.group(1).split("/")
        extracted_date = f"{y}-{int(m):02d}-{int(d):02d}"

    extracted_total: Optional[float] = None
    if total_matches:
        try:
            extracted_total = float(total_matches[-1].replace(",", ""))
        except ValueError:
            extracted_total = None

    extracted_invoice = invoice_match.group(1).strip() if invoice_match else None
    extracted_hospital = hospital_match.group(1).strip().splitlines()[0] if hospital_match else None
    extracted_patient = patient_match.group(1).strip().splitlines()[0] if patient_match else None

    return {
        "extractedInvoiceNumber": extracted_invoice,
        "extractedDate": extracted_date,
        "extractedHospitalName": extracted_hospital,
        "extractedPatientName": extracted_patient,
        "extractedTotalAmount": extracted_total,
        "extractedFields": {
            "invoiceNumber": extracted_invoice,
            "serviceDate": extracted_date,
            "hospitalName": extracted_hospital,
            "patientName": extracted_patient,
            "totalAmount": extracted_total,
        },
    }


def run_ocr(file_bytes: bytes, filename: str, declared_type: str = "Medical Bill") -> Dict[str, Any]:
    start = time.perf_counter()
    raw_lines: List[str] = []
    confidences: List[float] = []
    engine_used = "paddleocr"

    lower = filename.lower()
    if lower.endswith(".txt"):
        raw_lines = file_bytes.decode("utf-8", errors="ignore").splitlines()
        confidences = [0.99]
        engine_used = "plain-text-parser"
    else:
        ocr = _get_paddle_ocr()
        images = _extract_images_from_bytes(file_bytes, filename)
        if ocr is not None and images:
            for img in images:
                result = ocr.ocr(np.array(img), cls=True)
                if result and result[0]:
                    for line in result[0]:
                        text, score = line[1][0], float(line[1][1])
                        raw_lines.append(text)
                        confidences.append(score)
        elif lower.endswith(".pdf"):
            try:
                import fitz
                doc = fitz.open(stream=file_bytes, filetype="pdf")
                for page in doc[:5]:
                    text = page.get_text("text")
                    if text:
                        raw_lines.extend(text.splitlines())
                engine_used = "pymupdf-text-fallback"
                confidences = [0.91]
            except Exception:
                engine_used = "fallback-metadata"
        else:
            engine_used = "fallback-metadata"

    raw_text = "\n".join(raw_lines).strip()
    if not raw_text:
        # Attempt UTF-8 decode if text-like content was uploaded
        decoded = file_bytes.decode("utf-8", errors="ignore").strip()
        if sum(c.isprintable() for c in decoded[:200]) > 40:
            raw_text = decoded
            confidences = [0.85]
        else:
            raw_text = f"[{declared_type}] Uploaded document: {filename} ({len(file_bytes)} bytes)"
            confidences = [0.72]

    structured = parse_structured_medical_text(raw_text)
    avg_conf = round(float(sum(confidences) / len(confidences)) if confidences else 0.85, 4)
    elapsed_ms = int((time.perf_counter() - start) * 1000)

    return {
        "rawText": raw_text,
        "confidence": avg_conf,
        "engine": engine_used,
        "processingTimeMs": max(elapsed_ms, 1),
        **structured,
    }
