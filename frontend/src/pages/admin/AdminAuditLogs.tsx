import React, { useEffect, useState } from 'react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const AdminAuditLogs: React.FC = () => {
  const { notify } = useToast();
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    api
      .get('/audit-logs?limit=150')
      .then((res) => setLogs(unwrap<any[]>(res)))
      .catch((err) => notify(getErrorMessage(err), 'error'));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Security & Compliance Audit Logs</h1>
        <p className="text-sm text-slate-500">Immutable record of authentication, document access, reviewer adjudications, and system changes.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Timestamp</th>
                <th className="px-4 py-3 text-left">Actor</th>
                <th className="px-4 py-3 text-left">Service</th>
                <th className="px-4 py-3 text-left">Action</th>
                <th className="px-4 py-3 text-left">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{l.actor_email || 'system'}</td>
                  <td className="px-4 py-2.5 font-mono text-brand-700">{l.service_name}</td>
                  <td className="px-4 py-2.5 font-semibold">{l.action}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{l.resource_type}: {l.resource_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
