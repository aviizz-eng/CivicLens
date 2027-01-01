import { CheckCircle2, Clock, FileStack, SearchCheck } from 'lucide-react';

export default function SummaryCards({ reports, isDemoMode = false }) {
  const totalCount = reports.length;
  const pendingCount = reports.filter((r) =>
    ['Submitted', 'Under Review', 'In Progress'].includes(r.status),
  ).length;
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length;
  const underReviewCount = reports.filter((r) => r.status === 'Under Review').length;

  const cards = [
    {
      label: isDemoMode ? 'Total Demo Reports' : 'Total Reports',
      value: totalCount,
      hint: isDemoMode ? 'Sample submissions shown' : 'Your submitted civic reports',
      icon: FileStack,
      accent: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
    },
    {
      label: 'Pending / Active',
      value: pendingCount,
      hint: 'Submitted, review, or in progress',
      icon: Clock,
      accent: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
    },
    {
      label: 'Under Review',
      value: underReviewCount,
      hint: 'Awaiting field assignment',
      icon: SearchCheck,
      accent: 'text-teal-300 bg-teal-500/10 border-teal-500/25',
    },
    {
      label: 'Resolved',
      value: resolvedCount,
      hint: isDemoMode ? 'Verified closed in sample set' : 'Confirmed resolved reports',
      icon: CheckCircle2,
      accent: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
    },
  ];

  return (
    <section aria-label="Report summary metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5 transition-colors hover:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{card.label}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg border ${card.accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="tabular-nums mt-3 font-display text-3xl font-bold text-white">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
          </div>
        );
      })}
    </section>
  );
}
