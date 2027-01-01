import { Info } from 'lucide-react';

export default function DemoBanner() {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-amber-200">
            Sample reports
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-100/80">
            Sign in to see your own reports, join discussions and follow repairs.
          </p>
        </div>
      </div>
      <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 font-mono text-[11px] font-semibold text-amber-200">
        DEMO
      </span>
    </div>
  );
}
