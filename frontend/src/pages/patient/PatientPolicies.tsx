import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, PlusCircle, ShieldCheck } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { PatientPolicy } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export const PatientPolicies: React.FC = () => {
  const { notify } = useToast();
  const [myPolicies, setMyPolicies] = useState<PatientPolicy[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    Promise.all([api.get('/policies/my'), api.get('/policies')])
      .then(([mRes, cRes]) => {
        setMyPolicies(unwrap<PatientPolicy[]>(mRes));
        setCatalog(unwrap<any[]>(cRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleEnroll = async (policyId: string) => {
    setEnrollingId(policyId);
    try {
      await api.post('/policies/enroll', { policyId });
      notify('Successfully enrolled in policy!', 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Insurance Policies</h1>
        <p className="text-sm text-slate-500">Review active policy coverage limits, deductibles, and validity dates.</p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">Loading policies...</div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-5">
            {myPolicies.length === 0 ? (
              <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
                You are not enrolled in any policies yet. Choose an available plan below to enroll.
              </div>
            ) : (
              myPolicies.map((p) => {
                const utilized = Number(p.utilized_amount || 0);
                const limit = Number(p.annual_coverage_limit || 1);
                const pct = Math.min(100, Math.round((utilized / limit) * 100));
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-brand-600">{p.policy_code}</span>
                        <h3 className="text-lg font-bold text-slate-900">{p.policy_name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Policy #: {p.policy_number}</p>
                      </div>
                      <StatusBadge value={p.status} />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Annual Coverage Utilized ({pct}%)</span>
                        <span>{formatCurrency(utilized)} / {formatCurrency(limit)}</span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-slate-400 block">Deductible</span>
                        <span className="font-semibold text-slate-800">{formatCurrency(p.deductible_amount)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Co-Pay</span>
                        <span className="font-semibold text-slate-800">{p.co_pay_percentage}%</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Validity</span>
                        <span className="font-semibold text-slate-800 flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> {p.end_date}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-3">Available Insurance Plans</h2>
            <div className="grid md:grid-cols-2 gap-5">
              {catalog.map((plan) => (
                <div key={plan.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">
                        <ShieldCheck className="w-3.5 h-3.5" /> {plan.plan_type}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{formatCurrency(plan.monthly_premium)}/mo</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-3">{plan.name}</h3>
                    <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Limit: {formatCurrency(plan.annual_coverage_limit)}</span>
                      <span>Deductible: {formatCurrency(plan.deductible_amount)}</span>
                      <span>Co-Pay: {plan.co_pay_percentage}%</span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleEnroll(plan.id)}
                    disabled={enrollingId === plan.id}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {enrollingId === plan.id ? 'Enrolling...' : 'Enroll in Plan'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
