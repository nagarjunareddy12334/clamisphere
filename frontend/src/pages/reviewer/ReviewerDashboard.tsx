import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ClipboardCheck, CopyCheck, ShieldAlert } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export const ReviewerDashboard: React.FC = () => {
  const { notify } = useToast();
  const [claims, setClaims] = useState<ClaimSummary[]>([]);

  useEffect(() => {
    api
      .get('/claims')
      .then((res) => setClaims(unwrap<ClaimSummary[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

  const underReview = claims.filter((c) => ['SUBMITTED', 'AI_PROCESSING', 'UNDER_REVIEW', 'UNDER_INVESTIGATION'].includes(c.status));
  const flaggedDup = claims.filter((c) => c.duplicate_flagged);
  const highRisk = claims.filter((c) => ['HIGH', 'CRITICAL'].includes(c.ai_risk_category || ''));

  const riskChart = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((cat) => ({
    category: cat,
    count: claims.filter((c) => (c.ai_risk_category || 'LOW') === cat).length,
  }));
  const colors: Record<string, string> = { LOW: '#10b981', MEDIUM: '#f59e0b', HIGH: '#f97316', CRITICAL: '#e11d48' };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reviewer Workbench</h1>
          <p className="text-sm text-slate-500">AI-assisted claim adjudication queue. AI signals are advisory; human reviewers hold final authority.</p>
        </div>
        <Link to="/reviewer/queue" className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold">
          Open Full Review Queue
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Pending Review <ClipboardCheck className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{underReview.length}</div>
          <div className="text-xs text-slate-500 mt-1">Awaiting reviewer decision</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            High / Critical Risk <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-2">{highRisk.length}</div>
          <div className="text-xs text-slate-500 mt-1">Flagged by XGBoost model</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Duplicate Alerts <CopyCheck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2">{flaggedDup.length}</div>
          <div className="text-xs text-slate-500 mt-1">Invoice / fingerprint matches</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Total Queue Exposure <AlertTriangle className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {formatCurrency(underReview.reduce((s, c) => s + Number(c.claimed_amount || 0), 0))}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across pending claims</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Priority Claims Awaiting Decision</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="pb-2 text-left">Claim #</th>
                  <th className="pb-2 text-left">Patient</th>
                  <th className="pb-2 text-left">Amount</th>
                  <th className="pb-2 text-left">AI Risk</th>
                  <th className="pb-2 text-left">Status</th>
                  <th className="pb-2 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {underReview.slice(0, 6).map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 font-semibold text-slate-900">{c.claim_number}</td>
                    <td className="py-3 text-slate-600">{c.patient_name}</td>
                    <td className="py-3 font-medium">{formatCurrency(c.claimed_amount)}</td>
                    <td className="py-3">
                      {c.ai_risk_category ? (
                        <StatusBadge value={c.ai_risk_category} />
                      ) : (
                        <span className="text-xs text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="py-3"><StatusBadge value={c.status} /></td>
                    <td className="py-3 text-right">
                      <Link to={`/reviewer/claims/${c.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                        Inspect →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">AI Risk Distribution</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskChart}>
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {riskChart.map((entry) => (
                    <Cell key={entry.category} fill={colors[entry.category]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
