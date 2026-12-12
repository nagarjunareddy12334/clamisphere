import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Building2, Lock, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';

type Mode = 'login' | 'patient' | 'hospital';

export const LoginPage: React.FC = () => {
  const { login, registerPatient, registerHospital, defaultHomeRoute } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>('login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Login form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Patient register
  const [pForm, setPForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    dateOfBirth: '1990-01-15',
    phone: '',
    gender: 'OTHER',
    bloodGroup: 'O+',
    city: '',
    state: '',
  });

  // Hospital register
  const [hForm, setHForm] = useState({
    email: '',
    password: '',
    hospitalName: '',
    registrationNumber: '',
    taxId: '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(email, password);
      notify(`Welcome back, ${u.fullName}`, 'success');
      navigate(defaultHomeRoute(u));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatientRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await registerPatient(pForm);
      notify('Patient account created successfully', 'success');
      navigate(defaultHomeRoute(u));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleHospitalRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await registerHospital(hForm);
      notify('Hospital provider account created', 'success');
      navigate(defaultHomeRoute(u));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('ClaimSphere@2026');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 via-brand-700 to-sky-600 flex items-center justify-center p-4">
      <div className="max-w-5xl w-full grid lg:grid-cols-5 bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/20">
        {/* Left info panel */}
        <div className="lg:col-span-2 bg-brand-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-sky-500 flex items-center justify-center shadow-lg">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">ClaimSphere</h1>
                <p className="text-xs text-sky-200">Healthcare Insurance Intelligence</p>
              </div>
            </div>

            <h2 className="text-xl font-semibold leading-snug mb-3">
              End-to-End AI-Assisted Claims Lifecycle
            </h2>
            <p className="text-sm text-sky-100/80 leading-relaxed mb-6">
              Connects patients, hospitals, insurance reviewers, and administrators with PaddleOCR extraction,
              Transformers document classification, duplicate detection, and SHAP-explained risk scoring.
            </p>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4 text-xs text-sky-100 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-sky-300" />
                Human-in-the-Loop Governance
              </div>
              <p className="text-sky-100/80">
                AI insights are strictly advisory. Only authorized human reviewers can approve, reject, or request claim clarifications.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15">
            <div className="text-xs font-semibold uppercase tracking-wider text-sky-300 mb-2.5">
              Seeded Demo Accounts (Password: ClaimSphere@2026)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('patient@claimsphere.io')}
                className="text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-sky-500/30 text-xs transition"
              >
                <div className="font-semibold">Patient</div>
                <div className="text-sky-200 truncate">patient@claimsphere.io</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('hospital@claimsphere.io')}
                className="text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-sky-500/30 text-xs transition"
              >
                <div className="font-semibold">Hospital</div>
                <div className="text-sky-200 truncate">hospital@claimsphere.io</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('reviewer@claimsphere.io')}
                className="text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-sky-500/30 text-xs transition"
              >
                <div className="font-semibold">Reviewer</div>
                <div className="text-sky-200 truncate">reviewer@claimsphere.io</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@claimsphere.io')}
                className="text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-sky-500/30 text-xs transition"
              >
                <div className="font-semibold">Admin</div>
                <div className="text-sky-200 truncate">admin@claimsphere.io</div>
              </button>
            </div>
          </div>
        </div>

        {/* Right form panel */}
        <div className="lg:col-span-3 p-8 sm:p-10">
          <div className="flex gap-2 mb-6 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition ${
                mode === 'login' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('patient'); setError(''); }}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                mode === 'patient' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Patient Sign Up
            </button>
            <button
              type="button"
              onClick={() => { setMode('hospital'); setError(''); }}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                mode === 'hospital' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" /> Hospital Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {error}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@claimsphere.io"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm disabled:opacity-60 transition"
              >
                {submitting ? 'Signing in...' : 'Sign In to Portal'}
              </button>
            </form>
          )}

          {mode === 'patient' && (
            <form onSubmit={handlePatientRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <input
                type="text"
                required
                placeholder="First Name"
                value={pForm.firstName}
                onChange={(e) => setPForm({ ...pForm, firstName: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Last Name"
                value={pForm.lastName}
                onChange={(e) => setPForm({ ...pForm, lastName: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={pForm.email}
                onChange={(e) => setPForm({ ...pForm, email: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm sm:col-span-2"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={pForm.password}
                onChange={(e) => setPForm({ ...pForm, password: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="date"
                required
                value={pForm.dateOfBirth}
                onChange={(e) => setPForm({ ...pForm, dateOfBirth: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={pForm.phone}
                onChange={(e) => setPForm({ ...pForm, phone: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <select
                value={pForm.bloodGroup}
                onChange={(e) => setPForm({ ...pForm, bloodGroup: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => (
                  <option key={b} value={b}>Blood Group: {b}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="City"
                value={pForm.city}
                onChange={(e) => setPForm({ ...pForm, city: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder="State"
                value={pForm.state}
                onChange={(e) => setPForm({ ...pForm, state: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="sm:col-span-2 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm disabled:opacity-60"
              >
                {submitting ? 'Creating Patient Account...' : 'Register Patient Account'}
              </button>
            </form>
          )}

          {mode === 'hospital' && (
            <form onSubmit={handleHospitalRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <input
                type="text"
                required
                placeholder="Hospital Name"
                value={hForm.hospitalName}
                onChange={(e) => setHForm({ ...hForm, hospitalName: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm sm:col-span-2"
              />
              <input
                type="text"
                required
                placeholder="Registration Number"
                value={hForm.registrationNumber}
                onChange={(e) => setHForm({ ...hForm, registrationNumber: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Tax ID"
                value={hForm.taxId}
                onChange={(e) => setHForm({ ...hForm, taxId: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Billing Email"
                value={hForm.email}
                onChange={(e) => setHForm({ ...hForm, email: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={hForm.password}
                onChange={(e) => setHForm({ ...hForm, password: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Phone"
                value={hForm.phone}
                onChange={(e) => setHForm({ ...hForm, phone: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Address Line 1"
                value={hForm.addressLine1}
                onChange={(e) => setHForm({ ...hForm, addressLine1: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="City"
                value={hForm.city}
                onChange={(e) => setHForm({ ...hForm, city: e.target.value })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="State"
                  value={hForm.state}
                  onChange={(e) => setHForm({ ...hForm, state: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Postal Code"
                  value={hForm.postalCode}
                  onChange={(e) => setHForm({ ...hForm, postalCode: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="sm:col-span-2 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm disabled:opacity-60"
              >
                {submitting ? 'Registering Hospital...' : 'Register Hospital Provider'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
