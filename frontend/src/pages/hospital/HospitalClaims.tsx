import React, { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ClaimDetailModal } from '../../components/ClaimDetailModal';

export const HospitalClaims: React.FC = () => {
  const { notify } = useToast();
  const [claims, setClaims] = useState<ClaimSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const load = () => {
    api
      .get('/claims', { params: { status: statusFilter || undefined } })
      .then((res) => setClaims(unwrap<ClaimSummary[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hospital Claims & Clarifications</h1>
          <p className="text-sm text-slate-500">Track submissions, respond to document clarification requests, and inspect settlements.</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white">
          <option value="">All Statuses</option>
          {['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUESTED', 'APPROVED', 'SETTLED', 'REJECTED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Claim #</th>
                <th className="px-4 py-3 text-left">Patient</th>
                <th className="px-4 py-3 text-left">Invoice #</th>
                <th className="px-4 py-3 text-left">Claimed</th>
                <th className="px-4 py-3 text-left">Approved</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{c.claim_number}</td>
                  <td className="px-4 py-3">{c.patient_name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.invoice_number || '—'}</td>
                  <td className="px-4 py-3 font-medium">{formatCurrency(c.claimed_amount)}</td>
                  <td className="px-4 py-3 text-emerald-700 font-medium">{c.approved_amount ? formatCurrency(c.approved_amount) : '—'}</td>
                  <td className="px-4 py-3"><StatusBadge value={c.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setSelectedId(c.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 text-xs font-semibold">
                      <Eye className="w-3.5 h-3.5" /> Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ClaimDetailModal claimId={selectedId} onClose={() => setSelectedId(null)} onUpdated={load} />
    </div>
  );
};
