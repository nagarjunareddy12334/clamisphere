import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  CopyCheck,
  Download,
  FileSearch,
  MessageSquareWarning,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ShapExplanationItem } from '../../types';

export const ReviewerClaimWorkspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [claim, setClaim] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'REQUEST_CLARIFICATION' | 'FORWARD_INVESTIGATION'>('APPROVE');
  const [approvedAmount, setApprovedAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runningAi, setRunningAi] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    api
      .get(`/claims/${id}`)
      .then((res) => {
        const d = unwrap<any>(res);
        setClaim(d);
        setApprovedAmount(String(d.approved_amount ?? d.claimed_amount ?? ''));
        if (d.documents?.length && !selectedDocId) {
          setSelectedDocId(d.documents[0].id);
        }
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!selectedDocId) return;
    let revoked = false;
    api
      .get(`/documents/${selectedDocId}/download?inline=true`, { responseType: 'blob' })
      .then((res) => {
        if (revoked) return;
        const url = URL.createObjectURL(res.data);
        setPreviewUrl(url);
      })
      .catch(() => setPreviewUrl(null));
    return () => {
      revoked = true;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [selectedDocId]);

  const handleRerunAi = async () => {
    if (!id) return;
    setRunningAi(true);
    try {
      await api.post(`/claims/${id}/trigger-ai`);
      notify('AI OCR, duplicate & SHAP risk analysis refreshed', 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setRunningAi(false);
    }
  };

  const executeReviewDecision = async () => {
    if (!id) return;
    setConfirmOpen(false);
    setSubmitting(true);
    try {
      await api.post(`/claims/${id}/review`, {
        action: actionType,
        remarks,
        approvedAmount: actionType === 'APPROVE' ? Number(approvedAmount) : null,
      });
      notify(`Decision recorded: ${actionType.replace(/_/g, ' ')}`, 'success');
      setRemarks('');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarks.trim()) {
      notify('Remarks / reason is required before submitting review action.', 'error');
      return;
    }
    setConfirmOpen(true);
  };

  if (loading || !claim) {
    return <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">Loading claim workspace...</div>;
  }

  const activeDoc = (claim.documents || []).find((d: any) => d.id === selectedDocId) || claim.documents?.[0];
  const risk = claim.riskAssessment;
  const shapData: ShapExplanationItem[] = risk?.shap_explanations
    ? typeof risk.shap_explanations === 'string'
      ? JSON.parse(risk.shap_explanations)
      : risk.shap_explanations
    : [];
  const indicators: string[] = risk?.detected_indicators
    ? typeof risk.detected_indicators === 'string'
      ? JSON.parse(risk.detected_indicators)
      : risk.detected_indicators
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/reviewer/queue')} className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">{claim.claim_number}</h1>
              <StatusBadge value={claim.status} />
              <StatusBadge value={claim.priority} />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Patient: <strong>{claim.patient_name}</strong> ({claim.medical_record_number}) • Hospital: <strong>{claim.hospital_display_name || 'N/A'}</strong>
            </p>
          </div>
        </div>
        <button
          onClick={handleRerunAi}
          disabled={runningAi}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 text-xs font-semibold"
        >
          <Sparkles className="w-4 h-4" />
          {runningAi ? 'Running AI Pipeline...' : 'Re-run AI Analysis'}
        </button>
      </div>

      {/* Human Governance Notice */}
      <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex items-start gap-3 text-xs text-sky-900">
        <ShieldCheck className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">AI Advisory Notice:</span> OCR extractions, document classifications, duplicate flags, and XGBoost/SHAP risk scores are strictly decision-support tools. Only an authorized human reviewer can approve, reject, or forward claims.
        </div>
      </div>

      {/* Policy & Duplicate Overview */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className={`rounded-2xl border p-5 ${claim.policy_valid ? 'bg-emerald-50/50 border-emerald-200' : 'bg-rose-50/60 border-rose-200'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-slate-900">Policy & Coverage Validation</span>
            <StatusBadge value={claim.policy_valid ? 'VALID' : 'WARNING'} />
          </div>
          <p className="text-xs text-slate-700 mb-2">{claim.policy_validation_notes || 'Pending validation'}</p>
          <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-black/10">
            <div><span className="text-slate-500 block">Policy #</span><strong>{claim.policy_number}</strong></div>
            <div><span className="text-slate-500 block">Annual Limit</span><strong>{formatCurrency(claim.annual_coverage_limit)}</strong></div>
            <div><span className="text-slate-500 block">Claimed</span><strong>{formatCurrency(claim.claimed_amount)}</strong></div>
          </div>
        </div>

        <div className={`rounded-2xl border p-5 ${claim.duplicate_flagged ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CopyCheck className="w-4 h-4 text-amber-600" /> Duplicate Claim Detection
            </span>
            <StatusBadge value={claim.duplicate_flagged ? 'HIGH' : 'LOW'} />
          </div>
          {claim.duplicates?.length ? (
            <div className="space-y-2 text-xs">
              {claim.duplicates.map((d: any) => (
                <div key={d.id} className="p-2.5 rounded-xl bg-white border border-amber-200">
                  <div className="font-semibold text-amber-900">
                    Matched {d.matched_claim_number} ({Math.round(Number(d.similarity_score) * 100)}% similarity)
                  </div>
                  <div className="text-slate-600 mt-0.5">{d.match_reason}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No duplicate invoice numbers, SHA-256 document fingerprints, or overlapping claims detected.</p>
          )}
        </div>
      </div>

      {/* ML Risk Score + SHAP Explainability */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Brain className="w-5 h-5 text-brand-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">ML Risk Assessment & SHAP Feature Attribution</h2>
              <p className="text-xs text-slate-500">Model: {risk?.model_version || 'Not yet scored'} • Advisory only</p>
            </div>
          </div>
          {risk && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-slate-500">Risk Score</div>
                <div className="text-2xl font-extrabold text-slate-900">{risk.risk_score} / 100</div>
              </div>
              <StatusBadge value={risk.risk_category} />
            </div>
          )}
        </div>

        {risk ? (
          <div className="grid lg:grid-cols-5 gap-6 pt-2">
            <div className="lg:col-span-2 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Detected Risk Indicators</div>
              <ul className="space-y-2">
                {indicators.map((ind, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>{ind}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-600 italic">{risk.advisory_summary}</p>
            </div>
            <div className="lg:col-span-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                SHAP Contributions (+ Increases Risk / - Decreases Risk)
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shapData} layout="vertical" margin={{ left: 30, right: 20 }}>
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="feature" type="category" width={140} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <ReferenceLine x={0} stroke="#64748b" />
                    <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                      {shapData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.shap_value > 0 ? '#e11d48' : '#059669'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-500 py-4">Click &quot;Re-run AI Analysis&quot; to generate XGBoost &amp; SHAP scores.</div>
        )}
      </div>

      {/* Side-by-Side Document vs OCR Comparison */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-brand-600" />
            Original Document vs PaddleOCR Extraction
          </h2>
          <div className="flex flex-wrap gap-2">
            {(claim.documents || []).map((doc: any) => (
              <button
                key={doc.id}
                onClick={() => setSelectedDocId(doc.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  activeDoc?.id === doc.id
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {doc.original_filename}
              </button>
            ))}
          </div>
        </div>

        {activeDoc ? (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 min-h-[320px] flex flex-col">
              <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Original Upload ({activeDoc.declared_document_type})</span>
                {previewUrl && (
                  <a href={previewUrl} download={activeDoc.original_filename} className="inline-flex items-center gap-1 text-brand-600 font-semibold">
                    <Download className="w-3.5 h-3.5" /> Download
                  </a>
                )}
              </div>
              <div className="flex-1 p-3 flex items-center justify-center">
                {previewUrl && activeDoc.content_type?.startsWith('image/') ? (
                  <img src={previewUrl} alt={activeDoc.original_filename} className="max-h-80 object-contain rounded" />
                ) : previewUrl && activeDoc.content_type === 'application/pdf' ? (
                  <iframe src={previewUrl} title={activeDoc.original_filename} className="w-full h-80 rounded border-0" />
                ) : (
                  <div className="text-xs text-slate-500 text-center p-4">
                    Preview ready for download ({activeDoc.content_type}, {Math.round(activeDoc.file_size_bytes / 1024)} KB)
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 rounded-xl bg-brand-50 border border-brand-200 text-xs">
                <span>AI Classification: <strong>{activeDoc.ai_predicted_type || activeDoc.declared_document_type}</strong></span>
                <span>Confidence: <strong>{activeDoc.ai_classification_confidence ? `${Math.round(Number(activeDoc.ai_classification_confidence) * 100)}%` : 'N/A'}</strong></span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">OCR Invoice #</span>
                  <strong className="text-slate-900">{activeDoc.extracted_invoice_number || 'Not detected'}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">OCR Total Amount</span>
                  <strong className="text-slate-900">{activeDoc.extracted_total_amount ? formatCurrency(activeDoc.extracted_total_amount) : 'Not detected'}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">OCR Hospital Name</span>
                  <strong className="text-slate-900">{activeDoc.extracted_hospital_name || 'Not detected'}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">OCR Service Date</span>
                  <strong className="text-slate-900">{activeDoc.extracted_date || 'Not detected'}</strong>
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1">
                  Raw OCR Text (Confidence: {activeDoc.ocr_confidence ? `${Math.round(Number(activeDoc.ocr_confidence) * 100)}%` : 'N/A'})
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-xs overflow-auto max-h-40 whitespace-pre-wrap">
                  {activeDoc.raw_text || 'No OCR text extracted yet.'}
                </pre>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-500">No documents uploaded for this claim.</div>
        )}
      </div>

      {/* Human Reviewer Adjudication & History */}
      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleSubmitForm} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Reviewer Adjudication Decision</h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'APPROVE', label: 'Approve Claim', icon: <CheckCircle2 className="w-4 h-4" /> },
              { id: 'REJECT', label: 'Reject Claim', icon: <XCircle className="w-4 h-4" /> },
              { id: 'REQUEST_CLARIFICATION', label: 'Request Docs', icon: <MessageSquareWarning className="w-4 h-4" /> },
              { id: 'FORWARD_INVESTIGATION', label: 'Investigate', icon: <SearchCheck className="w-4 h-4" /> },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActionType(opt.id as any)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                  actionType === opt.id
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.icon} {opt.label}
              </button>
            ))}
          </div>

          {actionType === 'APPROVE' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approved Amount (Max {formatCurrency(claim.claimed_amount)})
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={claim.claimed_amount}
                required
                value={approvedAmount}
                onChange={(e) => setApprovedAmount(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {actionType === 'REJECT' ? 'Mandatory Rejection Reason *' : 'Reviewer Remarks *'}
            </label>
            <textarea
              required
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Document verification notes, policy alignment, or reason for decision..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-2.5 rounded-xl text-white text-sm font-semibold ${
              actionType === 'REJECT' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-600 hover:bg-brand-700'
            }`}
          >
            {submitting ? 'Recording Decision...' : `Submit ${actionType.replace(/_/g, ' ')}`}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Review History & Audit Trail</h2>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {(claim.reviews || []).length === 0 ? (
              <p className="text-xs text-slate-500">No reviewer actions recorded yet.</p>
            ) : (
              claim.reviews.map((r: any) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{r.action.replace(/_/g, ' ')} ({r.reviewer_name})</span>
                    <span>{new Date(r.created_at).toLocaleString()}</span>
                  </div>
                  <div className="text-slate-600">{r.remarks}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`Confirm ${actionType.replace(/_/g, ' ')}`}
        message={`Are you sure you want to record ${actionType.replace(/_/g, ' ')} for claim ${claim.claim_number}?`}
        danger={actionType === 'REJECT'}
        onConfirm={executeReviewDecision}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
