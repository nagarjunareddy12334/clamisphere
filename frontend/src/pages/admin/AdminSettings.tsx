import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api, getErrorMessage, unwrap } from '../../api/client';
import { useToast } from '../../context/ToastContext';

export const AdminSettings: React.FC = () => {
  const { notify } = useToast();
  const [configs, setConfigs] = useState<any[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});

  const load = () => {
    api
      .get('/configs')
      .then((res) => {
        const list = unwrap<any[]>(res);
        setConfigs(list);
        const map: Record<string, string> = {};
        list.forEach((c) => { map[c.config_key] = c.config_value; });
        setEdits(map);
      })
      .catch((err) => notify(getErrorMessage(err), 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const saveKey = async (key: string, description: string) => {
    try {
      await api.put(`/configs/${encodeURIComponent(key)}`, { configValue: edits[key], description });
      notify(`Updated ${key}`, 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">System Configurations</h1>
        <p className="text-sm text-slate-500">Tune AI risk thresholds, duplicate matching sensitivity, and settlement automation.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {configs.map((c) => (
          <div key={c.config_key} className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[220px]">
              <div className="font-mono text-sm font-semibold text-slate-900">{c.config_key}</div>
              <div className="text-xs text-slate-500 mt-0.5">{c.description}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={edits[c.config_key] ?? ''}
                onChange={(e) => setEdits({ ...edits, [c.config_key]: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm w-44"
              />
              <button
                onClick={() => saveKey(c.config_key, c.description)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
