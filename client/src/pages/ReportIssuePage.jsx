import ShareReport from '../components/report/ShareReport';
import { reportDraft } from '../services/reportDraft';
import { Department, Dictation, PrivacyPreview, VisionTool } from '../components/report/AssistantTools';
import NearbyReports from '../components/community/NearbyReports';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import LocationPickerMap from '../components/report/LocationPickerMap';
import { SeverityBadge, StatusBadge } from '../components/common/StatusBadge';
import { useAuth } from '../context/authContextObject';
import { ISSUE_CATEGORIES } from '../data/demoReports';
import { apiRequest } from '../services/apiClient';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SEVERITY_OPTIONS = ['Low', 'Medium', 'High', 'Critical'];

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ReportIssuePage() {
  const { user } = useAuth();
  return user ? <ReportForm key={user.id} account={user.id} /> : null;
}

function ReportForm({ account }) {
  const { accessToken, isSupabaseConfigured } = useAuth();

  const [language, setLanguage] = useState('English');
  const [scanning, setScanning] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [photoError, setPhotoError] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(ISSUE_CATEGORIES[0].label);
  const [severity, setSeverity] = useState('Medium');
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState({ latitude: null, longitude: null });

  // Phase 4: AI Analysis & Structured Complaint State
  const [aiStatus, setAiStatus] = useState(null);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiNotice, setAiNotice] = useState('');

  const [complaintText, setComplaintText] = useState('');
  const [complaintSource, setComplaintSource] = useState('');
  const [generatingComplaint, setGeneratingComplaint] = useState(false);
  const [complaintError, setComplaintError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedReport, setSubmittedReport] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  const [online, setOnline] = useState(navigator.onLine);
  const [draft, setDraft] = useState(undefined);
  const [editingDraft, setEditingDraft] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState('');
  const busy = draftBusy || submitting || analyzingPhoto || scanning || generatingComplaint;

  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    reportDraft(account).then(setDraft).catch(() => setDraftError('Browser storage unavailable. You can still submit online.'));
    return () => {
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, [account]);

  async function changeDraft(remove) {
    if (remove && !window.confirm('Delete the saved copy from this browser? Your current form will stay open.')) return;
    setDraftBusy(true);
    setDraftError('');
    try {
      const fields = { title, category, severity, description, locationLabel, coords,
        photoFile, language, complaintText, complaintSource, aiSuggestion };
      setDraft(await reportDraft(account, draft?.revision ?? null, remove ? null : fields));
      setEditingDraft(!remove);
    } catch {
      setDraftError('Draft unchanged. Check browser storage and whether another tab changed this draft.');
    } finally {
      setDraftBusy(false);
    }
  }

  function restoreDraft() {
    if ((title || description || photoFile || locationLabel || complaintText || coords.latitude !== null)
      && !window.confirm('Replace the current form with your saved draft?')) return;
    const f = draft.fields;
    clearPhoto();
    if (f.photoFile) applyPrivatePhoto(f.photoFile);
    setTitle(f.title);
    setCategory(f.category);
    setSeverity(f.severity);
    setDescription(f.description);
    setLocationLabel(f.locationLabel);
    setCoords(f.coords);
    setLanguage(f.language);
    setComplaintText(f.complaintText);
    setComplaintSource(f.complaintSource);
    setAiSuggestion(f.aiSuggestion);
    setEditingDraft(true);
    setSubmitError('');
    setComplaintError('');
    setDraftError('');
  }

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  useEffect(() => {
    if (!accessToken) return undefined;
    let cancelled = false;

    apiRequest('/ai/status', { token: accessToken })
      .then((status) => {
        if (!cancelled) {
          setAiStatus(status);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAiStatus({
            available: false,
            reason: 'Backend AI status check unavailable. Manual reporting remains active.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    setPhotoError('');
    setSubmitError('');
    setAiSuggestion(null);
    setAiNotice('');

    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setPhotoFile(null);
      setPhotoPreviewUrl('');
      setPhotoError('Unsupported file format. Please choose a JPEG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setPhotoFile(null);
      setPhotoPreviewUrl('');
      setPhotoError(`Image is ${formatFileSize(file.size)}, which exceeds the 5 MB limit.`);
      event.target.value = '';
      return;
    }

    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  }

  function applyPrivatePhoto(file) {
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  }

  function clearPhoto() {
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    setPhotoError('');
    setAiSuggestion(null);
    setAiNotice('');
  }

  function applySuggestionToForm(suggestion, { overwrite = false } = {}) {
    if (!suggestion) return;
    setCategory(suggestion.category);
    setSeverity(suggestion.severity);
    if (overwrite || !title.trim()) {
      setTitle(suggestion.suggested_title);
    }
    if (overwrite || !description.trim()) {
      setDescription(suggestion.brief_description);
    }
  }

  async function handleAnalyzePhoto() {
    if (!photoFile) return;
    setAnalyzingPhoto(true);
    setAiNotice('');
    setAiSuggestion(null);

    const formData = new FormData();
    formData.append('photo', photoFile);

    try {
      const result = await apiRequest('/ai/analyze', {
        method: 'POST',
        body: formData,
        token: accessToken,
      });

      if (result.aiAvailable && result.suggestion) {
        setAiSuggestion(result.suggestion);
        applySuggestionToForm(result.suggestion, { overwrite: false });
        setAiNotice(result.message);
      } else {
        setAiNotice(
          result.message ||
            'Local AI is unavailable right now. Please select category and enter details manually.',
        );
      }
    } catch (error) {
      setAiNotice(
        `${error.message} You can continue filling out the report manually below.`,
      );
    } finally {
      setAnalyzingPhoto(false);
    }
  }

  async function handleGenerateComplaint() {
    setComplaintError('');

    if (title.trim().length < 3 || description.trim().length < 10) {
      setComplaintError(
        'Enter at least a short title (3+ chars) and description (10+ chars) before generating a complaint draft.',
      );
      return;
    }

    setGeneratingComplaint(true);
    try {
      const result = await apiRequest('/ai/complaint', {
        method: 'POST',
        token: accessToken,
        body: {
          language,
          title: title.trim(),
          category,
          severity,
          description: description.trim(),
          location_label: locationLabel.trim(),
          latitude: coords.latitude,
          longitude: coords.longitude,
          recommended_action: aiSuggestion?.recommended_action || '',
        },
      });
      setComplaintText(result.complaintText || '');
      setComplaintSource(result.source || 'template_fallback');
    } catch (error) {
      setComplaintError(error.message || 'Unable to generate complaint draft right now.');
    } finally {
      setGeneratingComplaint(false);
    }
  }

  function validateForm() {
    if (scanning) return 'Wait for the privacy preview before submitting.';
    if (!photoFile) {
      return 'Please upload a photo of the civic issue (JPEG, PNG, or WebP, max 5 MB).';
    }
    if (title.trim().length < 5) {
      return 'Please enter a concise issue title (at least 5 characters).';
    }
    if (description.trim().length < 15) {
      return 'Please describe the issue in at least 15 characters.';
    }
    if (locationLabel.trim().length < 3) {
      return 'Please provide a street, landmark, or area label (at least 3 characters).';
    }
    if (typeof coords.latitude !== 'number' || typeof coords.longitude !== 'number') {
      return 'Please select the issue location on the map (or click "Use My Current Location").';
    }
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    if (!navigator.onLine || draftBusy) return;
    const validationError = validateForm();
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    const formData = new FormData();
    formData.append('photo', photoFile);
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('severity', severity);
    formData.append('description', description.trim());
    formData.append('location_label', locationLabel.trim());
    formData.append('latitude', String(coords.latitude));
    formData.append('longitude', String(coords.longitude));
    formData.append('ai_assisted', String(Boolean(aiSuggestion)));

    if (aiSuggestion) {
      formData.append('ai_confidence', String(aiSuggestion.confidence));
      formData.append('ai_suggested_category', aiSuggestion.category);
      formData.append('ai_recommended_action', aiSuggestion.recommended_action);
    }
    if (complaintText.trim()) {
      formData.append('complaint_text', complaintText.trim());
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/reports', {
        method: 'POST',
        body: formData,
        token: accessToken,
      });
      if (editingDraft && draft) {
        try {
          await reportDraft(account, draft.revision, null);
          setDraft(null);
          setEditingDraft(false);
          setDraftError('');
        } catch {
          setDraftError('Your report was submitted. The saved copy may still exist on this device. Review it before submitting again.');
        }
      }
      setSubmittedReport(data.report);
    } catch (error) {
      const detailMsg =
        Array.isArray(error.details) && error.details.length > 0
          ? ` (${error.details.map((d) => d.message).join(' ')})`
          : '';
      setSubmitError(`${error.message}${detailMsg}`);
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForAnother() {
    setSubmittedReport(null);
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    setTitle('');
    setCategory(ISSUE_CATEGORIES[0].label);
    setSeverity('Medium');
    setDescription('');
    setLocationLabel('');
    setCoords({ latitude: null, longitude: null });
    setAiSuggestion(null);
    setAiNotice('');
    setComplaintText('');
    setComplaintSource('');
    setComplaintError('');
    setSubmitError('');
    setCopiedId(false);
  }

  async function handleCopyReference() {
    if (!submittedReport?.reference_code) return;
    try {
      await navigator.clipboard.writeText(submittedReport.reference_code);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts; ignore silently.
    }
  }

  if (submittedReport) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-emerald-500/30 bg-navy-900/90 p-6 shadow-2xl sm:p-8">
          {draftError && <p role="alert">{draftError}</p>}
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-300 uppercase">
                Report Saved
              </p>
              <h1 className="mt-1 text-2xl font-bold text-white">
                Your civic issue has been submitted
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Save your reference ID below to track status updates in your Citizen Dashboard.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-navy-950 p-4">
            <div>
              <p className="text-xs text-slate-400">Report Reference ID</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-teal-300">
                {submittedReport.reference_code}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyReference}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-navy-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {copiedId ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy ID
                </>
              )}
            </button>
          </div>

          <ShareReport code={submittedReport.reference_code} />
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            {submittedReport.image_url && (
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-navy-950">
                <img
                  src={submittedReport.image_url}
                  alt={submittedReport.title}
                  className="h-52 w-full object-cover"
                />
              </div>
            )}
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={submittedReport.status} />
                <SeverityBadge severity={submittedReport.severity} />
                {submittedReport.ai_assisted && (
                  <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-300">
                    AI Assisted
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold text-white">{submittedReport.title}</h2>
              <p className="text-xs text-slate-400">Category: {submittedReport.category}</p>
              <p className="text-xs text-slate-400">
                Location: {submittedReport.location_label} (
                <span className="font-mono text-slate-300">
                  {Number(submittedReport.latitude).toFixed(5)},{' '}
                  {Number(submittedReport.longitude).toFixed(5)}
                </span>
                )
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {submittedReport.description}
              </p>
            </div>
          </div>

          {submittedReport.complaint_text && (
            <div className="mt-6 rounded-xl border border-slate-800 bg-navy-950/70 p-4">
              <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Saved Structured Complaint
              </p>
              <pre className="mt-2 font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-300">
                {submittedReport.complaint_text}
              </pre>
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-800 pt-6">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400"
            >
              View in Dashboard
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handleResetForAnother}
              className="rounded-xl border border-slate-700 bg-navy-950 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Submit Another Issue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
            New Civic Report
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Report an Infrastructure Issue
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Upload a photo, run optional local AI analysis, confirm the map pin, and generate an
            editable complaint draft.
          </p>
        </div>

        {aiStatus && (
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              aiStatus.available
                ? 'border-teal-500/30 bg-teal-500/10 text-teal-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus.available ? 'bg-teal-400' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            {aiStatus.available
              ? `Local AI Ready (${aiStatus.configuredModel})`
              : 'Local AI Offline — Manual Mode Active'}
          </div>
        )}
      </div>

      {!isSupabaseConfigured && (
        <div
          role="status"
          className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200"
        >
          Supabase credentials are not configured yet. Configure <code>client/.env.local</code> and{' '}
          <code>server/.env</code> before submitting reports.
        </div>
      )}

      <section aria-label="Local draft" className="mt-6 space-y-3 rounded-2xl border border-slate-800 bg-navy-900 p-4 text-sm">
        {!online && <p role="status" className="text-amber-300">Offline. Save your draft here and reconnect to submit.</p>}
        <p className="text-xs leading-5 text-slate-400">One draft per account in this browser. Photos and locations stay on this device after sign-out. Avoid shared devices. Save again after editing.</p>
        {draft && <p role="status" className="break-words text-teal-200">
          Draft saved locally · {new Date(draft.saved).toLocaleString()} · {draft.fields.title || 'Untitled'}
        </p>}
        <div className="flex flex-wrap gap-3">
          {draft && !editingDraft
            ? <button disabled={busy} className="rounded-lg bg-teal-400 px-3 py-2 font-semibold text-navy-950" onClick={restoreDraft}>Restore draft</button>
            : <button disabled={busy || draft === undefined} className="rounded-lg border border-teal-500/50 px-3 py-2 text-teal-300 disabled:opacity-50" onClick={() => changeDraft(false)}>{editingDraft ? 'Update draft' : 'Save draft'}</button>}
          {draft && <button disabled={busy} className="text-rose-300" onClick={() => changeDraft(true)}>Delete draft</button>}
        </div>
        {draftError && <p role="alert" className="text-rose-300">{draftError}</p>}
      </section>

      <form onSubmit={handleSubmit} noValidate className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Photo + AI + Details + Complaint */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Photo Upload & AI Analysis */}
          <section className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">1. Issue Photo &amp; AI Assist</h2>
              <span className="text-xs text-slate-400">JPEG, PNG, or WebP • Max 5 MB</span>
            </div>

            {!photoPreviewUrl ? (
              <label
                htmlFor="issue-photo-input"
                className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-navy-950/60 px-6 py-10 text-center transition-colors hover:border-teal-400/60 hover:bg-navy-950"
              >
                <ImagePlus className="h-9 w-9 text-teal-300" aria-hidden="true" />
                <span className="mt-3 text-sm font-semibold text-white">
                  Click to choose an issue photo
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Clear daylight framing helps both AI analysis and human reviewers.
                </span>
                <input
                  id="issue-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="mt-4 space-y-3">
                <PrivacyPreview url={photoPreviewUrl} busy={scanning || analyzingPhoto || submitting}
                  setBusy={setScanning} apply={applyPrivatePhoto} />
                <VisionTool file={photoFile} busy={scanning || analyzingPhoto || submitting}
                  setBusy={setScanning} apply={applyPrivatePhoto} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span>
                    <strong className="text-white">{photoFile.name}</strong> (
                    {formatFileSize(photoFile.size)})
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAnalyzePhoto}
                      disabled={analyzingPhoto || scanning}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50"
                    >
                      {analyzingPhoto ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Analyzing Photo...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          Analyze Photo with AI
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={scanning} onClick={clearPhoto}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 font-medium text-rose-200 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            {photoError && (
              <p
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                {photoError}
              </p>
            )}

            {aiNotice && (
              <div
                role="status"
                className={`mt-4 rounded-xl border p-3 text-xs leading-relaxed ${
                  aiSuggestion
                    ? 'border-teal-500/30 bg-teal-500/10 text-teal-100'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-100'
                }`}
              >
                {aiNotice}
              </div>
            )}

            {aiSuggestion && (
              <div className="mt-4 space-y-3 rounded-xl border border-teal-500/30 bg-navy-950/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    AI Suggestion (Editable — Verify Before Submitting)
                  </span>
                  <span className="font-mono text-xs text-sky-300">
                    Confidence: {Math.round(aiSuggestion.confidence * 100)}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md border border-slate-700 bg-navy-900 px-2.5 py-1 text-slate-200">
                    Category: <strong>{aiSuggestion.category}</strong>
                  </span>
                  <SeverityBadge severity={aiSuggestion.severity} />
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  {aiSuggestion.brief_description}
                </p>
                <p className="text-xs text-slate-400">
                  <strong className="text-slate-200">Recommended Next Action:</strong>{' '}
                  {aiSuggestion.recommended_action}
                </p>

                <button
                  type="button"
                  onClick={() => applySuggestionToForm(aiSuggestion, { overwrite: true })}
                  className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/20"
                >
                  Apply AI Text to Title &amp; Description
                </button>
              </div>
            )}
          </section>

          {/* 2. Details */}
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-5 sm:p-6">
            <h2 className="text-base font-semibold text-white">2. Issue Details (Editable)</h2>

            <div>
              <label htmlFor="report-title" className="block text-xs font-medium text-slate-300">
                Issue Title
              </label>
              <input
                id="report-title"
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Deep pothole at Oakwood bus bay entrance"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="report-category"
                  className="block text-xs font-medium text-slate-300"
                >
                  Category
                </label>
                <select
                  id="report-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-teal-400 focus:outline-none"
                >
                  {ISSUE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.label}>
                      {cat.label}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-severity"
                  className="block text-xs font-medium text-slate-300"
                >
                  Estimated Severity
                </label>
                <select
                  id="report-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-teal-400 focus:outline-none"
                >
                  {SEVERITY_OPTIONS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="report-description"
                  className="block text-xs font-medium text-slate-300"
                >
                  Description
                </label>
                <span className="font-mono text-[11px] text-slate-500">
                  {description.trim().length} / 2000
                </span>
              </div>
              <textarea
                id="report-description"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the hazard, approximate size/impact, and nearby landmarks..."
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>
            <Dictation language={language} setLanguage={setLanguage} setDescription={setDescription} />
            <Department category={category} />
          </section>

          {/* 3. Structured Complaint Draft */}
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <FileText className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  3. Structured Complaint Draft
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Optional formal summary saved with your report. Never auto-submitted externally.
                </p>
              </div>

              <button
                type="button"
                onClick={handleGenerateComplaint}
                disabled={generatingComplaint}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
              >
                {generatingComplaint ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Drafting...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Generate Draft
                  </>
                )}
              </button>
            </div>

            {complaintError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {complaintError}
              </p>
            )}

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="report-complaint-draft"
                  className="block text-xs font-medium text-slate-300"
                >
                  Editable Complaint Text
                </label>
                {complaintSource && (
                  <span className="font-mono text-[11px] text-slate-400">
                    {complaintSource === 'hindi' ? 'Hindi draft · Review before submitting'
                      : complaintSource === 'hindi_original' ? 'Hindi draft · Some details kept in original language'
                      : complaintSource === 'ollama'
                      ? 'Drafted by Ollama AI'
                      : 'Structured Template Fallback'}
                  </span>
                )}
              </div>
              <textarea
                id="report-complaint-draft"
                rows={6}
                maxLength={4000}
                value={complaintText}
                onChange={(e) => setComplaintText(e.target.value)}
                placeholder='Click "Generate Draft" after filling out details & location, or write your own formal complaint text here...'
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>
          </section>
        </div>

        {/* Right Column: Map Location + Submit */}
        <div className="space-y-6 lg:col-span-5">
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-5 sm:p-6">
            <div>
              <h2 className="text-base font-semibold text-white">4. Location</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Coordinates are only captured if you click the location button or pin on the map.
              </p>
            </div>

            <LocationPickerMap
              latitude={coords.latitude}
              longitude={coords.longitude}
              onChange={setCoords}
            />

            <div>
              <label
                htmlFor="report-location-label"
                className="block text-xs font-medium text-slate-300"
              >
                Street / Landmark Label
              </label>
              <input
                id="report-location-label"
                type="text"
                maxLength={180}
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g., Ward 4 — Opposite Central Library Gate"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>
          </section>

          {Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude) && (
            <NearbyReports key={`${coords.latitude}/${coords.longitude}/${category}`} {...coords} category={category} />
          )}
          <p className="text-xs leading-5 text-slate-400">
            Your photo, description and map pin will be public. Avoid personal details, faces and license plates.
          </p>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !online}
            className="w-full rounded-xl bg-teal-500 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/15 transition-colors hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Uploading Photo & Saving Report...' : 'Submit Civic Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
