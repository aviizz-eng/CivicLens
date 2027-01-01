import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/authContextObject';
import { apiRequest } from '../../services/apiClient';
import { supabase } from '../../services/supabaseClient';
import { normalizeDbReport } from '../../utils/reportHelpers';
import ReportDetailModal from '../dashboard/ReportDetailModal';

const inbox = '/community/notifications';

export default function NotificationBell() {
  const navigate = useNavigate();
  const { user, accessToken } = useAuth();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const container = useRef(null);
  const unread = items.filter(item => !item.read_at);

  useEffect(() => {
    let current = true;
    let sequence = 0;
    async function refresh() {
      const request = ++sequence;
      try {
        const data = await apiRequest(inbox, { token: accessToken });
        if (current && request === sequence) {
          setItems(data.notifications);
          setError('');
        }
      } catch {
        if (current) setError('Could not refresh updates. Retrying automatically.');
      }
    }
    refresh();
    const channel = supabase.channel('inbox-' + user.id)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'report_notifications', filter: 'user_id=eq.' + user.id,
      }, refresh).subscribe();
    // Catch up after sleep, dropped connections or a deployment without Realtime.
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 20000);
    window.addEventListener('focus', refresh);
    function dismiss(e) {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !container.current?.contains(e.target))) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      current = false;
      clearInterval(timer);
      supabase.removeChannel(channel);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [accessToken, user.id]);

  async function markRead(ids) {
    try {
      await apiRequest(inbox, { token: accessToken, method: 'PATCH', body: { ids } });
      setItems(old => old.map(item => ids.includes(item.id) ? { ...item, read_at: new Date() } : item));
    } catch {
      setError('Could not mark notifications as read.');
    }
  }

  async function view(item) {
    try {
      if (['Assigned','Overdue','Escalated · 24h overdue'].includes(item.status)) {
        setOpen(false);
        if (!item.read_at) markRead([item.id]);
        navigate('/operations');
        return;
      }
      const data = await apiRequest('/reports/track/' + encodeURIComponent(item.reference_code));
      setReport(normalizeDbReport(data.report));
      setOpen(false);
      if (!item.read_at) markRead([item.id]);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div ref={container} className="relative ml-auto mr-3">
      <button aria-label={`Notifications, ${unread.length} unread`} aria-expanded={open}
        className="relative rounded-lg border border-slate-700 p-2 text-slate-200 hover:text-teal-300"
        type="button" onClick={() => setOpen(!open)}>
        <Bell className="size-4" />
        {unread.length > 0 && <span className="absolute -top-2 -right-2 rounded-full bg-teal-300 px-1.5 text-[10px] font-bold leading-4 text-navy-950">{unread.length}</span>}
      </button>
      {open && (
        <section aria-label="Status updates" className="fixed inset-x-3 top-16 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-700 bg-navy-900 p-3 shadow-xl sm:absolute sm:top-12 sm:right-0 sm:left-auto sm:w-80">
          <div className="flex items-center justify-between gap-2 px-2 py-2 text-sm font-semibold">
            Status updates
            {unread.length > 0 &&
              <button className="flex items-center gap-1 text-xs text-teal-300" onClick={() => markRead(unread.map(n => n.id))}>
                <CheckCheck className="size-4" /> Mark all read
              </button>}
          </div>
          {error && <p role="alert" className="p-2 text-xs text-rose-300">{error}</p>}
          {!items.length && !error && <p className="p-2 text-xs leading-5 text-slate-400">Updates for reports you submit or upvote will appear here.</p>}
          {items.map(item => (
            <button key={item.id} onClick={() => view(item)}
              className="block w-full rounded-lg p-2 text-left text-xs hover:bg-slate-800">
              <span className={item.read_at ? 'text-slate-400' : 'font-semibold text-teal-300'}>
                {item.status} · {item.reference_code}
              </span>
              <span className="my-1 block truncate text-sm text-white">{item.title}</span>
              <span className="text-slate-400">{new Date(item.created_at).toLocaleString()}</span>
            </button>
          ))}
        </section>
      )}
      {report && createPortal(<ReportDetailModal report={report} onDecision={() => { setReport(null); navigate('/dashboard'); }} onClose={() => setReport(null)} />, document.body)}
    </div>
  );
}
