import { Department, VisionTool } from '../components/report/AssistantTools';
import { Link } from 'react-router-dom';
import CommunityPanel from '../components/community/CommunityPanel';
import ReportPhotos from '../components/community/ReportPhotos';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CopyCheck,
  Flame,
  MapPin,
  Search,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import { DashboardSkeleton, EmptyState, ErrorState } from '../components/common/StateFeedback';
import { SeverityBadge, StatusBadge } from '../components/common/StatusBadge';
import { useAuth } from '../context/authContextObject';
import { ISSUE_CATEGORIES, REPORT_STATUSES } from '../data/demoReports';
import { apiRequest } from '../services/apiClient';
import { normalizeDbReport } from '../utils/reportHelpers';

const SEVERITY_OPTIONS = ['Low', 'Medium', 'High', 'Critical'];

const PRIORITY_BADGE_STYLES = {
  Urgent: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  High: 'border-orange-500/35 bg-orange-500/10 text-orange-200',
  Normal: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  Low: 'border-slate-700 bg-slate-800/80 text-slate-300',
  Closed: 'border-slate-800 bg-slate-900 text-slate-500',
};

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatHours(hours) {
  if (hours === null || hours === undefined) return '—';
  if (hours < 24) return `${hours} h`;
  const days = (hours / 24).toFixed(1);
  return `${hours} h (${days} d)`;
}

export default function AdminDashboardPage() {
  const { accessToken } = useAuth();

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPairs, setTotalPairs] = useState(0);
  const pageSize = 15;
  const [reports, setReports] = useState([]);
  const [analytics, setAnalytics] = useState({
    totalReports: 0,
    byStatus: {},
    byCategory: {},
    bySeverity: {},
  });
  const [duplicatePairs, setDuplicatePairs] = useState([]);
  const [intelligence, setIntelligence] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('reports'); // 'reports' | 'duplicates' | 'analytics'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [sortBy, setSortBy] = useState('priority'); // 'priority' | 'newest'

  const [selectedReport, setSelectedReport] = useState(null);
  const [nextStatus, setNextStatus] = useState('Under Review');
  const [comparing, setComparing] = useState(false);
  const [proof, setProof] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [targetCode, setTargetCode] = useState('');
  const [duplicateOfId, setDuplicateOfId] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updateSuccess, setUpdateSuccess] = useState('');

  const [reloadNonce, setReloadNonce] = useState(0);
  const triggerReload = useCallback(() => setReloadNonce((n) => n + 1), []);

  useEffect(() => {
    if (!accessToken) return undefined;
    let cancelled = false;

    async function loadAdminData() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          view: activeTab, page, pageSize, search, sort: sortBy,
          status: statusFilter, category: categoryFilter, severity: severityFilter,
        });
        const data = await apiRequest(`/admin/reports?${params}`, { token: accessToken });
        if (cancelled) return;
        const count = activeTab === 'duplicates' ? data.totalPairs : data.total;
        const last = Math.max(1, Math.ceil(count / pageSize));
        if (page > last) {
          setPage(last);
          return;
        }
        setReports(data.reports.map(normalizeDbReport));
        setTotal(data.total);
        setTotalPairs(data.totalPairs);
        setAnalytics(data.analytics);
        setDuplicatePairs((data.candidatePairs || []).map(pair => ({
          ...pair,
          olderReport: normalizeDbReport(pair.olderReport),
          newerReport: normalizeDbReport(pair.newerReport),
        })));
        setIntelligence(data.intelligence);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load admin reports.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    const timer = setTimeout(loadAdminData, search ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [accessToken, reloadNonce, page, search, activeTab, sortBy, statusFilter, categoryFilter, severityFilter]);

  const pageCount = Math.ceil((activeTab === 'duplicates' ? totalPairs : total) / pageSize);

  function openReportForReview(report, preset = null) {
    setSelectedReport(report);
    setTargetCode('');
    setProof(null);
    setNextStatus(preset?.status || report.status);
    setStatusNote(preset?.note || '');
    setDuplicateOfId(preset?.duplicateOfId ?? report.duplicateOfId ?? '');
    setUpdateError('');
    setUpdateSuccess('');
  }

  async function handleStatusUpdate(event) {
    event.preventDefault();
    if (!selectedReport) return;

    setUpdateError('');
    setUpdateSuccess('');

    if (statusNote.trim().length < 3) {
      setUpdateError('Please provide a brief reviewer note (at least 3 characters).');
      return;
    }

    setUpdatingStatus(true);
    try {
      let duplicateId = duplicateOfId;
      if (duplicateId === 'reference') {
        if (!targetCode.trim()) throw new Error('Enter the original report reference.');
        const original = await apiRequest('/reports/track/' + encodeURIComponent(targetCode.trim()));
        duplicateId = original.report.id;
      }
      const payload = {
        status: nextStatus,
        note: statusNote.trim(),
        duplicate_of_id: duplicateId || null,
      };
      let body = payload;
      if (proof && nextStatus === 'Resolved') {
        body = new FormData();
        for (const [key, value] of Object.entries(payload)) body.set(key, value ?? '');
        body.set('photo', proof);
      }
      const res = await apiRequest(`/admin/reports/${selectedReport.dbId}/status`, {
        method: 'PATCH',
        token: accessToken,
        body,
      });

      const updated = normalizeDbReport({
        ...res.report,
        reporter: selectedReport.reporter,
      });
      setSelectedReport(updated);
      setProof(null);
      setDuplicateOfId(updated.duplicateOfId ?? '');
      setStatusNote('');
      setUpdateSuccess(`Status updated to "${updated.status}" and recorded in history.`);
      triggerReload();
    } catch (err) {
      setUpdateError(err.message || 'Failed to update report status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  const submittedOrReview =
    (analytics.byStatus['Submitted'] || 0) + (analytics.byStatus['Under Review'] || 0);
  const inProgressCount = analytics.byStatus['In Progress'] || 0;
  const resolvedCount = analytics.byStatus['Resolved'] || 0;
  const resStats = intelligence?.resolutionAnalytics;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Admin Role Verified
          </div>
          <Link to="/operations" className="ml-3 text-xs font-semibold text-teal-300">Dispatch jobs →</Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            CivicLens Admin Console
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Prioritize reports, publish status updates, inspect duplicate matches, and track
            neighborhood intelligence.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div
          className="flex flex-wrap rounded-xl border border-slate-800 bg-navy-900 p-1 text-xs sm:inline-flex"
          role="tablist"
          aria-label="Admin sections"
        >
          {[
            { id: 'reports', label: `All Reports (${analytics.totalReports})` },
            { id: 'duplicates', label: `Duplicate Review (${totalPairs})` },
            { id: 'analytics', label: 'Intelligence & Analytics' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => { setPage(1); setActiveTab(tab.id); }}
              className={`rounded-lg px-3 py-2 font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'bg-slate-800 text-teal-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real Database Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Submitted', value: analytics.totalReports, color: 'text-white' },
          { label: 'Needs Triage', value: submittedOrReview, color: 'text-amber-300' },
          { label: 'In Progress', value: inProgressCount, color: 'text-teal-300' },
          { label: 'Resolved', value: resolvedCount, color: 'text-emerald-300' },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5"
          >
            <p className="text-xs font-medium text-slate-400">{metric.label}</p>
            <p className={`tabular-nums mt-2 font-display text-3xl font-bold ${metric.color}`}>
              {loading ? '...' : metric.value}
            </p>
          </div>
        ))}
      </section>

      {loading && <DashboardSkeleton />}

      {!loading && error && (
        <ErrorState
          title="Unable to load Admin Console"
          description={error}
          onRetry={triggerReload}
        />
      )}

      {activeTab === 'reports' && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search" maxLength={180}
                value={search}
                onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                placeholder="Search ID, title, area, or citizen email..."
                aria-label="Search all admin reports"
                className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <select
                value={sortBy}
                onChange={(e) => { setPage(1); setSortBy(e.target.value); }}
                aria-label="Sort admin reports"
                className="rounded-xl border border-teal-500/40 bg-navy-950 px-3 py-2 text-xs font-semibold text-teal-200 focus:border-teal-400 focus:outline-none"
              >
                <option value="priority">Sort: Highest Priority</option>
                <option value="newest">Sort: Newest First</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
                aria-label="Filter admin reports by status"
                className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
              >
                <option value="All">All Statuses</option>
                {REPORT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => { setPage(1); setCategoryFilter(e.target.value); }}
                aria-label="Filter admin reports by category"
                className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
              >
                <option value="All">All Categories</option>
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.label}>
                    {c.label}
                  </option>
                ))}
                <option value="Other">Other</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => { setPage(1); setSeverityFilter(e.target.value); }}
                aria-label="Filter admin reports by severity"
                className="rounded-xl border border-slate-700/80 bg-navy-950 px-3 py-2 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
              >
                <option value="All">All Severities</option>
                {SEVERITY_OPTIONS.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading || error ? null : reports.length === 0 ? (
            <EmptyState
              title="No reports found"
              description={
                analytics.totalReports === 0
                  ? 'No citizen reports have been submitted to PostgreSQL yet.'
                  : 'No reports match your active search or filter criteria.'
              }
            />
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const tierStyle =
                  PRIORITY_BADGE_STYLES[report.priorityTier] || PRIORITY_BADGE_STYLES.Normal;
                return (
                  <button
                    key={report.dbId}
                    type="button"
                    onClick={() => openReportForReview(report)}
                    className="flex w-full flex-col gap-3 rounded-xl border border-slate-800 bg-navy-950/70 p-4 text-left transition-colors hover:border-teal-500/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-300">
                          {report.id}
                        </span>
                        {report.priorityTier && (
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${tierStyle}`}
                          >
                            {report.priorityTier}{' '}
                            {report.priorityTier !== 'Closed' ? `(${report.priorityScore})` : ''}
                          </span>
                        )}
                        <span className="text-xs text-slate-400">{report.category}</span>
                        <SeverityBadge severity={report.severity} />
                        {report.duplicateOfId && (
                          <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                            Linked Duplicate
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 truncate text-sm font-semibold text-white">
                        {report.title}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                          {report.locationLabel}
                        </span>
                        {report.reporter?.email && (
                          <span>Reporter: {report.reporter.email}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {report.votes > 0 && (
                        <span className="text-xs text-teal-300">{report.votes} {report.votes === 1 ? 'upvote' : 'upvotes'}</span>
                      )}
                      <StatusBadge status={report.status} />
                      <span className="text-xs font-medium text-teal-300">Review →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!loading && !error && activeTab === 'duplicates' && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <CopyCheck className="h-5 w-5 text-sky-400" aria-hidden="true" />
              Smart Duplicate Candidates (Location + Category + Image Similarity)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Scores combine proximity within 200 m, category alignment, and 64-bit perceptual image
              hash (dHash) similarity.
            </p>
          </div>

          {duplicatePairs.length === 0 ? (
            <EmptyState
              title="No duplicate candidates detected"
              description="Active reports are currently distinct across location proximity, category, and image similarity."
            />
          ) : (
            <div className="space-y-3">
              {duplicatePairs.map((pair) => (
                <div
                  key={`${pair.olderReport.dbId}-${pair.newerReport.dbId}`}
                  className="rounded-xl border border-slate-800 bg-navy-950/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 font-mono font-semibold text-teal-300">
                        Match: {pair.combinedScore}%
                      </span>
                      <span className="text-sky-300">
                        {pair.category} • {pair.distanceMeters} m apart
                      </span>
                      <span className="font-mono text-slate-400">
                        Image similarity:{' '}
                        {pair.imageSimilarity !== null
                          ? `${Math.round(pair.imageSimilarity * 100)}%`
                          : 'N/A (no dHash)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openReportForReview(pair.newerReport, {
                          status: 'Rejected',
                          duplicateOfId: pair.olderReport.dbId,
                          note: `Duplicate of ${pair.olderReport.id} (${pair.distanceMeters} m away, ${pair.combinedScore}% match).`,
                        })
                      }
                      className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                    >
                      Review &amp; Flag Newer as Duplicate
                    </button>
                  </div>

                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-navy-900/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-400 uppercase">
                        Earlier Report
                      </p>
                      <p className="mt-1 font-mono text-xs text-teal-300">
                        {pair.olderReport.id}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        {pair.olderReport.title}
                      </p>
                      <div className="mt-2">
                        <StatusBadge status={pair.olderReport.status} />
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-navy-900/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-400 uppercase">
                        Newer Candidate
                      </p>
                      <p className="mt-1 font-mono text-xs text-teal-300">
                        {pair.newerReport.id}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        {pair.newerReport.title}
                      </p>
                      <div className="mt-2">
                        <StatusBadge status={pair.newerReport.status} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && !error && activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Resolution Time Analytics */}
          <section className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5">
            <div className="flex items-center gap-2">
              <Timer className="h-5 w-5 text-teal-300" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Resolution Time Analytics</h2>
            </div>

            {!resStats || resStats.resolvedCount === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No reports have reached <strong>Resolved</strong> status yet. Real resolution
                averages appear here automatically once reports are closed.
              </p>
            ) : (
              <div className="mt-4 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Resolved Reports', value: resStats.resolvedCount },
                    {
                      label: 'Average Resolution Time',
                      value: formatHours(resStats.averageResolutionHours),
                    },
                    {
                      label: 'Median Resolution Time',
                      value: formatHours(resStats.medianResolutionHours),
                    },
                    {
                      label: 'Fastest / Slowest',
                      value: `${formatHours(resStats.fastestResolutionHours)} / ${formatHours(resStats.slowestResolutionHours)}`,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-800 bg-navy-950/70 p-4"
                    >
                      <p className="text-xs text-slate-400">{item.label}</p>
                      <p className="tabular-nums mt-1.5 font-display text-lg font-bold text-white">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                {resStats.byCategory.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-4 font-medium">Category</th>
                          <th className="py-2 pr-4 font-medium">Resolved Count</th>
                          <th className="py-2 font-medium">Average Resolution Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-slate-200">
                        {resStats.byCategory.map((row) => (
                          <tr key={row.category}>
                            <td className="py-2.5 pr-4 font-medium">{row.category}</td>
                            <td className="tabular-nums py-2.5 pr-4 font-mono">
                              {row.resolvedCount}
                            </td>
                            <td className="tabular-nums py-2.5 font-mono text-teal-300">
                              {formatHours(row.averageHours)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Repeated Issue Hotspots & Neighborhood Analytics */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-400" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">
                  Repeated Issue Hotspots (250 m)
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Locations with 2+ historical or active reports of the same category within 250 m.
              </p>

              {!intelligence?.hotspots || intelligence.hotspots.length === 0 ? (
                <p className="mt-4 text-xs text-slate-400">
                  No repeated issue clusters detected yet.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {intelligence.hotspots.map((spot) => (
                    <div
                      key={spot.id}
                      className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{spot.category}</span>
                        <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-orange-300">
                          {spot.totalCount} reports
                        </span>
                      </div>
                      <p className="mt-1 text-slate-400">{spot.sampleLocationLabel}</p>
                      <p className="mt-2 text-teal-200">{spot.inspectionDate
                        ? 'Suggested inspection · ' + new Date(spot.inspectionDate).toLocaleDateString() + ' (median recurrence interval)'
                        : 'Insufficient history for a maintenance estimate'}</p>
                      <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                        Active: {spot.activeCount} • Resolved: {spot.resolvedCount}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5 lg:col-span-7">
              <h2 className="text-base font-semibold text-white">Neighborhood-Level Analytics</h2>
              <p className="mt-1 text-xs text-slate-400">
                Breakdown derived from submitted area/ward labels.
              </p>

              {!intelligence?.neighborhoodAnalytics ||
              intelligence.neighborhoodAnalytics.length === 0 ? (
                <p className="mt-4 text-xs text-slate-400">No area records available yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Area / Ward</th>
                        <th className="py-2 pr-3 font-medium">Total</th>
                        <th className="py-2 pr-3 font-medium">Active</th>
                        <th className="py-2 pr-3 font-medium">High/Crit</th>
                        <th className="py-2 pr-3 font-medium">Avg Resolve</th>
                        <th className="py-2 font-medium">Top Issue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-200">
                      {intelligence.neighborhoodAnalytics.map((row) => (
                        <tr key={row.neighborhood}>
                          <td className="py-2.5 pr-3 font-medium text-white">
                            {row.neighborhood}
                          </td>
                          <td className="tabular-nums py-2.5 pr-3 font-mono">{row.total}</td>
                          <td className="tabular-nums py-2.5 pr-3 font-mono text-amber-300">
                            {row.active}
                          </td>
                          <td className="tabular-nums py-2.5 pr-3 font-mono text-rose-300">
                            {row.highOrCritical}
                          </td>
                          <td className="tabular-nums py-2.5 pr-3 font-mono text-teal-300">
                            {formatHours(row.avgResolutionHours)}
                          </td>
                          <td className="py-2.5 text-slate-300">{row.topCategory}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Distribution Cards */}
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { title: 'By Status', data: analytics.byStatus },
              { title: 'By Category', data: analytics.byCategory },
              { title: 'By Severity', data: analytics.bySeverity },
            ].map((group) => {
              const entries = Object.entries(group.data || {});
              return (
                <div
                  key={group.title}
                  className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5"
                >
                  <h3 className="text-sm font-semibold text-white">{group.title}</h3>
                  {entries.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-400">No database records yet.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {entries.map(([label, count]) => {
                        const pct = analytics.totalReports
                          ? Math.round((count / analytics.totalReports) * 100)
                          : 0;
                        return (
                          <li key={label} className="text-xs">
                            <div className="flex justify-between text-slate-200">
                              <span>{label}</span>
                              <span className="tabular-nums font-mono text-slate-400">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full bg-teal-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!error && activeTab !== 'analytics' && pageCount > 1 && (
        <nav aria-label="Results pages" className="flex items-center justify-center gap-4 text-sm text-slate-300">
          <button disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}
            className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-40">Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button disabled={page >= pageCount || loading} onClick={() => setPage(page + 1)}
            className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-40">Next</button>
        </nav>
      )}

      {/* Admin Report Review & Status Update Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-review-title"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto [overflow-wrap:anywhere] rounded-2xl border border-slate-700/80 bg-navy-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="font-mono text-xs font-semibold text-teal-300">
                  {selectedReport.id}
                </span>
                <h2 id="admin-review-title" className="mt-1 text-xl font-bold text-white">
                  {selectedReport.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                aria-label="Close review modal"
                className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <ReportPhotos report={selectedReport} />
                <Department category={selectedReport.category} />

                <div className="space-y-2 rounded-xl border border-slate-800 bg-navy-950/70 p-4 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge status={selectedReport.status} />
                    <SeverityBadge severity={selectedReport.severity} />
                    {selectedReport.priorityTier && (
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          PRIORITY_BADGE_STYLES[selectedReport.priorityTier] ||
                          PRIORITY_BADGE_STYLES.Normal
                        }`}
                      >
                        Priority: {selectedReport.priorityTier} ({selectedReport.priorityScore})
                      </span>
                    )}
                  </div>
                  <p className="text-slate-300">
                    <strong>Category:</strong> {selectedReport.category}
                  </p>
                  <p className="text-slate-300">
                    <strong>Location:</strong> {selectedReport.locationLabel}
                  </p>
                  {selectedReport.reporter && (
                    <p className="text-slate-400">
                      <strong>Reporter:</strong> {selectedReport.reporter.full_name || 'Citizen'} (
                      {selectedReport.reporter.email})
                    </p>
                  )}
                  <p className="pt-1 leading-relaxed text-slate-200">
                    {selectedReport.description}
                  </p>
                </div>
                <CommunityPanel key={selectedReport.dbId} report={selectedReport} />
              </div>

              {/* Status Management Form */}
              <div className="space-y-4">
                {selectedReport.dispatched ? (
                  <Link to="/operations" className="block rounded-xl border border-teal-500/40 p-4 text-sm text-teal-300">Manage this job in Operations →</Link>
                ) : <form
                  onSubmit={handleStatusUpdate}
                  className="space-y-3 rounded-xl border border-slate-800 bg-navy-950/70 p-4"
                >
                  <h3 className="text-sm font-semibold text-white">Update Report Status</h3>

                  {updateError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{updateError}</span>
                    </div>
                  )}

                  {updateSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{updateSuccess}</span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-next-status"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Status
                    </label>
                    <select
                      id="admin-next-status"
                      value={nextStatus}
                      onChange={(e) => { setNextStatus(e.target.value); setProof(null); }}
                      className="mt-1 w-full rounded-xl border border-slate-700/80 bg-navy-900 px-3 py-2 text-xs text-white focus:border-teal-400 focus:outline-none"
                    >
                      {REPORT_STATUSES.filter(s => s !== 'Awaiting Confirmation').map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {nextStatus === 'Resolved' && (
                    <label className="block text-xs font-medium text-slate-300">
                      After repair photo (optional)
                      <input key={selectedReport.updatedAt} type="file" disabled={comparing} accept="image/jpeg,image/webp,image/png"
                        aria-label="After repair photo" onChange={e => setProof(e.target.files[0] || null)}
                        className="mt-2 block w-full min-w-0 text-xs text-slate-400 file:mr-2 file:rounded-lg file:bg-teal-500/10 file:px-3 file:py-2 file:text-teal-300" />
                      <span className="mt-1 block text-[11px] text-slate-400">Public · JPEG, PNG or WebP up to 5 MB</span>
                    </label>
                  )}
                  {proof && <VisionTool key={proof.name + proof.lastModified} file={proof}
                    reportId={selectedReport.dbId} busy={comparing} setBusy={setComparing} />}
                  <div>
                    <label
                      htmlFor="admin-status-note"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Reviewer note (public status history)
                    </label>
                    <textarea
                      id="admin-status-note"
                      rows={3}
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="e.g., Verified photo and assigned to municipal road team."
                      className="mt-1 w-full rounded-xl border border-slate-700/80 bg-navy-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-duplicate-target"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Link as Duplicate Of (optional)
                    </label>
                    <select
                      id="admin-duplicate-target"
                      value={duplicateOfId}
                      onChange={(e) => setDuplicateOfId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-700/80 bg-navy-900 px-3 py-2 text-xs text-white focus:border-teal-400 focus:outline-none"
                    >
                      <option value="">None (unique report)</option>
                      <option value="reference">Find by reference on any page…</option>
                      {duplicateOfId && duplicateOfId !== 'reference' && !reports.some(r => r.dbId === duplicateOfId) && (
                        <option value={duplicateOfId}>
                          {duplicatePairs.find(pair => pair.olderReport.dbId === duplicateOfId)?.olderReport.id || 'Linked report'}
                        </option>
                      )}
                      {reports
                        .filter((r) => r.dbId !== selectedReport.dbId)
                        .map((r) => (
                          <option key={r.dbId} value={r.dbId}>
                            {r.id} — {r.title}
                          </option>
                        ))}
                    </select>
                    {duplicateOfId === 'reference' && (
                      <input aria-label="Original report reference" placeholder="CL-YYYYMMDD-XXXXXX"
                        value={targetCode} onChange={e => setTargetCode(e.target.value)} maxLength={40}
                        className="mt-2 w-full rounded-lg border border-slate-700 bg-navy-900 p-2 text-xs" />
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={updatingStatus || comparing}
                    className="w-full rounded-xl bg-teal-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
                  >
                    {updatingStatus ? 'Saving Status...' : 'Save Status Update'}
                  </button>
                </form>}

                {/* Status History Timeline */}
                <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4">
                  <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Status History
                  </h3>
                  <ol className="mt-3 space-y-2.5 border-l border-slate-800 pl-4">
                    {selectedReport.statusHistory.map((entry, idx) => (
                      <li key={`${entry.status}-${idx}`} className="relative">
                        <span
                          className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal-400"
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-white">{entry.status}</span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{entry.note}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
