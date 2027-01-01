import { useState } from 'react';
import { Share2 } from 'lucide-react';

export default function ShareReport({ code }) {
  const [image, setImage] = useState('');
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const url = new URL('/track/' + encodeURIComponent(code), window.location.origin).href;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  async function generate(event) {
    if (!event.currentTarget.open || image) return;
    try {
      const { default: QRCode } = await import('qrcode');
      setImage(await QRCode.toDataURL(url, { width: 512, margin: 4, errorCorrectionLevel: 'M' }));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied');
    } catch {
      setNotice('Select the link above and copy it manually.');
    }
  }

  return <details className="mt-4 rounded-xl border border-slate-700 bg-navy-950 p-3 text-sm" onToggle={generate}>
    <summary className="cursor-pointer font-semibold text-teal-300">
      <Share2 className="mr-2 inline size-4" />Share report
    </summary>
    <p className="my-3 text-xs text-slate-300">Anyone with the link can see the public report, location, photos and status history.</p>
    {local && <p className="mb-3 text-xs text-amber-300">This address works only on this device. Use a deployed site to share across devices.</p>}
    <input className="w-full min-w-0 rounded-lg border border-slate-700 bg-navy-900 p-2"
      aria-label="Public report link" readOnly value={url} onFocus={e => e.target.select()} />
    <button type="button" className="my-3 rounded-lg bg-teal-400 px-3 py-2 font-semibold text-navy-950" onClick={copy}>Copy link</button>
    <span className="ml-2 text-xs" role="status">{notice}</span>
    {image && <div className="flex flex-wrap items-center gap-4">
      <img src={image} alt="Report QR code" width="160" height="160" />
      <a href={image} download={code + '.png'} className="text-teal-300 underline">Download QR code</a>
    </div>}
    {failed && <p role="alert">QR unavailable. Close and reopen this section to retry.</p>}
  </details>;
}
