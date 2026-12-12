import React, { useEffect, useState } from 'react';
import { CreditCard, FileText, MessageSquarePlus, Upload, X } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../api/client';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from './StatusBadge';

interface ClaimDetailModalProps {
  claimId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
  allowClarificationResponse?: boolean;
}

export const ClaimDetailModal: React.FC<ClaimDetailModalProps> = ({
  claimId,
  onClose,
  onUpdated,
  allowClarificationResponse = true,
}) => {
  const { notify } = useToast();
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [clarifyNotes, setClarifyNotes] = useState('');
  const [extraFile, setExtraFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = () => {
    if (!claimId) return;
    setLoading(true);
    api
      .get(`/claims/${claimId}`)
      .then((res) => setDetail(unwrap(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDetail();
  }, [claimId]);

  if (!claimId) return null;

  const handleDownload = async (docId: string, filename: string) => {
    try {
      const res = await api.get(`/documents/${docId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleClarifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyNotes.trim()) return;
    setSubmitting(true);
    try {
      if (extraFile) {
        const fd = new FormData();
        fd.append('claimId', claimId);
        fd.append('declaredDocumentType', 'Medical Bill');
        fd.append('file', extraFile);
        await api.post('/documents/upload', fd);
      }
      await api.post(`/claims/${claimId}/clarify-response`, { responseNotes: clarifyNotes });
      notify('Clarification response submitted for review', 'success');
      setClarifyNotes('');
      setExtraFile(null);
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {detail ? `Claim ${detail.claim_number}` : 'Claim Details'}
            </h2>
            {detail && <p className="text-xs text-slate-500">Policy {detail.policy_number} • {detail.category_name}</p>}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading || !detail ? (
            <div className="text-center py-12 text-slate-500 text-sm">Loading claim dossier...</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Status</div>
                  <div className="mt-1"><StatusBadge value={detail.status} /></div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Claimed Amount</div>
                  <div className="text-base font-bold text-slate-900 mt-1">{formatCurrency(detail.claimed_amount)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Approved Amount</div>
                  <div className="text-base font-bold text-emerald-700 mt-1">
                    {detail.approved_amount ? formatCurrency(detail.approved_amount) : 'Pending'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Hospital</div>
                  <div className="text-sm font-semibold text-slate-900 mt-1 truncate">{detail.hospital_display_name || 'N/A'}</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <div className="font-semibold text-slate-800">Clinical & Billing Summary</div>
                  <p><span className="text-slate-500">Diagnosis:</span> {detail.diagnosis_code ? `[${detail.diagnosis_code}] ` : ''}{detail.diagnosis_description}</p>
                  <p><span className="text-slate-500">Service Date:</span> {detail.service_date}</p>
                  <p><span className="text-slate-500">Invoice #:</span> {detail.invoice_number || 'N/A'}</p>
                  <p><span className="text-slate-500">Policy Check:</span> {detail.policy_validation_notes || 'Pending'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <div className="font-semibold text-slate-800">Reviewer Remarks & Payment</div>
                  <p><span className="text-slate-500">Reviewer Notes:</span> {detail.reviewer_remarks || 'No reviewer remarks yet'}</p>
                  {detail.rejection_reason && (
                    <p className="text-rose-700"><span className="font-semibold">Rejection Reason:</span> {detail.rejection_reason}</p>
                  )}
                  {detail.payment && (
                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                        <CreditCard className="w-3.5 h-3.5" /> Settlement {detail.payment.status} ({detail.payment.payment_reference})
                      </div>
                      <div>Net Paid: <strong>{formatCurrency(detail.payment.net_settlement_amount)}</strong> (Deductible: {formatCurrency(detail.payment.deductible_applied)}, Co-pay: {formatCurrency(detail.payment.co_pay_applied)})</div>
                    </div>
                  )}
                </div>
              </div>

              {allowClarificationResponse && detail.status === 'CLARIFICATION_REQUESTED' && (
                <form onSubmit={handleClarifySubmit} className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                    <MessageSquarePlus className="w-4 h-4" />
                    Clarification Requested by Reviewer
                  </div>
                  <p className="text-xs text-amber-800">{detail.reviewer_remarks}</p>
                  <textarea
                    required
                    rows={3}
                    value={clarifyNotes}
                    onChange={(e) => setClarifyNotes(e.target.value)}
                    placeholder="Enter your clarification details or explanation..."
                    className="w-full rounded-xl border border-amber-300 bg-white p-3 text-sm"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <Upload className="w-4 h-4 text-brand-600" />
                      <span>{extraFile ? extraFile.name : 'Attach supporting document (optional)'}</span>
                      <input type="file" className="hidden" onChange={(e) => setExtraFile(e.target.files?.[0] || null)} />
                    </label>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                    >
                      {submitting ? 'Submitting...' : 'Submit Clarification Response'}
                    </button>
                  </div>
                </form>
              )}

              <div>
                <h3 className="text-sm font-semibold text-slate-800 mb-2">Uploaded Medical Documents ({detail.documents?.length || 0})</h3>
                <div className="space-y-2">
                  {(detail.documents || []).map((doc: any) => (
                    <div key={doc.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 text-sm">
                      <div className="flex items-center gap-3">
                        <FileText className="w-4 h-4 text-brand-600" />
                        <div>
                          <div className="font-medium text-slate-900">{doc.original_filename}</div>
                          <div className="text-xs text-slate-500">
                            Declared: {doc.declared_document_type}
                            {doc.ai_predicted_type ? ` • AI Classified: ${doc.ai_predicted_type}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDownload(doc.id, doc.original_filename)}
                        className="text-xs font-semibold text-brand-600 hover:underline"
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800 mb-2">Claim Lifecycle Timeline</h3>
                <div className="space-y-2 border-l-2 border-brand-200 pl-4">
                  {(detail.statusHistory || []).map((h: any) => (
                    <div key={h.id} className="text-xs">
                      <div className="font-semibold text-slate-800">
                        {h.from_status ? `${h.from_status} → ` : ''}{h.to_status}
                      </div>
                      <div className="text-slate-500">{h.change_reason} • {new Date(h.changed_at).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
