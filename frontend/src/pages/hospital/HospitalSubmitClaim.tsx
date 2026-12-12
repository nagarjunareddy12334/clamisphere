import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Trash2, Upload } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const HospitalSubmitClaim: React.FC = () => {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [patients, setPatients] = useState<any[]>([]);
  const [patientPolicies, setPatientPolicies] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [files, setFiles] = useState<{ file: File; type: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    patientPolicyId: '',
    categoryId: '',
    invoiceNumber: '',
    serviceDate: new Date().toISOString().slice(0, 10),
    diagnosisCode: '',
    diagnosisDescription: '',
    treatmentSummary: '',
    claimedAmount: '',
    priority: 'NORMAL',
  });

  useEffect(() => {
    Promise.all([api.get('/patients'), api.get('/categories')])
      .then(([pRes, cRes]) => {
        const pts = unwrap<any[]>(pRes);
        const cats = unwrap<any[]>(cRes);
        setPatients(pts);
        setCategories(cats);
        if (pts[0]?.id) {
          setForm((prev) => ({ ...prev, patientId: pts[0].id, categoryId: cats[0]?.id ? String(cats[0].id) : '' }));
        }
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

  useEffect(() => {
    if (!form.patientId) return;
    api
      .get(`/policies/patient/${form.patientId}`)
      .then((res) => {
        const pols = unwrap<any[]>(res);
        setPatientPolicies(pols);
        setForm((prev) => ({ ...prev, patientPolicyId: pols[0]?.id || '' }));
      })
      .catch(() => setPatientPolicies([]));
  }, [form.patientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientPolicyId) {
      notify('Selected patient has no active policy enrollment.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const claimRes = await api.post('/claims', {
        patientId: form.patientId,
        patientPolicyId: form.patientPolicyId,
        categoryId: Number(form.categoryId),
        invoiceNumber: form.invoiceNumber || null,
        serviceDate: form.serviceDate,
        diagnosisCode: form.diagnosisCode || null,
        diagnosisDescription: form.diagnosisDescription,
        treatmentSummary: form.treatmentSummary || null,
        claimedAmount: Number(form.claimedAmount),
        priority: form.priority,
      });
      const created = unwrap<any>(claimRes);

      for (const f of files) {
        const fd = new FormData();
        fd.append('claimId', created.id);
        fd.append('declaredDocumentType', f.type);
        fd.append('file', f.file);
        await api.post('/documents/upload', fd);
      }

      await api.post(`/claims/${created.id}/trigger-ai`);
      notify(`Hospital claim ${created.claim_number} submitted & analyzed`, 'success');
      navigate('/hospital/claims');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Submit Claim on Behalf of Patient</h1>
        <p className="text-sm text-slate-500">Direct provider claim submission with medical bill & discharge summary attachment.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Patient *</label>
            <select required value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm">
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.medical_record_number})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Enrolled Policy *</label>
            <select required value={form.patientPolicyId} onChange={(e) => setForm({ ...form, patientPolicyId: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm">
              {patientPolicies.length === 0 && <option value="">No policy found</option>}
              {patientPolicies.map((pp) => (
                <option key={pp.id} value={pp.id}>{pp.policy_number} — {pp.policy_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm">
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Invoice #</label>
            <input type="text" placeholder="INV-HOSP-2026-102" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Service Date *</label>
            <input type="date" required value={form.serviceDate} onChange={(e) => setForm({ ...form, serviceDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Claimed Amount (USD) *</label>
            <input type="number" step="0.01" min="1" required value={form.claimedAmount} onChange={(e) => setForm({ ...form, claimedAmount: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Diagnosis Description *</label>
            <input type="text" required value={form.diagnosisDescription} onChange={(e) => setForm({ ...form, diagnosisDescription: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">Medical Bills & Discharge Documents</span>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-brand-50 text-brand-700 text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" /> Attach Files
              <input type="file" multiple className="hidden" onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || []).map((file) => ({ file, type: 'Medical Bill' }))])} />
            </label>
          </div>
          {files.map((item, i) => (
            <div key={i} className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <span className="truncate font-medium">{item.file.name}</span>
              <div className="flex items-center gap-2">
                <select value={item.type} onChange={(e) => { const n = [...files]; n[i].type = e.target.value; setFiles(n); }} className="px-2 py-1 rounded border border-slate-300 bg-white">
                  {['Medical Bill', 'Prescription', 'Discharge Summary', 'Diagnostic Report', 'Insurance Form'].map((t) => <option key={t}>{t}</option>)}
                </select>
                <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="text-rose-500"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold">
            <FilePlus2 className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Claim'}
          </button>
        </div>
      </form>
    </div>
  );
};
