import { useState } from 'react';
import { ImageOff } from 'lucide-react';

function Photo({ url, label }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="relative min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-navy-950">
      {failed ? (
        <div className="flex items-center justify-center gap-2 px-3 py-12 text-xs text-slate-400">
          <ImageOff className="size-4" /> Photo unavailable
        </div>
      ) : (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={label} onError={() => setFailed(true)} className="h-52 w-full object-contain" />
        </a>
      )}
      <figcaption className="pointer-events-none absolute top-2 left-2 rounded-md bg-navy-950/90 px-2 py-1 text-xs font-medium text-teal-200">
        {label}
      </figcaption>
    </figure>
  );
}

export default function ReportPhotos({ report }) {
  if (!report.imageUrl && !report.afterUrl) return null;
  return (
    <div className={`grid min-w-0 gap-2 ${report.afterUrl ? 'sm:grid-cols-2' : ''}`}>
      {report.imageUrl && <Photo key={report.imageUrl} url={report.imageUrl} label={report.afterUrl ? 'Before repair' : 'Reported issue'} />}
      {report.afterUrl && <Photo key={report.afterUrl} url={report.afterUrl} label="After repair" />}
    </div>
  );
}
