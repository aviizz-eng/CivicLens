import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ReportDetails } from '../components/dashboard/ReportDetailModal';
import { apiRequest } from '../services/apiClient';
import { normalizeDbReport } from '../utils/reportHelpers';

export default function TrackingPage() {
  const { code } = useParams();
  return <TrackingResult key={code} code={code} />;
}

function TrackingResult({ code }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  function refresh() {
    setError('');
    setReport(null);
    setRevision(n => n + 1);
  }
  useEffect(() => {
    let current = true;
    apiRequest('/reports/track/' + encodeURIComponent(code))
      .then(data => { if (current) setReport(normalizeDbReport(data.report)); })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [code, revision]);

  return <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
    <div className="mx-auto flex max-w-2xl flex-wrap justify-between gap-3 text-sm text-teal-300">
      <Link to="/map">Explore the issue map</Link>
      <button onClick={refresh}>Refresh status</button>
    </div>
    {error ? <p role="alert" className="break-words text-rose-300">{error}</p> :
      report ? <ReportDetails report={report} onDecision={refresh}
        onVote={(_, votes) => setReport(old => old && ({ ...old, votes }))} /> :
        <p role="status">Loading report…</p>}
  </div>;
}
