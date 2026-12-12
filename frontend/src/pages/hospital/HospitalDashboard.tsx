import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Building2, CheckCircle2, FilePlus2, FileText, Wallet } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ClaimSummary } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export const HospitalDashboard: React.FC = () => {
  const { notify } = useToast();
  const [hospital, setHospital] = useState<any>(null);
  const [claims, setClaims] = useState<ClaimSummary[]>([]);

  useEffect(() => {
    Promise.all([api.get('/hospitals/me'), api.get('/claims')])
      .then(([hRes, cRes]) => {
        setHospital(unwrap(hRes));
        setClaims(unwrap<ClaimSummary[]>(cRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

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
          <h1 className="text-2xl font-bold text-slate-900">{hospital?.name || 'Hospital Dashboard'}</h1>
          <p className="text-sm text-slate-500">
            Reg #: {hospital?.registration_number || '—'} • Tier: {hospital?.network_tier || 'IN_NETWORK'}
          </p>
        </div>
        <Link
          to="/hospital/submit-claim"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
        >
          <FilePlus2 className="w-4 h-4" /> Submit Patient Claim
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Verification Status <Building2 className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {hospital?.verified ? 'Verified Provider' : 'Pending Verification'}
          </div>
          <div className="text-xs text-slate-500 mt-1">{hospital?.city}, {hospital?.state}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Total Claims Filed <FileText className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{hospital?.totalClaims ?? claims.length}</div>
          <div className="text-xs text-slate-500 mt-1">Submitted by your billing desk</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Clarifications Needed <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2">{hospital?.clarificationsNeeded ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Awaiting hospital documentation</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Settled Payouts <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">{formatCurrency(hospital?.settledAmount)}</div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Disbursed via ACH</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Recent Hospital Submissions</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="pb-2 text-left">Claim #</th>
                  <th className="pb-2 text-left">Patient</th>
                  <th className="pb-2 text-left">Claimed</th>
                  <th className="pb-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.slice(0, 6).map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 font-medium text-slate-900">{c.claim_number}</td>
                    <td className="py-3 text-slate-600">{c.patient_name}</td>
                    <td className="py-3 font-semibold">{formatCurrency(c.claimed_amount)}</td>
                    <td className="py-3"><StatusBadge value={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Claims by Stage</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0369a1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
