import { suggestedTeam } from '../../utils/department';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/authContextObject';

const languages = { English: 'en-IN', Hindi: 'hi-IN', Marathi: 'mr-IN', Bengali: 'bn-IN', Tamil: 'ta-IN', Telugu: 'te-IN' };
const button = 'rounded-lg border border-teal-500/40 px-3 py-2 text-xs font-semibold text-teal-300 disabled:opacity-50';

export function Department({ category }) {
  return <p className="text-xs text-slate-300">Suggested team · <strong className="text-teal-300">{suggestedTeam(category)}</strong></p>;
}

export function Dictation({ language, setLanguage, setDescription }) {
  const rec = useRef(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => () => {
    if (rec.current) {
      rec.current.onresult = null;
      rec.current.abort();
    }
  }, []);
  function dictate() {
    if (listening) return rec.current?.stop();
    const speech = new Recognition();
    rec.current = speech;
    speech.lang = languages[language];
    speech.onresult = e => setDescription(old => (old + ' ' + e.results[0][0].transcript).trim().slice(0, 2000));
    speech.onerror = () => setMessage('Could not transcribe. Check microphone access or type instead.');
    speech.onend = () => setListening(false);
    setMessage('');
    try { setListening(true); speech.start(); } catch { setListening(false); setMessage('Microphone unavailable.'); }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-3">
      <label className="text-xs text-slate-300">Voice and draft language
        <select disabled={listening} className="ml-2 rounded-lg bg-navy-950 p-2" value={language} onChange={e => setLanguage(e.target.value)}>
          {Object.keys(languages).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      {Recognition && <button type="button" className={button} onClick={dictate}>{listening ? 'Stop listening' : 'Dictate description'}</button>}
    </div>
    <p role="status" className="text-xs text-slate-400">{message || (Recognition ? 'Your browser may send audio to its speech service.' : 'Voice input unavailable in this browser.')} Fallback templates keep your original wording.</p>
  </div>;
}

export function VisionTool({ file, reportId, apply, busy, setBusy }) {
  const { accessToken } = useAuth();
  const [message, setMessage] = useState('');
  async function run() {
    setBusy(true);
    setMessage('');
    try {
      const body = new FormData();
      body.set('photo', file);
      const result = await apiRequest(reportId ? '/ai/repair/' + reportId : '/ai/redact', { method: 'POST', body, token: accessToken });
      if (reportId) setMessage(result.finding + ' · ' + result.evidence + ' Review manually before deciding.');
      else if (result.count) {
        const bytes = Uint8Array.from(atob(result.webp), ch => ch.charCodeAt(0));
        apply(new File([bytes], 'privacy-preview.webp', { type: 'image/webp' }));
        setMessage('Blurred faces: ' + result.faces + ' · Plates: ' + result.plates + '. Check the preview for missed details.');
      } else setMessage('No regions detected. Check for missed faces or plates before sharing.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2">
    <button className={button} type="button" disabled={busy} onClick={run}>
      {busy ? 'Checking photo…' : reportId ? 'Compare repair with AI' : 'Auto-blur faces and plates'}
    </button>
    {message && <p role="status" className="text-xs leading-5 text-slate-300">{message}</p>}
  </div>;
}

// Manual coverage remains available when a detector misses a small subject.
export function PrivacyPreview({ url, busy, setBusy, apply }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const start = useRef(null);
  function point(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]
      .map(n => Math.max(0, Math.min(n, 1)));
  }
  function mask(e) {
    if (!editing || busy || !start.current) return;
    const img = e.currentTarget;
    const [x, y] = start.current;
    const [x2, y2] = point(e);
    start.current = null;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    ctx.fillStyle = '#151d2d';
    const pad = Math.max(3, Math.max(w, h) * .015);
    ctx.fillRect(Math.min(x,x2)*w-pad, Math.min(y,y2)*h-pad,
      Math.abs(x2-x)*w+pad*2, Math.abs(y2-y)*h+pad*2);
    setBusy(true);
    canvas.toBlob(blob => {
      if (blob) apply(new File([blob], 'masked-photo.' + blob.type.split('/')[1], { type: blob.type }));
      else setError('Mask failed. Remove the photo or try again.');
      setBusy(false);
    }, 'image/webp', .92);
  }
  return <div className="space-y-2">
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-navy-950">
      <img src={url} alt="Uploaded civic issue preview" draggable={false}
        className={`mx-auto max-h-72 max-w-full ${editing ? 'touch-none cursor-crosshair' : ''}`}
        onPointerDown={e => {
          if (!editing || busy || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = point(e);
        }}
        onPointerCancel={() => { start.current = null; }} onPointerUp={mask} />
    </div>
    <button className={button} type="button" disabled={busy} aria-pressed={editing}
      onClick={() => setEditing(!editing)}>{editing ? 'Done masking' : 'Cover an area manually'}</button>
    {editing && <p className="text-xs text-slate-300">Drag across the photo to hide an area. Remove and reselect the original to start over.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
