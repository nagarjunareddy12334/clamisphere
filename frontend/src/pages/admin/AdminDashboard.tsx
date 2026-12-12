import React, { useEffect, useState } from 'react';
import { Activity, Building2, Cpu, FileText, ShieldAlert, Users, Wallet } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const AdminDashboard: React.FC = () => {
  const { notify } = useToast();
  const [stats, setStats] = useState<any>(null);
  const [aiStats, setAiStats] = useState<any>(null);

  useEffect(() => {
    Promise.all([api.get('/admin/stats'), api.get('/ai-integration/stats')])
      .then(([sRes, aRes]) => {
        setStats(unwrap(sRes));
        setAiStats(unwrap(aRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

  const statusChart = (stats?.claimsByStatus || []).map((r: any) => ({
    status: String(r.status).replace(/_/g, ' '),
    count: Number(r.count),
  }));

  const docChart = (aiStats?.documentTypes || []).map((r: any) => ({
    type: r.doc_type,
    count: Number(r.count),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">System Administration Overview</h1>
        <p className="text-sm text-slate-500">Global claims volume, AI/ML processing telemetry, and financial settlement metrics.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Registered Users <Users className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{stats?.totalUsers ?? '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{stats?.totalPatients ?? 0} Patients • {stats?.totalHospitals ?? 0} Hospitals</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Total Claims <FileText className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{stats?.totalClaims ?? '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{stats?.pendingReviewClaims ?? 0} pending human review</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            AI Telemetry <Cpu className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{aiStats?.avgProcessingTimeMs ?? 0} ms</div>
          <div className="text-xs text-slate-500 mt-1">Avg Risk: {aiStats?.avgRiskScore ?? 0} • OCR Docs: {aiStats?.totalOcrDocuments ?? 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            Total Settled <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">{formatCurrency(stats?.totalSettledAmount)}</div>
          <div className="text-xs text-slate-500 mt-1">Out of {formatCurrency(stats?.totalClaimedAmount)} claimed</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <ShieldAlert className="w-8 h-8 text-rose-500" />
          <div>
            <div className="text-xs text-slate-500">High / Critical Risk Claims</div>
            <div className="text-lg font-bold text-slate-900">{stats?.highRiskClaims ?? 0}</div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <Activity className="w-8 h-8 text-amber-500" />
          <div>
            <div className="text-xs text-slate-500">Flagged Duplicate Claims</div>
            <div className="text-lg font-bold text-slate-900">{stats?.flaggedDuplicates ?? 0}</div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <Building2 className="w-8 h-8 text-emerald-600" />
          <div>
            <div className="text-xs text-slate-500">Avg OCR Confidence</div>
            <div className="text-lg font-bold text-slate-900">
              {aiStats?.avgOcrConfidence ? `${Math.round(Number(aiStats.avgOcrConfidence) * 100)}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Claims by Lifecycle Status</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChart}>
                <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">AI Document Classification Volume</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={docChart}>
                <XAxis dataKey="type" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f4c81" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
