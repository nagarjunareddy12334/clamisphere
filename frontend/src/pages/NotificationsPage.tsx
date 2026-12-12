import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../api/client';
import { useToast } from '../context/ToastContext';
import { NotificationItem } from '../types';

export const NotificationsPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .get('/notifications')
      .then((res) => setItems(unwrap<NotificationItem[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_flag: true } : n)));
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, read_flag: true })));
      notify('All notifications marked as read', 'success');
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notification Center</h1>
          <p className="text-sm text-slate-500">Real-time Kafka alerts for claim submissions, reviews, clarifications, and settlements.</p>
        </div>
        <button
          onClick={markAllRead}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700"
        >
          <CheckCheck className="w-4 h-4 text-brand-600" />
          Mark All Read
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
          Loading notifications...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Bell className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">No notifications yet</p>
          <p className="text-slate-400 text-sm mt-1">Updates will appear here automatically as claims move through the lifecycle.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex items-start justify-between gap-4 transition ${
                n.read_flag ? 'bg-white border-slate-200' : 'bg-sky-50/70 border-sky-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.read_flag && <span className="w-2 h-2 rounded-full bg-sky-600" />}
                  <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {n.notification_type}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{n.message}</p>
                <p className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.read_flag && (
                <button
                  onClick={() => markRead(n.id)}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
