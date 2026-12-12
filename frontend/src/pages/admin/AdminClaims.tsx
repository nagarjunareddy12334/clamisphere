import React, { useEffect, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ClaimDetailModal } from '../../components/ClaimDetailModal';

export const AdminClaims: React.FC = () => {
  const { notify } = useToast();
  const [claims, setClaims] = useState<ClaimSummary[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = () => {
    api
      .get('/claims', { params: { search: search || undefined } })
      .then((res) => setClaims(unwrap<ClaimSummary[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">All Claims Registry</h1>
        <p className="text-sm text-slate-500">Platform-wide view of all patient and hospital claim submissions.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search claim #, patient, invoice..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <button onClick={load} className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Search</button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Claim #</th>
                <th className="px-4 py-3 text-left">Patient</th>
                <th className="px-4 py-3 text-left">Hospital</th>
                <th className="px-4 py-3 text-left">Claimed</th>
                <th className="px-4 py-3 text-left">AI Risk</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{c.claim_number}</td>
                  <td className="px-4 py-3">{c.patient_name}</td>
                  <td className="px-4 py-3 text-slate-600">{c.hospital_display_name || 'N/A'}</td>
                  <td className="px-4 py-3 font-medium">{formatCurrency(c.claimed_amount)}</td>
                  <td className="px-4 py-3">{c.ai_risk_category ? <StatusBadge value={c.ai_risk_category} /> : '—'}</td>
                  <td className="px-4 py-3"><StatusBadge value={c.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setSelectedId(c.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 text-xs font-semibold">
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ClaimDetailModal claimId={selectedId} onClose={() => setSelectedId(null)} allowClarificationResponse={false} />
    </div>
  );
};
