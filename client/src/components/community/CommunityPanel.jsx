import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowBigUp, MessageSquare, Star, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/authContextObject';
import { apiRequest } from '../../services/apiClient';

const field = 'w-full rounded-xl border border-slate-700 bg-navy-950 p-3 text-sm text-white placeholder:text-slate-500 focus:border-teal-400';
const action = 'rounded-lg bg-teal-400 px-3 py-2 text-xs font-semibold text-navy-950 hover:bg-teal-300 disabled:opacity-50';

function ResolutionRating({ feedback, onSave, busy }) {
  const [rating, setRating] = useState(feedback?.rating || 0);
  const [note, setNote] = useState(feedback?.note || '');
  const [saved, setSaved] = useState(false);
  return (
    <form className="space-y-2 border-b border-slate-700/70 pb-4" onSubmit={async e => {
      e.preventDefault();
      setSaved(await onSave({ rating, note }));
    }}>
      <h4 className="font-semibold text-white">How was the repair?</h4>
      <fieldset className="flex items-center">
        <legend className="sr-only">Repair rating</legend>
        {[1, 2, 3, 4, 5].map(n => (
          <label key={n} className="cursor-pointer p-1">
            <input type="radio" name="rating" aria-label={n + ' out of 5'} value={n}
              className="peer sr-only" checked={rating === n}
              onChange={() => { setRating(n); setSaved(false); }} />
            <Star aria-hidden className={`size-6 peer-focus-visible:outline ${n <= rating ? 'fill-amber-300 text-amber-300' : 'text-slate-500'}`} />
          </label>
        ))}
        <span className="ml-2 text-xs text-slate-400">{rating ? rating + ' / 5' : 'Choose a rating'}</span>
      </fieldset>
      <textarea rows={2} maxLength={500} aria-label="Repair feedback" placeholder="Optional feedback for the team"
        value={note} onChange={e => { setNote(e.target.value); setSaved(false); }} className={field} />
      <div className="flex flex-wrap items-center gap-3">
        <button className={action} disabled={busy || !rating}>{feedback ? 'Update rating' : 'Submit rating'}</button>
        <span role="status" className="text-xs text-teal-300">{saved ? 'Feedback saved' : 'Shared with admins only'}</span>
      </div>
    </form>
  );
}

export default function CommunityPanel({ report, onVote, onDecision }) {
  const { accessToken } = useAuth();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [body, setBody] = useState('');
  const base = '/community/' + report.dbId;

  useEffect(() => {
    if (!accessToken) return;
    let current = true;
    apiRequest(base + '?page=' + page, { token: accessToken })
      .then(result => { if (current) { setError(''); setData(result); } })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [accessToken, base, page, reload, report.status]);

  async function send(path, method, payload, done) {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest(base + path, { token: accessToken, method, body: payload });
      done(result);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function decide(action) {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/operations/' + report.dbId + '/' + action, {
        token: accessToken, method: 'POST', body: { version: data.version, note: reason.trim() },
      });
      setData(old => ({ ...old, status: result.status, version: null }));
      onDecision(result.status);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  if (!accessToken) {
    return (
      <p className="rounded-xl border border-slate-800 p-4 text-sm text-slate-300">
        {report.votes} {report.votes === 1 ? 'upvote' : 'upvotes'} · <Link to="/login" className="font-semibold text-teal-300">Sign in</Link> to follow issues and join the discussion.
      </p>
    );
  }

  const closed = data && ['Resolved', 'Rejected'].includes(data.status);
  return (
    <section aria-label="Community" className="space-y-4 rounded-2xl border border-slate-700/80 bg-navy-900 p-4 text-sm">
      {error && <p role="alert" className="text-rose-300">{error} <button type="button" className="underline" onClick={() => setReload(n => n + 1)}>Refresh</button></p>}
      {!data && !error && <p className="text-slate-400">Loading discussion…</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || (closed && !data.voted)}
              aria-pressed={data.voted} aria-label={data.voted ? 'Remove upvote' : 'Upvote'}
              onClick={() => send('/vote', 'PUT', { voted: !data.voted }, result => {
                setData(old => ({ ...old, ...result }));
                onVote?.(report.dbId, result.votes);
              })}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 px-3 py-2 text-xs font-semibold text-teal-300 aria-pressed:bg-teal-400 aria-pressed:text-navy-950 disabled:opacity-60">
              <ArrowBigUp className="size-4" /> {data.voted ? 'Upvoted' : 'Upvote'} · {data.votes}
            </button>
            <p className="flex-1 text-xs text-slate-400">
              {closed ? 'Voting closed' : data.voted || data.owner ? 'You’ll receive status updates.' : 'Upvote to follow this issue.'}
            </p>
          </div>
          {data.version && onDecision && (
            <div className="space-y-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
              <h3 className="font-semibold text-violet-200">Has the issue been fixed?</h3>
              {report.status === 'Awaiting Confirmation' && report.afterUrl &&
                Date.parse(report.updatedAt) === Date.parse(data.version) ? (
                <>
                  <p className="text-xs text-slate-300">Check the repair photo above. Confirm to close this report, or tell the crew what still needs work.</p>
                  <button type="button" className={action} disabled={busy} onClick={() => decide('confirm')}>Confirm repair</button>
                  <textarea aria-label="Reason for further work" className={field} rows={2} maxLength={500}
                    placeholder="What is still wrong? This note will be public." value={reason} onChange={e => setReason(e.target.value)} />
                  <button type="button" disabled={busy || reason.trim().length < 3} className="rounded-lg border border-amber-500/50 px-3 py-2 text-xs text-amber-200 disabled:opacity-50" onClick={() => decide('return')}>Request further work</button>
                </>
              ) : <p>Refresh the report to see the latest repair photo.</p>}
            </div>
          )}
          {data.status === 'Resolved' && data.owner && (
            <ResolutionRating feedback={data.feedback} busy={busy}
              onSave={payload => send('/feedback', 'PUT', payload, feedback => setData(old => ({ ...old, feedback })))} />
          )}
          {!data.owner && data.feedback && (
            <p className="break-words rounded-lg bg-navy-950 p-3 text-xs text-amber-200">
              Citizen rating · {data.feedback.rating}/5 {data.feedback.note}
            </p>
          )}
          <h3 className="flex items-center gap-2 font-semibold text-white">
            <MessageSquare className="size-4 text-teal-300" /> Comments ({data.totalComments})
          </h3>
          <form className="space-y-2" onSubmit={e => {
            e.preventDefault();
            send('/comments', 'POST', { body }, () => {
              setBody('');
              setPage(1);
              setReload(n => n + 1);
            });
          }}>
            <textarea aria-label="Add comment" rows={2} maxLength={1000} className={field}
              placeholder="Add a local observation…" value={body} onChange={e => setBody(e.target.value)} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-400">Visible to signed-in members. Leave out personal details.</span>
              <button disabled={busy || !body.trim()} className={action}>Post comment</button>
            </div>
          </form>
          {data.comments.map(comment => (
            <article key={comment.id} className="border-t border-slate-800 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <strong className="text-teal-300">{comment.mine ? 'You' : comment.reporter ? 'Reporter' : 'Resident'}</strong>
                {new Date(comment.created_at).toLocaleString()}
                {comment.canRemove && (
                  <button type="button" aria-label="Delete comment" disabled={busy}
                    className="ml-auto p-1 hover:text-rose-300"
                    onClick={() => send('/comments/' + comment.id, 'DELETE', undefined, () => {
                      if (data.comments.length === 1 && page > 1) setPage(page - 1);
                      setReload(n => n + 1);
                    })}><Trash2 className="size-4" /></button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-slate-200 [overflow-wrap:anywhere]">{comment.body}</p>
            </article>
          ))}
          {data.totalComments > 10 && <div className="flex justify-between text-xs text-teal-300">
            <button disabled={page === 1} type="button" onClick={() => setPage(page - 1)}>Newer comments</button>
            <button disabled={page * 10 >= data.totalComments} type="button" onClick={() => setPage(page + 1)}>Older comments</button>
          </div>}
        </>
      )}
    </section>
  );
}
