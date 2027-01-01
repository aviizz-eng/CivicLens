import { Link } from 'react-router-dom';
import { Camera, ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-navy-950">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-teal-400/30 bg-teal-500/10 text-teal-300">
                <Camera className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display text-base font-bold text-white">CivicLens</span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              An open-source civic infrastructure reporting and tracking platform built to help
              citizens document local issues clearly and track resolution transparently.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-navy-900 px-3 py-1.5 text-xs text-slate-300">
              <ShieldCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
              <span>Report updates for residents and neighbors</span>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Platform
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              <li>
                <Link to="/dashboard" className="transition-colors hover:text-teal-300">
                  Citizen Dashboard
                </Link>
              </li>
              <li>
                <Link to="/report" className="transition-colors hover:text-teal-300">
                  Report an Issue
                </Link>
              </li>
              <li>
                <Link to="/transparency" className="transition-colors hover:text-teal-300">
                  Public transparency
                </Link>
              </li>
              <li>
                <Link to="/map" className="transition-colors hover:text-teal-300">
                  Interactive Map
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition-colors hover:text-teal-300">
                  Account &amp; Auth
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Transparency
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              <li>AI outputs are editable suggestions</li>
              <li>Manual reporting always available</li>
              <li>Location captured only with consent</li>
              <li>No auto-submission to external portals</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>CivicLens — Open-source student full-stack AI civic-tech project.</p>
          <p>Built with React, Tailwind CSS, Express, Supabase, Leaflet &amp; Ollama.</p>
        </div>
      </div>
    </footer>
  );
}
