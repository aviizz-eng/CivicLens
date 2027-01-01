import ShareReport from '../report/ShareReport';
import CommunityPanel from '../community/CommunityPanel';
import ReportPhotos from '../community/ReportPhotos';
import { useEffect } from 'react';
import { Clock, MapPin, Sparkles, UserCheck, X } from 'lucide-react';
import { SeverityBadge, StatusBadge } from '../common/StatusBadge';

function formatTimestamp(isoString) {
  return new Date(isoString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function ReportDetailModal({ report, onClose, onVote, onDecision, isDemoMode = false }) {

  useEffect(() => {
    if (!report) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report, onClose]);

  if (!report) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
      onSubmit={e => e.stopPropagation()}
    >
      <ReportDetails report={report} onClose={onClose} onVote={onVote} onDecision={onDecision} isDemoMode={isDemoMode} />
    </div>
  );
}

export function ReportDetails({ report, onClose, onVote, onDecision, isDemoMode = false }) {
  return (
      <div
        className={`w-full max-w-2xl [overflow-wrap:anywhere] rounded-2xl border border-slate-700/80 bg-navy-900 p-6 shadow-2xl ${onClose ? 'max-h-[90vh] overflow-y-auto' : 'mx-auto'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-teal-300">{report.id}</span>
              {isDemoMode ? (
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                  Demo Record
                </span>
              ) : (
                <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-300 uppercase">
                  Live Record
                </span>
              )}
            </div>
            <h2 id="report-modal-title" className="mt-2 text-xl font-bold text-white">
              {report.title}
            </h2>
          </div>

          {onClose && <button
            type="button"
            onClick={onClose}
            aria-label="Close report details"
            className="rounded-lg border border-slate-800 p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>}
        </div>

        {!isDemoMode && <ShareReport key={report.id} code={report.id} />}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <StatusBadge status={report.status} />
          <SeverityBadge severity={report.severity} />
          <span className="rounded-md border border-slate-700 bg-navy-950 px-2.5 py-0.5 text-xs text-slate-300">
            {report.category}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <MapPin className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span>{report.locationLabel}</span>
          {typeof report.latitude === 'number' && typeof report.longitude === 'number' && (
            <span className="font-mono text-slate-500">
              ({report.latitude.toFixed(5)}, {report.longitude.toFixed(5)})
            </span>
          )}
        </div>

        <div className="mt-5 space-y-4">
          <ReportPhotos report={report} />
          <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Description
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">{report.description}</p>
          </div>

          {!isDemoMode && <CommunityPanel key={report.dbId} report={report} onVote={onVote} onDecision={onDecision} />}

          <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                {report.aiAssisted ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    AI-Assisted Suggestion (Citizen Confirmed)
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Manual Citizen Submission
                  </>
                )}
              </span>
              {report.aiAssisted && report.aiConfidence !== null && (
                <span className="font-mono text-xs text-slate-400">
                  Confidence: {Math.round(report.aiConfidence * 100)}%
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              <strong className="font-medium text-slate-200">Recommended Next Action:</strong>{' '}
              {report.recommendedAction}
            </p>
          </div>

          {report.complaintText && (
            <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4">
              <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Structured Complaint Draft
              </h3>
              <pre className="mt-2 font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-300">
                {report.complaintText}
              </pre>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Status History
            </h3>
            <ol className="mt-3 space-y-3 border-l border-slate-800 pl-4">
              {report.statusHistory.map((entry, idx) => (
                <li key={`${entry.status}-${idx}`} className="relative">
                  <span
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-navy-900 bg-teal-400"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{entry.status}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{entry.note}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
  );
}
