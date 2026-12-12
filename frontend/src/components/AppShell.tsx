import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, unwrap } from '../api/client';
import { NotificationItem } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

export const AppShell: React.FC = () => {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadNotifications = () => {
    api
      .get('/notifications')
      .then((res) => setNotifications(unwrap<NotificationItem[]>(res)))
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => clearInterval(timer);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read_flag).length;

  const navItems: NavItem[] = [];
  if (hasRole('ROLE_PATIENT')) {
    navItems.push(
      { to: '/patient/dashboard', label: 'Patient Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/patient/policies', label: 'My Insurance Policies', icon: <ShieldCheck className="w-4 h-4" /> },
      { to: '/patient/submit-claim', label: 'Submit New Claim', icon: <FilePlus2 className="w-4 h-4" /> },
      { to: '/patient/claims', label: 'My Claims & Payments', icon: <FileText className="w-4 h-4" /> },
      { to: '/patient/profile', label: 'Profile & Contacts', icon: <UserCheck className="w-4 h-4" /> },
      { to: '/patient/notifications', label: 'Notification Center', icon: <Bell className="w-4 h-4" /> }
    );
  } else if (hasRole('ROLE_HOSPITAL')) {
    navItems.push(
      { to: '/hospital/dashboard', label: 'Hospital Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/hospital/patients', label: 'Patient Directory', icon: <Users className="w-4 h-4" /> },
      { to: '/hospital/submit-claim', label: 'Submit Patient Claim', icon: <FilePlus2 className="w-4 h-4" /> },
      { to: '/hospital/claims', label: 'Claims & Clarifications', icon: <FileText className="w-4 h-4" /> },
      { to: '/hospital/notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> }
    );
  } else if (hasRole('ROLE_REVIEWER')) {
    navItems.push(
      { to: '/reviewer/dashboard', label: 'Reviewer Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/reviewer/queue', label: 'Claims Review Queue', icon: <ClipboardCheck className="w-4 h-4" /> },
      { to: '/reviewer/notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> }
    );
  } else if (hasRole('ROLE_ADMIN')) {
    navItems.push(
      { to: '/admin/dashboard', label: 'System Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/admin/claims', label: 'All Claims Registry', icon: <FileText className="w-4 h-4" /> },
      { to: '/admin/users', label: 'Users & Hospitals', icon: <Users className="w-4 h-4" /> },
      { to: '/admin/policies', label: 'Policies & Categories', icon: <ShieldCheck className="w-4 h-4" /> },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: <ShieldAlert className="w-4 h-4" /> },
      { to: '/admin/settings', label: 'System Configs', icon: <Settings className="w-4 h-4" /> }
    );
  }

  const portalLabel = hasRole('ROLE_ADMIN')
    ? 'Administrator Portal'
    : hasRole('ROLE_REVIEWER')
    ? 'Insurance Reviewer Portal'
    : hasRole('ROLE_HOSPITAL')
    ? 'Hospital Provider Portal'
    : 'Patient Member Portal';

  const notifPath = hasRole('ROLE_HOSPITAL')
    ? '/hospital/notifications'
    : hasRole('ROLE_REVIEWER')
    ? '/reviewer/notifications'
    : '/patient/notifications';

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-68 bg-brand-900 text-white flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500 flex items-center justify-center shadow-md">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight leading-none">ClaimSphere</div>
              <div className="text-[11px] text-sky-200 mt-1">{portalLabel}</div>
            </div>
          </Link>
          <button className="lg:hidden text-sky-200" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-500/20 text-white border border-sky-400/30'
                    : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="rounded-xl bg-white/5 p-3 mb-3">
            <div className="text-xs font-semibold text-white truncate">{user?.fullName}</div>
            <div className="text-[11px] text-sky-200 truncate">{user?.email}</div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-white/10 hover:bg-rose-500/80 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Building2 className="w-4 h-4 text-brand-600 hidden sm:block" />
              <span className="font-semibold text-slate-800">{portalLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {!hasRole('ROLE_ADMIN') && (
              <Link
                to={notifPath}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
            )}
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200">
              {user?.roles?.[0]?.replace('ROLE_', '')}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
