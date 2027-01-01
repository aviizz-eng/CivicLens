import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPinned } from 'lucide-react';
import { useAuth } from '../../context/authContextObject';
import { apiRequest } from '../../services/apiClient';
import { normalizeDbReport } from '../../utils/reportHelpers';
import ReportDetailModal from '../dashboard/ReportDetailModal';

export default function NearbyReports({ latitude, longitude, category }) {
  const { accessToken } = useAuth();
  const [matches, setMatches] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ latitude, longitude, category });
        const data = await apiRequest('/community/nearby?' + params, { token: accessToken });
        if (current) setMatches(data.reports);
      } catch {
        if (current) setError('Could not check nearby reports. You can still submit.');
      }
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [accessToken, category, latitude, longitude]);

  async function view(code) {
    setError('');
    try {
      const data = await apiRequest('/reports/track/' + encodeURIComponent(code));
      setReport(normalizeDbReport(data.report));
    } catch (err) {
      setError(err.message);
    }
  }

  if (matches?.length === 0) return <p className="text-xs text-slate-400">No open reports in this category within 150 m.</p>;
  if (!matches) return <p role="status" className="text-xs text-slate-400">{error || 'Checking nearby reports…'}</p>;
  return (
    <section className="space-y-2 rounded-xl border border-teal-500/30 bg-teal-500/5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-teal-200"><MapPinned className="size-4" /> Already reported nearby?</h3>
      <p className="text-xs leading-5 text-slate-300">Open a match to upvote it instead. If this is a different issue, continue with your report.</p>
      {matches.map(row => (
        <button type="button" key={row.id} onClick={() => view(row.reference_code)}
          className="block w-full rounded-lg bg-navy-950 p-3 text-left hover:ring-1 hover:ring-teal-400">
          <span className="block truncate text-sm font-medium text-white">{row.title}</span>
          <span className="text-xs text-teal-300">{row.distance_m} m away · {row.status} · View report</span>
        </button>
      ))}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {report && createPortal(<ReportDetailModal report={report} onClose={() => setReport(null)} />, document.body)}
    </section>
  );
}
