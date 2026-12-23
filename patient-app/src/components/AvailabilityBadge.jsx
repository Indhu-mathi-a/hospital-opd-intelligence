const STATUS_STYLES = {
  AVAILABLE: {
    label: 'Available',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  IN_CONSULTATION: {
    label: 'In Consultation',
    classes: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  DELAYED: {
    label: 'Delayed',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ON_BREAK: {
    label: 'On Break',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function AvailabilityBadge({ status }) {
  if (!status) return null;
  const config = STATUS_STYLES[status] || {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${config.classes}`}
    >
      {config.label}
    </span>
  );
}
