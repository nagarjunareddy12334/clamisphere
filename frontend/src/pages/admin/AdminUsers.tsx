import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, UserPlus } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const AdminUsers: React.FC = () => {
  const { notify } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '', role: 'ROLE_REVIEWER' });

  const load = () => {
    Promise.all([api.get('/users'), api.get('/hospitals')])
      .then(([uRes, hRes]) => {
        setUsers(unwrap<any[]>(uRes));
        setHospitals(unwrap<any[]>(hRes));
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', form);
      notify('User account created', 'success');
      setShowCreate(false);
      setForm({ email: '', password: '', fullName: '', phone: '', role: 'ROLE_REVIEWER' });
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const toggleUserActive = async (id: string, active: boolean) => {
    try {
      await api.patch(`/users/${id}/status`, { active: !active });
      notify('User status updated', 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const toggleVerifyHospital = async (id: string, verified: boolean) => {
    try {
      await api.patch(`/hospitals/${id}/verify`, { verified: !verified, networkTier: 'IN_NETWORK' });
      notify('Hospital verification updated', 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Users, Reviewers & Hospitals</h1>
          <p className="text-sm text-slate-500">Manage user roles, onboard insurance reviewers, and verify network hospitals.</p>
        </div>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold"
        >
          <UserPlus className="w-4 h-4" /> Add Reviewer / Admin
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-5 grid sm:grid-cols-5 gap-3">
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="password" minLength={8} placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
            <option value="ROLE_REVIEWER">Insurance Reviewer</option>
            <option value="ROLE_ADMIN">Administrator</option>
          </select>
          <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Create User</button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-800">Platform Users ({users.length})</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Email</th>
                <th className="px-4 py-3 text-left">Roles</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-xs font-mono">{Array.isArray(u.roles) ? u.roles.join(', ') : String(u.roles)}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                      {u.active ? 'ACTIVE' : 'DISABLED'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => toggleUserActive(u.id, u.active)} className="text-xs font-semibold text-brand-600 hover:underline">
                      {u.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-800 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-brand-600" /> Registered Hospitals ({hospitals.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Hospital</th>
                <th className="px-4 py-3 text-left">Reg #</th>
                <th className="px-4 py-3 text-left">City / State</th>
                <th className="px-4 py-3 text-left">Verified</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hospitals.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{h.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{h.registration_number}</td>
                  <td className="px-4 py-3 text-slate-600">{h.city}, {h.state}</td>
                  <td className="px-4 py-3">
                    {h.verified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</span>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700">Unverified</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => toggleVerifyHospital(h.id, h.verified)} className="text-xs font-semibold text-brand-600 hover:underline">
                      {h.verified ? 'Revoke Verification' : 'Verify Hospital'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
