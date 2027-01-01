import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardList,
  Construction,
  Droplets,
  FileText,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import { ISSUE_CATEGORIES } from '../data/demoReports';

const CATEGORY_ICONS = {
  pothole: Construction,
  garbage: Trash2,
  'road-damage': Construction,
  drainage: Waves,
  streetlight: Lightbulb,
  'water-leak': Droplets,
};

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Photograph & Locate',
    description:
      'Upload a photo of the problem and drop a pin on the OpenStreetMap view. Coordinates are only captured with your explicit permission.',
    icon: Camera,
  },
  {
    step: '02',
    title: 'Review AI-Assisted Draft',
    description:
      'Our backend AI suggests a category, severity estimate, and structured complaint text. Edit any field freely—or skip AI and report manually.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Follow the repair',
    description:
      'Get status updates in your inbox, compare repair photos and rate the work when your issue is resolved.',
    icon: ClipboardList,
  },
];

const PLATFORM_PILLARS = [
  {
    title: 'Review your draft',
    description:
      'AI-generated descriptions and severity scores are presented as editable drafts. Citizens stay in control before anything is saved.',
    icon: FileText,
  },
  {
    title: 'Privacy & Role-Based Security',
    description:
      'Built on Supabase Auth and PostgreSQL Row Level Security so citizens own their reports and admin actions are verified server-side.',
    icon: ShieldCheck,
  },
  {
    title: 'Accurate Map Grounding',
    description:
      'Every pin on the interactive Leaflet map corresponds to a real submitted report coordinate—never synthetic or guessed locations.',
    icon: MapPin,
  },
];

export default function LandingPage() {
  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-[radial-gradient(ellipse_at_top,rgba(20,184,166,0.16),transparent_65%)]"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-500/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-teal-300">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400" aria-hidden="true" />
              Open Civic Infrastructure Platform
            </div>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
              Report local civic issues with clarity, AI assistance, and transparent tracking.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              CivicLens turns street-level photos into clear, structured civic reports. Get
              editable AI category and complaint suggestions—or file manually anytime—and track
              status updates from submission to resolution.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/report"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-500 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/15 transition-all hover:bg-teal-400"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-navy-900 px-6 py-3.5 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-navy-800"
              >
                Open Dashboard
              </Link>
            </div>

            <p className="mt-5 text-xs text-slate-400">
              Zero-cost open stack: React, Express, Supabase, Leaflet + OpenStreetMap &amp; local
              Ollama vision AI.
            </p>
          </div>

          {/* Honest Sample Workflow Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5 shadow-2xl shadow-black/40 sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-teal-300 uppercase">
                    Workflow Preview
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    Example Citizen Submission
                  </p>
                </div>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                  Sample Preview
                </span>
              </div>

              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>AI Suggestion (Editable)</span>
                    <span className="font-mono text-sky-300">Confidence: 91%</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-xs font-semibold text-teal-300">
                      Category: Pothole
                    </span>
                    <span className="rounded-md border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 text-xs font-semibold text-orange-300">
                      Severity: High
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-300">
                    “Deep asphalt cavity near transit bay entrance collecting rainwater. Recommend
                    temporary barrier cones and cold-mix patching.”
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    Status Lifecycle
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      { label: '1. Submitted', active: true },
                      { label: '2. Under Review', active: true },
                      { label: '3. In Progress', active: true },
                      { label: '4. Resolved', active: false },
                    ].map((stage) => (
                      <div
                        key={stage.label}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                          stage.active
                            ? 'border-teal-500/30 bg-teal-500/10 text-teal-200'
                            : 'border-slate-800 bg-navy-950/50 text-slate-500'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{stage.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
            How CivicLens Works
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            From street photo to tracked resolution in three clear steps
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            Designed to reduce friction for citizens while preserving accuracy and human oversight.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.step}
                className="rounded-2xl border border-slate-800 bg-navy-900/70 p-6 transition-colors hover:border-slate-700"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-teal-400/25 bg-teal-500/10 text-teal-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Supported Issue Categories */}
      <section className="border-y border-slate-800/80 bg-navy-900/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-sky-400 uppercase">
                Supported Issue Categories
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Focused on everyday public infrastructure
              </h2>
            </div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-300 hover:text-teal-200"
            >
              View sample category breakdown
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ISSUE_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id] || Construction;
              return (
                <div
                  key={cat.id}
                  className="rounded-2xl border border-slate-800 bg-navy-950/70 p-5 transition-colors hover:border-slate-700"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold text-white">{cat.label}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-400">{cat.summary}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits & Engineering Safeguards */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-3">
          {PLATFORM_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl border border-slate-800 bg-navy-900/60 p-6"
              >
                <Icon className="h-6 w-6 text-teal-300" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-semibold text-white">{pillar.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{pillar.description}</p>
              </div>
            );
          })}
        </div>

        {/* Community participation */}
        <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-800 bg-gradient-to-r from-navy-900 via-navy-900 to-navy-850 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
              Community map
            </span>
            <h3 className="mt-3 text-xl font-bold text-white">
              Has a neighbor already reported it?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Check nearby issues before submitting. Sign in to add an observation or upvote a report
              and get notified when its status changes.{' '}
              <Link className="text-teal-300 underline" to="/transparency">See citywide progress</Link>
            </p>
          </div>
          <Link
            to="/map"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400"
          >
            Explore the map
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
