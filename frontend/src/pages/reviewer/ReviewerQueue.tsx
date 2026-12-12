import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ClipboardCheck, Search } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export const ReviewerQueue: React.FC = () => {
  const { notify } = useToast();
  const [claims, setClaims] = useState<ClaimSummary[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [filters, setFilters] = useState({ status: '', hospitalId: '', priority: '', riskCategory: '', search: '' });
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .get('/claims', {
        params: {
          status: filters.status || undefined,
          hospitalId: filters.hospitalId || undefined,
          priority: filters.priority || undefined,
          riskCategory: filters.riskCategory || undefined,
          search: filters.search || undefined,
        },
      })
      .then((res) => setClaims(unwrap<ClaimSummary[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.get('/hospitals').then((r) => setHospitals(unwrap<any[]>(r))).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [filters.status, filters.hospitalId, filters.priority, filters.riskCategory]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Claims Review Queue</h1>
        <p className="text-sm text-slate-500">Filter by status, hospital, priority, or AI risk category.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search claim #, patient, invoice..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Statuses</option>
          {['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUESTED', 'UNDER_INVESTIGATION', 'APPROVED', 'SETTLED', 'REJECTED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <select value={filters.hospitalId} onChange={(e) => setFilters({ ...filters, hospitalId: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Hospitals</option>
          {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        <select value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Priorities</option>
          {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filters.riskCategory} onChange={(e) => setFilters({ ...filters, riskCategory: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
          <option value="">All Risk Levels</option>
          {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading queue...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Claim #</th>
                  <th className="px-4 py-3 text-left">Patient</th>
                  <th className="px-4 py-3 text-left">Hospital</th>
                  <th className="px-4 py-3 text-left">Amount</th>
                  <th className="px-4 py-3 text-left">Priority</th>
                  <th className="px-4 py-3 text-left">AI Risk</th>
                  <th className="px-4 py-3 text-left">Flags</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.claim_number}</td>
                    <td className="px-4 py-3">{c.patient_name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.hospital_display_name || 'N/A'}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(c.claimed_amount)}</td>
                    <td className="px-4 py-3"><StatusBadge value={c.priority} /></td>
                    <td className="px-4 py-3">
                      {c.ai_risk_score !== null && c.ai_risk_score !== undefined ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold">{c.ai_risk_score}</span>
                          <StatusBadge value={c.ai_risk_category} />
                        </div>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {c.duplicate_flagged && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <AlertTriangle className="w-3 h-3" /> Dup
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusBadge value={c.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/reviewer/claims/${c.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
