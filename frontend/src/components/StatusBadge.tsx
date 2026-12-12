import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-slate-100 text-slate-700 border-slate-200',
  AI_PROCESSING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  UNDER_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  CLARIFICATION_REQUESTED: 'bg-amber-50 text-amber-800 border-amber-200',
  UNDER_INVESTIGATION: 'bg-orange-50 text-orange-800 border-orange-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAYMENT_PROCESSING: 'bg-teal-50 text-teal-700 border-teal-200',
  SETTLED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MEDIUM: 'bg-amber-50 text-amber-800 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-800 border-orange-200',
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export const StatusBadge: React.FC<{ value?: string | null }> = ({ value }) => {
  const key = (value || 'UNKNOWN').toUpperCase();
  const cls = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {key.replace(/_/g, ' ')}
    </span>
  );
};
