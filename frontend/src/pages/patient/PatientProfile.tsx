import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const PatientProfile: React.FC = () => {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    medical_record_number: '',
    email: '',
    firstName: '',
    lastName: '',
    gender: '',
    bloodGroup: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  useEffect(() => {
    api
      .get('/patients/me')
      .then((res) => {
        const d = unwrap<any>(res);
        setProfile({
          medical_record_number: d.medical_record_number || '',
          email: d.email || '',
          firstName: d.first_name || '',
          lastName: d.last_name || '',
          gender: d.gender || '',
          bloodGroup: d.blood_group || '',
          addressLine1: d.address_line1 || '',
          city: d.city || '',
          state: d.state || '',
          postalCode: d.postal_code || '',
          emergencyContactName: d.emergency_contact_name || '',
          emergencyContactPhone: d.emergency_contact_phone || '',
        });
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/patients/me', profile);
      notify('Patient profile updated successfully', 'success');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">Loading profile...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Patient Profile</h1>
        <p className="text-sm text-slate-500">MRN: <span className="font-mono font-semibold">{profile.medical_record_number}</span> • {profile.email}</p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 grid sm:grid-cols-2 gap-4 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
          <input required value={profile.firstName} onChange={(e) => setProfile({ ...profile, firstName: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name</label>
          <input required value={profile.lastName} onChange={(e) => setProfile({ ...profile, lastName: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
          <input value={profile.gender} onChange={(e) => setProfile({ ...profile, gender: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
          <input value={profile.bloodGroup} onChange={(e) => setProfile({ ...profile, bloodGroup: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
          <input value={profile.addressLine1} onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
          <input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
            <input value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Postal Code</label>
            <input value={profile.postalCode} onChange={(e) => setProfile({ ...profile, postalCode: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Name</label>
          <input value={profile.emergencyContactName} onChange={(e) => setProfile({ ...profile, emergencyContactName: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Phone</label>
          <input value={profile.emergencyContactPhone} onChange={(e) => setProfile({ ...profile, emergencyContactPhone: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div className="sm:col-span-2 flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
