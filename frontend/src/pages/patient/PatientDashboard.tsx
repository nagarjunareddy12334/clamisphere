import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Clock, FilePlus2, ShieldCheck, Wallet } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary, PatientPolicy } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export const PatientDashboard: React.FC = () => {
  const { notify } = useToast();
  const [claims, setClaims] = useState<ClaimSummary[]>([]);
  const [policies, setPolicies] = useState<PatientPolicy[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/claims'), api.get('/policies/my')])
      .then(([cRes, pRes]) => {
        setClaims(unwrap<ClaimSummary[]>(cRes));
        setPolicies(unwrap<PatientPolicy[]>(pRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, []);

  const totalClaimed = claims.reduce((sum, c) => sum + Number(c.claimed_amount || 0), 0);
  const totalApproved = claims.reduce((sum, c) => sum + Number(c.approved_amount || 0), 0);
  const activePolicies = policies.filter((p) => p.status === 'ACTIVE');
  const pendingCount = claims.filter((c) => !['APPROVED', 'REJECTED', 'SETTLED'].includes(c.status)).length;

  const chartData = Object.entries(
    claims.reduce<Record<string, number>>((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {})
  ).map(([status, count]) => ({ status: status.replace(/_/g, ' '), count }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Overview</h1>
          <p className="text-sm text-slate-500">Track your insurance coverage, claim submissions, and reimbursement status.</p>
        </div>
        <Link
          to="/patient/submit-claim"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
        >
          <FilePlus2 className="w-4 h-4" />
          Submit New Claim
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Active Policies <ShieldCheck className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{activePolicies.length}</div>
          <div className="text-xs text-slate-500 mt-1">
            {activePolicies[0]?.policy_number || 'Enroll in a policy'}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            In-Progress Claims <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{pendingCount}</div>
          <div className="text-xs text-slate-500 mt-1">{claims.length} total claims submitted</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Total Claimed <Wallet className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{formatCurrency(totalClaimed)}</div>
          <div className="text-xs text-slate-500 mt-1">Across all submissions</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Approved Coverage <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">{formatCurrency(totalApproved)}</div>
          <div className="text-xs text-slate-500 mt-1">Authorized by reviewers</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Recent Claims</h2>
            <Link to="/patient/claims" className="text-xs font-semibold text-brand-600 hover:underline">
              View All
            </Link>
          </div>
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading claims...</div>
          ) : claims.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">No claims submitted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="pb-2">Claim #</th>
                    <th className="pb-2">Hospital</th>
                    <th className="pb-2">Amount</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {claims.slice(0, 6).map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 font-medium text-slate-900">{c.claim_number}</td>
                      <td className="py-3 text-slate-600">{c.hospital_display_name || 'N/A'}</td>
                      <td className="py-3 font-semibold">{formatCurrency(c.claimed_amount)}</td>
                      <td className="py-3"><StatusBadge value={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Claim Status Breakdown</h2>
          {chartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">No chart data yet</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0284c7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
