import React, { useEffect, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { api, formatCurrency, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const AdminPolicies: React.FC = () => {
  const { notify } = useToast();
  const [policies, setPolicies] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [pForm, setPForm] = useState({
    policyCode: '',
    name: '',
    planType: 'INDIVIDUAL',
    description: '',
    annualCoverageLimit: '300000',
    deductibleAmount: '500',
    coPayPercentage: '10',
    waitingPeriodDays: '15',
    monthlyPremium: '450',
  });
  const [cForm, setCForm] = useState({ code: '', name: '', description: '', defaultCoPayPercent: '10' });

  const load = () => {
    Promise.all([api.get('/policies'), api.get('/categories')])
      .then(([pRes, cRes]) => {
        setPolicies(unwrap<any[]>(pRes));
        setCategories(unwrap<any[]>(cRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const createPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/policies', {
        ...pForm,
        annualCoverageLimit: Number(pForm.annualCoverageLimit),
        deductibleAmount: Number(pForm.deductibleAmount),
        coPayPercentage: Number(pForm.coPayPercentage),
        waitingPeriodDays: Number(pForm.waitingPeriodDays),
        monthlyPremium: Number(pForm.monthlyPremium),
      });
      notify('Insurance policy created', 'success');
      setPForm({ ...pForm, policyCode: '', name: '', description: '' });
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/categories', { ...cForm, defaultCoPayPercent: Number(cForm.defaultCoPayPercent) });
      notify('Claim category added', 'success');
      setCForm({ code: '', name: '', description: '', defaultCoPayPercent: '10' });
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Insurance Policies & Claim Categories</h1>
        <p className="text-sm text-slate-500">Define policy limits, deductibles, co-pay rules, and covered claim categories.</p>
      </div>

      <form onSubmit={createPolicy} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-semibold text-sm text-slate-900 flex items-center gap-2"><PlusCircle className="w-4 h-4 text-brand-600" /> Create Insurance Policy</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input required placeholder="Policy Code (e.g. CS-PLAT-2026)" value={pForm.policyCode} onChange={(e) => setPForm({ ...pForm, policyCode: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required placeholder="Policy Name" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <select value={pForm.planType} onChange={(e) => setPForm({ ...pForm, planType: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
            {['INDIVIDUAL', 'FAMILY', 'CORPORATE', 'SENIOR'].map((t) => <option key={t}>{t}</option>)}
          </select>
          <input required type="number" placeholder="Annual Limit ($)" value={pForm.annualCoverageLimit} onChange={(e) => setPForm({ ...pForm, annualCoverageLimit: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="number" placeholder="Deductible ($)" value={pForm.deductibleAmount} onChange={(e) => setPForm({ ...pForm, deductibleAmount: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="number" placeholder="Co-Pay (%)" value={pForm.coPayPercentage} onChange={(e) => setPForm({ ...pForm, coPayPercentage: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input placeholder="Description" value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Create Policy</button>
        </div>
      </form>

      <div className="grid md:grid-cols-2 gap-4">
        {policies.map((p) => (
          <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <div className="flex justify-between">
              <span className="text-xs font-mono font-semibold text-brand-700">{p.policy_code}</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">{p.plan_type}</span>
            </div>
            <h3 className="font-bold text-slate-900">{p.name}</h3>
            <p className="text-xs text-slate-500">{p.description}</p>
            <div className="text-xs text-slate-700 pt-2 border-t border-slate-100 flex gap-4">
              <span>Limit: <strong>{formatCurrency(p.annual_coverage_limit)}</strong></span>
              <span>Deductible: <strong>{formatCurrency(p.deductible_amount)}</strong></span>
              <span>Co-Pay: <strong>{p.co_pay_percentage}%</strong></span>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={createCategory} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-semibold text-sm text-slate-900">Claim Categories ({categories.length})</h2>
        <div className="grid sm:grid-cols-4 gap-3">
          <input required placeholder="Code (e.g. DENTAL)" value={cForm.code} onChange={(e) => setCForm({ ...cForm, code: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required placeholder="Category Name" value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="number" placeholder="Default Co-Pay %" value={cForm.defaultCoPayPercent} onChange={(e) => setCForm({ ...cForm, defaultCoPayPercent: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Add Category</button>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          {categories.map((c) => (
            <span key={c.id} className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-800">
              {c.code}: {c.name} ({c.default_co_pay_percent}% co-pay)
            </span>
          ))}
        </div>
      </form>
    </div>
  );
};
