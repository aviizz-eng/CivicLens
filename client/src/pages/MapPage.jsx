import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, MapPin, Plus, Search } from 'lucide-react';
import { EmptyState, ErrorState } from '../components/common/StateFeedback';
import { SeverityBadge, StatusBadge } from '../components/common/StatusBadge';
import ReportDetailModal from '../components/dashboard/ReportDetailModal';
import IssueMapCanvas from '../components/map/IssueMapCanvas';
import { ISSUE_CATEGORIES, REPORT_STATUSES } from '../data/demoReports';
import { apiRequest } from '../services/apiClient';
import { normalizeDbReport } from '../utils/reportHelpers';

const LEGEND_ITEMS = [
  { status: 'Submitted', dotClass: 'bg-sky-400' },
  { status: 'Under Review', dotClass: 'bg-amber-400' },
  { status: 'In Progress', dotClass: 'bg-teal-400' },
  { status: 'Awaiting Confirmation', dotClass: 'bg-violet-400' },
  { status: 'Resolved', dotClass: 'bg-emerald-400' },
  { status: 'Rejected', dotClass: 'bg-rose-400' },
];

export default function MapPage() {
  const [reports, setReports] = useState([]);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [displayMode, setDisplayMode] = useState('pins'); // 'pins' | 'heatmap' | 'both'
  const [selectedReport, setSelectedReport] = useState(null);

  const [trackingQuery, setTrackingQuery] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');

  const [reloadNonce, setReloadNonce] = useState(0);

  const retryLoad = useCallback(() => setReloadNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function loadMapReports() {
      setLoading(true);
      setError('');
      try {
        const data = await apiRequest('/reports/map');
        if (!cancelled) {
          setConfigured(Boolean(data.configured));
          setReports((data.reports || []).map(normalizeDbReport));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load civic map reports.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMapReports();
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      const matchesCategory = categoryFilter === 'All' || r.category === categoryFilter;
      const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
      return matchesCategory && matchesStatus;
    });
  }, [reports, categoryFilter, statusFilter]);

  async function handleTrackLookup(event) {
    event.preventDefault();
    setTrackingError('');
    const code = trackingQuery.trim();
    if (!code) return;

    setTrackingLoading(true);
    try {
      const data = await apiRequest(`/reports/track/${encodeURIComponent(code)}`);
      if (data.report) {
        setSelectedReport(normalizeDbReport(data.report));
      }
    } catch (err) {
      setTrackingError(err.message || 'Could not locate that report ID.');
    } finally {
      setTrackingLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header & Track by ID */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
            Live Community Map
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Civic Issue Map &amp; Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Displays only verified coordinates from actual submitted reports—never fabricated pins.
          </p>
        </div>

        <form onSubmit={handleTrackLookup} className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={trackingQuery}
              onChange={(e) => setTrackingQuery(e.target.value)}
              placeholder="Track ID (e.g., CL-20261222-...)"
              aria-label="Track report by reference ID"
              className="w-full rounded-xl border border-slate-700/80 bg-navy-900 py-2 pr-3 pl-9 font-mono text-xs text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={trackingLoading || !trackingQuery.trim()}
            className="rounded-xl border border-slate-700 bg-navy-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            {trackingLoading ? 'Searching...' : 'Track Status'}
          </button>
          <Link
            to="/report"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Report Issue
          </Link>
        </form>
      </div>

      {trackingError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          {trackingError}
        </div>
      )}

      {!configured && !loading && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="font-semibold text-amber-200">Supabase is not configured on the backend yet</p>
            <p className="mt-0.5 text-amber-100/80">
              No synthetic markers are displayed. Once you add your Supabase credentials to{' '}
              <code>server/.env</code> and submit reports, real markers appear here automatically.
            </p>
          </div>
        </div>
      )}

      {/* Filters & Legend */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter map by category"
            className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="All">All Categories</option>
            {ISSUE_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.label}>
                {cat.label}
              </option>
            ))}
            <option value="Other">Other</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter map by status"
            className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            {REPORT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          {(categoryFilter !== 'All' || statusFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('All');
                setStatusFilter('All');
              }}
              className="text-xs font-medium text-teal-300 hover:text-teal-200"
            >
              Reset filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex rounded-xl border border-slate-800 bg-navy-950 p-1 text-[11px]"
            role="group"
            aria-label="Map layer mode"
          >
            {[
              { id: 'pins', label: 'Pins' },
              { id: 'heatmap', label: 'Density Heatmap' },
              { id: 'both', label: 'Both' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setDisplayMode(mode.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  displayMode === mode.id
                    ? 'bg-slate-800 text-teal-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            {LEGEND_ITEMS.map((item) => (
              <span key={item.status} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
                {item.status}
              </span>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Unable to load map reports"
          description={error}
          onRetry={retryLoad}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <IssueMapCanvas
              reports={filteredReports}
              selectedReportId={selectedReport?.id}
              onSelectReport={setSelectedReport}
              displayMode={displayMode}
            />
          </div>

          <aside className="space-y-3 rounded-2xl border border-slate-800 bg-navy-900/80 p-4 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                Mapped Reports ({loading ? '...' : filteredReports.length})
              </h2>
              <span className="text-[11px] text-slate-400">Click to inspect</span>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800/70" />
                ))}
              </div>
            ) : filteredReports.length === 0 ? (
              <EmptyState
                title="No mapped reports match"
                description={
                  reports.length === 0
                    ? 'Once citizens submit issues with map coordinates, markers will appear here.'
                    : 'No submitted reports match your active category or status filters.'
                }
              />
            ) : (
              <div className="max-h-[390px] space-y-2.5 overflow-y-auto pr-1">
                {filteredReports.map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => setSelectedReport(report)}
                    className="w-full rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-left transition-colors hover:border-teal-500/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-teal-300">
                        {report.id}
                      </span>
                      <StatusBadge status={report.status} />
                    </div>
                    <p className="mt-1.5 truncate text-xs font-semibold text-white">
                      {report.title}
                    </p>
                    {report.votes > 0 && (
                      <span className="mt-1 block text-[11px] text-teal-300">
                        {report.votes} {report.votes === 1 ? 'upvote' : 'upvotes'}
                      </span>
                    )}
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
                        {report.locationLabel}
                      </span>
                      <SeverityBadge severity={report.severity} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      <ReportDetailModal
        report={selectedReport}
        onDecision={() => { setSelectedReport(null); retryLoad(); }}
        onClose={() => setSelectedReport(null)}
        onVote={(id, votes) => setReports(old =>
          old.map(row => row.dbId === id ? { ...row, votes } : row))}
        isDemoMode={false}
      />
    </div>
  );
}
