import React, { useEffect, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const HospitalPatients: React.FC = () => {
  const { notify } = useToast();
  const [patients, setPatients] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '1988-05-20',
    gender: 'FEMALE',
    bloodGroup: 'A+',
    city: '',
    state: '',
  });

  const load = () => {
    api
      .get('/patients', { params: { search: search || undefined } })
      .then((res) => setPatients(unwrap<any[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/patients', form);
      notify('Patient record added', 'success');
      setShowAdd(false);
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Directory</h1>
          <p className="text-sm text-slate-500">Search insured patients or register walk-in patient records.</p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold"
        >
          <UserPlus className="w-4 h-4" /> Register Patient
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-5 grid sm:grid-cols-3 gap-3">
          <input required placeholder="First Name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required placeholder="Last Name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Save Patient</button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search by name or MRN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <button onClick={load} className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Search</button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-3 text-left">MRN</th>
              <th className="px-4 py-3 text-left">Patient Name</th>
              <th className="px-4 py-3 text-left">DOB</th>
              <th className="px-4 py-3 text-left">Blood Group</th>
              <th className="px-4 py-3 text-left">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {patients.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-700">{p.medical_record_number}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{p.first_name} {p.last_name}</td>
                <td className="px-4 py-3 text-slate-600">{p.date_of_birth}</td>
                <td className="px-4 py-3 text-slate-600">{p.blood_group || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{p.city ? `${p.city}, ${p.state}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
