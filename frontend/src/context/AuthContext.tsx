import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, unwrap } from '../api/client';
import { AuthResponse, UserRole, UserSummary } from '../types';

interface AuthContextValue {
  user: UserSummary | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserSummary>;
  registerPatient: (payload: Record<string, unknown>) => Promise<UserSummary>;
  registerHospital: (payload: Record<string, unknown>) => Promise<UserSummary>;
  logout: () => void;
  hasRole: (role: UserRole) => boolean;
  defaultHomeRoute: (u?: UserSummary | null) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(() => {
    const raw = localStorage.getItem('claimsphere_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('claimsphere_token'));
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (token && !user) {
      setLoading(true);
      api
        .get('/auth/me')
        .then((res) => {
          const u = unwrap<UserSummary>(res);
          setUser(u);
          localStorage.setItem('claimsphere_user', JSON.stringify(u));
        })
        .catch(() => logout())
        .finally(() => setLoading(false));
    }
  }, [token]);

  const persistSession = (auth: AuthResponse): UserSummary => {
    localStorage.setItem('claimsphere_token', auth.token);
    localStorage.setItem('claimsphere_user', JSON.stringify(auth.user));
    setToken(auth.token);
    setUser(auth.user);
    return auth.user;
  };

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    return persistSession(unwrap<AuthResponse>(res));
  };

  const registerPatient = async (payload: Record<string, unknown>) => {
    const res = await api.post('/auth/register/patient', payload);
    return persistSession(unwrap<AuthResponse>(res));
  };

  const registerHospital = async (payload: Record<string, unknown>) => {
    const res = await api.post('/auth/register/hospital', payload);
    return persistSession(unwrap<AuthResponse>(res));
  };

  const logout = () => {
    localStorage.removeItem('claimsphere_token');
    localStorage.removeItem('claimsphere_user');
    setToken(null);
    setUser(null);
  };

  const hasRole = (role: UserRole) => Boolean(user?.roles?.includes(role));

  const defaultHomeRoute = (targetUser: UserSummary | null = user): string => {
    const roles = targetUser?.roles || [];
    if (roles.includes('ROLE_ADMIN')) return '/admin/dashboard';
    if (roles.includes('ROLE_REVIEWER')) return '/reviewer/dashboard';
    if (roles.includes('ROLE_HOSPITAL')) return '/hospital/dashboard';
    return '/patient/dashboard';
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, registerPatient, registerHospital, logout, hasRole, defaultHomeRoute }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
