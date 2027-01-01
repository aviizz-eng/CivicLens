import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Database, LogIn, MapPin, Plus, Search } from 'lucide-react';
import { DashboardSkeleton, EmptyState, ErrorState } from '../components/common/StateFeedback';
import { SeverityBadge, StatusBadge } from '../components/common/StatusBadge';
import CategoryBreakdown from '../components/dashboard/CategoryBreakdown';
import DemoBanner from '../components/dashboard/DemoBanner';
import ReportDetailModal from '../components/dashboard/ReportDetailModal';
import SummaryCards from '../components/dashboard/SummaryCards';
import { useAuth } from '../context/authContextObject';
import { DEMO_REPORTS, ISSUE_CATEGORIES, REPORT_STATUSES } from '../data/demoReports';
import { apiRequest } from '../services/apiClient';
import { normalizeDbReport } from '../utils/reportHelpers';

function formatShortDate(isoString) {
  return new Date(isoString).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, accessToken, isSupabaseConfigured, loading: authLoading } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedReport, setSelectedReport] = useState(null);

  const [liveReports, setLiveReports] = useState([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [previewState, setPreviewState] = useState('data'); // 'data' | 'loading' | 'error'
  const [reloadNonce, setReloadNonce] = useState(0);

  const isLiveMode = Boolean(isSupabaseConfigured && user && accessToken);

  const retryLiveReports = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isLiveMode) {
      return undefined;
    }

    let cancelled = false;

    async function loadReports() {
      setLiveLoading(true);
      setLiveError('');
      try {
        const data = await apiRequest('/reports/my', { token: accessToken });
        if (!cancelled) {
          setLiveReports((data.reports || []).map(normalizeDbReport));
        }
      } catch (error) {
        if (!cancelled) {
          setLiveError(error.message || 'Unable to load your reports from the API.');
        }
      } finally {
        if (!cancelled) {
          setLiveLoading(false);
        }
      }
    }

    loadReports();
    return () => {
      cancelled = true;
    };
  }, [isLiveMode, accessToken, reloadNonce]);

  const sourceReports = isLiveMode ? liveReports : DEMO_REPORTS;

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceReports.filter((report) => {
      const matchesStatus = selectedStatus === 'All' || report.status === selectedStatus;
      const matchesCategory = selectedCategory === 'All' || report.category === selectedCategory;
      const matchesSearch =
        !q ||
        report.id.toLowerCase().includes(q) ||
        report.title.toLowerCase().includes(q) ||
        report.locationLabel.toLowerCase().includes(q) ||
        report.category.toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [sourceReports, searchQuery, selectedStatus, selectedCategory]);

  function resetFilters() {
    setSearchQuery('');
    setSelectedStatus('All');
    setSelectedCategory('All');
  }

  const showLoading = authLoading || (isLiveMode ? liveLoading : previewState === 'loading');
  const showError = isLiveMode ? Boolean(liveError) : previewState === 'error';

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
            Citizen Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Civic Issue Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track report statuses, category trends, and detailed status history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isLiveMode && (
            <div
              className="inline-flex items-center rounded-xl border border-slate-800 bg-navy-900 p-1 text-xs"
              role="group"
              aria-label="Preview UI states"
            >
              {[
                { id: 'data', label: 'Demo Data' },
                { id: 'loading', label: 'Loading UI' },
                { id: 'error', label: 'Error UI' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPreviewState(mode.id)}
                  className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    previewState === mode.id
                      ? 'bg-slate-800 text-teal-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          )}

          {!user && (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-navy-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4 text-teal-300" aria-hidden="true" />
              Sign In for Live Data
            </Link>
          )}

          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Report
          </Link>
        </div>
      </div>

      {isLiveMode ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-teal-500/30 bg-teal-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-teal-300" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-teal-200">
                Your reports
              </p>
              <p className="mt-0.5 text-xs text-teal-100/80">
                Open a report to add a comment or rate a completed repair. Use the bell for updates on issues you follow.
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-teal-400/40 bg-teal-400/15 px-3 py-1 font-mono text-[11px] font-semibold text-teal-200">
            LIVE
          </span>
        </div>
      ) : (
        <DemoBanner />
      )}

      {showLoading && <DashboardSkeleton />}

      {!showLoading && showError && (
        <ErrorState
          title={isLiveMode ? 'Could not load your reports' : 'Sample Error State Preview'}
          description={
            isLiveMode
              ? liveError
              : 'This demonstrates how CivicLens handles backend or network interruptions cleanly without crashing the dashboard.'
          }
          onRetry={isLiveMode ? retryLiveReports : () => setPreviewState('data')}
        />
      )}

      {!showLoading && !showError && (
        <>
          <SummaryCards reports={sourceReports} isDemoMode={!isLiveMode} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Reports List & Filters */}
            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-2xl border border-slate-800 bg-navy-900/80 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search report ID, title, or location..."
                      aria-label="Search reports"
                      className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:border-teal-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      aria-label="Filter by category"
                      className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-sm text-slate-200 focus:border-teal-400 focus:outline-none"
                    >
                      <option value="All">All Categories</option>
                      {ISSUE_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.label}>
                          {cat.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                      aria-label="Filter by status"
                      className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-sm text-slate-200 focus:border-teal-400 focus:outline-none"
                    >
                      <option value="All">All Statuses</option>
                      {REPORT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Showing <strong className="text-slate-200">{filteredReports.length}</strong> of{' '}
                    {sourceReports.length} {isLiveMode ? 'reports' : 'sample reports'}
                  </span>
                  {(searchQuery || selectedCategory !== 'All' || selectedStatus !== 'All') && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="font-medium text-teal-300 hover:text-teal-200"
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  {sourceReports.length === 0 ? (
                    <EmptyState
                      title="No civic reports submitted yet"
                      description="Your PostgreSQL account is connected. Submit your first issue photo and location to see live tracking here."
                      actionLabel="Report an Issue"
                      onAction={() => navigate('/report')}
                    />
                  ) : filteredReports.length === 0 ? (
                    <EmptyState
                      title="No matching reports"
                      description="Try clearing your search term or switching the category/status filter."
                      actionLabel="Reset all filters"
                      onAction={resetFilters}
                    />
                  ) : (
                    filteredReports.map((report) => (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => setSelectedReport(report)}
                        className="group flex w-full flex-col gap-3 rounded-xl border border-slate-800 bg-navy-950/70 p-4 text-left transition-all hover:border-teal-500/40 hover:bg-navy-950 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-teal-300">
                              {report.id}
                            </span>
                            <span className="text-xs text-slate-500">•</span>
                            <span className="text-xs font-medium text-slate-300">
                              {report.category}
                            </span>
                            <SeverityBadge severity={report.severity} />
                          </div>

                          <h3 className="mt-1.5 truncate text-sm font-semibold text-white group-hover:text-teal-200">
                            {report.title}
                          </h3>

                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                              {report.locationLabel}
                            </span>
                            <span>Updated {formatShortDate(report.updatedAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <StatusBadge status={report.status} />
                          <ChevronRight
                            className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-300"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Category Breakdown Sidebar */}
            <div className="lg:col-span-4">
              <CategoryBreakdown
                reports={sourceReports}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            </div>
          </div>
        </>
      )}

      <ReportDetailModal
        report={selectedReport}
        onDecision={() => { setSelectedReport(null); retryLiveReports(); }}
        onClose={() => setSelectedReport(null)}
        isDemoMode={!isLiveMode}
      />
    </div>
  );
}
