import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Sparkles, Trash2, Upload } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { PatientPolicy } from '../../types';

interface StagedFile {
  file: File;
  declaredDocumentType: string;
}

const DOC_TYPES = ['Medical Bill', 'Prescription', 'Discharge Summary', 'Diagnostic Report', 'Insurance Form'];

export const PatientSubmitClaim: React.FC = () => {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [policies, setPolicies] = useState<PatientPolicy[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    patientPolicyId: '',
    categoryId: '',
    hospitalId: '',
    hospitalNameText: '',
    invoiceNumber: '',
    serviceDate: new Date().toISOString().slice(0, 10),
    admissionDate: '',
    dischargeDate: '',
    diagnosisCode: '',
    diagnosisDescription: '',
    treatmentSummary: '',
    claimedAmount: '',
    priority: 'NORMAL',
  });

  useEffect(() => {
    Promise.all([api.get('/policies/my'), api.get('/categories'), api.get('/hospitals')])
      .then(([pRes, cRes, hRes]) => {
        const pols = unwrap<PatientPolicy[]>(pRes);
        const cats = unwrap<any[]>(cRes);
        const hosps = unwrap<any[]>(hRes);
        setPolicies(pols);
        setCategories(cats);
        setHospitals(hosps);
        setForm((prev) => ({
          ...prev,
          patientPolicyId: pols[0]?.id || '',
          categoryId: cats[0]?.id ? String(cats[0].id) : '',
          hospitalId: hosps[0]?.id || '',
        }));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

  const handleFileAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setStagedFiles((prev) => [
      ...prev,
      ...files.map((file) => ({ file, declaredDocumentType: 'Medical Bill' })),
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientPolicyId) {
      notify('Please enroll in an insurance policy before submitting a claim.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const claimRes = await api.post('/claims', {
        patientPolicyId: form.patientPolicyId,
        categoryId: Number(form.categoryId),
        hospitalId: form.hospitalId || null,
        hospitalNameText: form.hospitalNameText || null,
        invoiceNumber: form.invoiceNumber || null,
        serviceDate: form.serviceDate,
        admissionDate: form.admissionDate || null,
        dischargeDate: form.dischargeDate || null,
        diagnosisCode: form.diagnosisCode || null,
        diagnosisDescription: form.diagnosisDescription,
        treatmentSummary: form.treatmentSummary || null,
        claimedAmount: Number(form.claimedAmount),
        priority: form.priority,
      });
      const created = unwrap<any>(claimRes);

      for (const item of stagedFiles) {
        const fd = new FormData();
        fd.append('claimId', created.id);
        fd.append('declaredDocumentType', item.declaredDocumentType);
        fd.append('file', item.file);
        await api.post('/documents/upload', fd);
      }

      await api.post(`/claims/${created.id}/trigger-ai`);
      notify(`Claim ${created.claim_number} submitted & AI verification completed!`, 'success');
      navigate('/patient/claims');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Submit New Insurance Claim</h1>
        <p className="text-sm text-slate-500">Upload medical bills, prescriptions, and discharge summaries for automated OCR & policy check.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Insurance Policy *</label>
            <select
              required
              value={form.patientPolicyId}
              onChange={(e) => setForm({ ...form, patientPolicyId: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            >
              {policies.length === 0 && <option value="">No active policies</option>}
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policy_number} — {p.policy_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Claim Category *</label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Provider</label>
            <select
              value={form.hospitalId}
              onChange={(e) => setForm({ ...form, hospitalId: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            >
              <option value="">Other / Out-of-Network</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
            <input
              type="text"
              placeholder="INV-2026-0042"
              value={form.invoiceNumber}
              onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Service Date *</label>
            <input
              type="date"
              required
              value={form.serviceDate}
              onChange={(e) => setForm({ ...form, serviceDate: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Claimed Amount (USD) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              placeholder="2500.00"
              value={form.claimedAmount}
              onChange={(e) => setForm({ ...form, claimedAmount: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ICD-10 Diagnosis Code</label>
            <input
              type="text"
              placeholder="e.g., J18.9"
              value={form.diagnosisCode}
              onChange={(e) => setForm({ ...form, diagnosisCode: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            >
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent (Emergency)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Diagnosis Description *</label>
            <input
              type="text"
              required
              placeholder="Clinical diagnosis summary..."
              value={form.diagnosisDescription}
              onChange={(e) => setForm({ ...form, diagnosisDescription: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Treatment Summary</label>
            <textarea
              rows={3}
              placeholder="Procedures, medications, or inpatient stay notes..."
              value={form.treatmentSummary}
              onChange={(e) => setForm({ ...form, treatmentSummary: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* Document Upload */}
        <div className="border-t border-slate-200 pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Medical Documents & Bills</h3>
              <p className="text-xs text-slate-500">PDF, PNG, JPG, or TXT up to 15MB. Processed automatically with PaddleOCR & Transformers.</p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              Attach Files
              <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.txt" className="hidden" onChange={handleFileAdd} />
            </label>
          </div>

          {stagedFiles.map((item, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm">
              <div className="truncate font-medium text-slate-800 flex-1">{item.file.name}</div>
              <select
                value={item.declaredDocumentType}
                onChange={(e) => {
                  const next = [...stagedFiles];
                  next[idx].declaredDocumentType = e.target.value;
                  setStagedFiles(next);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <button
                type="button"
                onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Sparkles className="w-4 h-4 text-sky-500" />
            AI pre-validation runs on submit; final approval is always made by a human reviewer.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold disabled:opacity-60"
          >
            <FilePlus2 className="w-4 h-4" />
            {submitting ? 'Submitting & Running AI...' : 'Submit Claim'}
          </button>
        </div>
      </form>
    </div>
  );
};
