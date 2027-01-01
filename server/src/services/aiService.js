import { hindiDraft } from './hindi.js';
import { env } from '../config/env.js';
import { aiAnalysisSchema } from '../validators/aiValidators.js';
import { REPORT_CATEGORIES, REPORT_SEVERITIES } from '../validators/reportValidators.js';

function normalizeEnumMatch(rawValue, allowedValues, fallback) {
  if (typeof rawValue !== 'string') return fallback;
  const cleaned = rawValue.trim().toLowerCase();
  const exact = allowedValues.find((v) => v.toLowerCase() === cleaned);
  if (exact) return exact;
  const partial = allowedValues.find(
    (v) => v.toLowerCase().includes(cleaned) || cleaned.includes(v.toLowerCase()),
  );
  return partial || fallback;
}

export function extractJsonFromModelText(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('Model returned non-text response.');
  }

  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('No JSON object found in model output.');
  }

  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export async function checkOllamaStatus({ fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(`${env.ollamaBaseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500),
    });

    if (!response.ok) {
      return {
        available: false,
        reachable: false,
        configuredModel: env.ollamaVisionModel,
        modelInstalled: false,
        installedModels: [],
        reason: `Ollama responded with HTTP ${response.status}.`,
      };
    }

    const data = await response.json();
    const installedModels = Array.isArray(data?.models)
      ? data.models.map((m) => m.name).filter(Boolean)
      : [];

    const model = env.ollamaVisionModel;
    const tag = model.split('/').pop().includes(':') ? model : `${model}:latest`;
    const modelInstalled = installedModels.some((name) => name === model || name === tag);

    return {
      available: modelInstalled,
      reachable: true,
      configuredModel: env.ollamaVisionModel,
      modelInstalled,
      installedModels,
      reason: modelInstalled
        ? 'Local Ollama vision model is ready.'
        : `Ollama is running, but "${env.ollamaVisionModel}" is not installed. Run: ollama pull ${env.ollamaVisionModel}`,
    };
  } catch {
    return {
      available: false,
      reachable: false,
      configuredModel: env.ollamaVisionModel,
      modelInstalled: false,
      installedModels: [],
      reason:
        'Local Ollama service is not running. Start it with "ollama serve" or continue with manual reporting.',
    };
  }
}

export async function analyzeIssueImage({ buffer, fetchImpl = fetch }) {
  const base64Image = buffer.toString('base64');

  const prompt = [
    'You are assisting a civic infrastructure reporting app (CivicLens).',
    'Inspect the uploaded street/infrastructure photo carefully.',
    'Return ONLY a valid JSON object with these exact keys:',
    `- "category": one of ${JSON.stringify(REPORT_CATEGORIES)}`,
    '- "suggested_title": concise 5-12 word issue summary',
    '- "brief_description": 1-2 factual sentences describing only what is visibly damaged or problematic in the photo',
    `- "severity": one of ${JSON.stringify(REPORT_SEVERITIES)}`,
    '- "confidence": number between 0.0 and 1.0 reflecting visual certainty',
    '- "recommended_action": one concise practical maintenance action',
    'Do not invent street names, ward numbers, or facts not visible in the image.',
  ].join('\n');

  try {
    const response = await fetchImpl(`${env.ollamaBaseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(env.ollamaTimeoutMs),
      body: JSON.stringify({
        model: env.ollamaVisionModel,
        stream: false,
        format: 'json',
        options: { temperature: 0.2 },
        messages: [
          {
            role: 'user',
            content: prompt,
            images: [base64Image],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        aiAvailable: false,
        fallbackToManual: true,
        model: env.ollamaVisionModel,
        suggestion: null,
        message:
          errorText.includes('not found') || response.status === 404
            ? `Model "${env.ollamaVisionModel}" is not pulled in Ollama yet. Run "ollama pull ${env.ollamaVisionModel}" or continue manually.`
            : `Local AI returned status ${response.status}. Continue with manual reporting.`,
      };
    }

    const data = await response.json();
    const rawContent = data?.message?.content || '';
    const parsedJson = extractJsonFromModelText(rawContent);

    const normalizedInput = {
      ...parsedJson,
      category: normalizeEnumMatch(parsedJson.category, REPORT_CATEGORIES, 'Other'),
      severity: normalizeEnumMatch(parsedJson.severity, REPORT_SEVERITIES, 'Medium'),
    };

    const validated = aiAnalysisSchema.parse(normalizedInput);

    return {
      aiAvailable: true,
      fallbackToManual: false,
      model: env.ollamaVisionModel,
      suggestion: validated,
      message:
        'AI suggestion generated. Please review and edit fields before submitting.',
    };
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return {
      aiAvailable: false,
      fallbackToManual: true,
      model: env.ollamaVisionModel,
      suggestion: null,
      message: isTimeout
        ? 'Local AI analysis timed out. You can complete the report manually.'
        : 'Local Ollama AI is unavailable right now. Continue with manual reporting.',
    };
  }
}

const locales = {
  Hindi: [/[ऀ-ॿ]/u, 'Devanagari', 'विषय', 'स्थान', 'कृपया इस समस्या की जाँच कर आवश्यक कार्रवाई करें।'],
  Marathi: [/[ऀ-ॿ]/u, 'Devanagari', 'विषय', 'ठिकाण', 'कृपया या समस्येची पाहणी करून आवश्यक कारवाई करावी.'],
  Bengali: [/[ঀ-৿]/u, 'Bengali', 'বিষয়', 'স্থান', 'অনুগ্রহ করে সমস্যাটি পরীক্ষা করে প্রয়োজনীয় ব্যবস্থা নিন।'],
  Tamil: [/[஀-௿]/u, 'Tamil', 'பொருள்', 'இடம்', 'தயவுசெய்து பிரச்சினையை ஆய்வு செய்து நடவடிக்கை எடுக்கவும்.'],
  Telugu: [/[ఀ-౿]/u, 'Telugu', 'విషయం', 'ప్రదేశం', 'దయచేసి సమస్యను పరిశీలించి తగిన చర్యలు తీసుకోండి.'],
};

export function buildTemplateComplaintDraft(input) {
  const locale = locales[input.language];
  if (locale) {
    const [, , subject, place, request] = locale;
    return [subject + ' — ' + input.title, input.location_label && place + ' — ' + input.location_label,
      [input.latitude, input.longitude].every(Number.isFinite) && [input.latitude, input.longitude].join(', '),
      input.description, request].filter(Boolean).join('\n\n');
  }
  const locationLine = input.location_label
    ? `${input.location_label}`
    : 'Location label not yet provided';
  const coordLine =
    typeof input.latitude === 'number' && typeof input.longitude === 'number'
      ? `${input.latitude.toFixed(6)}, ${input.longitude.toFixed(6)}`
      : 'Coordinates pending map pin';

  const lines = [
    `Subject: Civic Infrastructure Issue Report — ${input.category} (${input.severity} Priority)`,
    '',
    `Summary: ${input.title}`,
    `Category: ${input.category}`,
    `Estimated Severity: ${input.severity}`,
    `Location: ${locationLine}`,
    `Map Coordinates: ${coordLine}`,
    '',
    'Observed Condition:',
    input.description,
  ];

  if (input.recommended_action) {
    lines.push('', `Suggested Next Action: ${input.recommended_action}`);
  }

  lines.push(
    '',
    'Citizen Review Note: Drafted in CivicLens for citizen verification and tracking. Not automatically transmitted to any external authority.',
  );

  return lines.join('\n');
}

export async function generateComplaintDraft(input, { fetchImpl = fetch } = {}) {
  if (input.language === 'Hindi' && input.category) return hindiDraft(input);
  const templateFallback = buildTemplateComplaintDraft(input);

  const prompt = [
    'You are formatting a concise, formal civic maintenance complaint draft for CivicLens.',
    'Use ONLY the exact facts provided below. Do NOT invent addresses, dates, phone numbers, or government department names.',
    'Keep it clear, polite, structured, and under 180 words.',
    'Write the entire complaint in ' + (input.language || 'English') + ' using only ' + (locales[input.language]?.[1] || 'Latin') + ' script.',
    '',
    `Title: ${input.title}`,
    `Category: ${input.category}`,
    `Severity: ${input.severity}`,
    `Location Label: ${input.location_label || 'Not specified'}`,
    `Coordinates: ${
      typeof input.latitude === 'number' && typeof input.longitude === 'number'
        ? `${input.latitude.toFixed(6)}, ${input.longitude.toFixed(6)}`
        : 'Not pinned yet'
    }`,
    `Observed Description: ${input.description}`,
    input.recommended_action ? `Suggested Action: ${input.recommended_action}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await fetchImpl(`${env.ollamaBaseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(Math.min(env.ollamaTimeoutMs, 25000)),
      body: JSON.stringify({
        model: env.ollamaVisionModel,
        stream: false,
        options: { temperature: 0.2 },
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      return {
        complaintText: templateFallback,
        source: 'template_fallback',
        model: null,
        message: 'Generated structured complaint template (local AI unavailable).',
      };
    }

    const data = await response.json();
    const text = data?.message?.content?.trim();
    const locale = locales[input.language];
    if (locale && (!text || [...text].filter(c => locale[0].test(c)).length < 15)) {
      return { complaintText: templateFallback, source: 'template_fallback', model: null,
        message: 'Language check failed. The template preserves your original wording.' };
    }
    if (!text || text.length < 30) {
      return {
        complaintText: templateFallback,
        source: 'template_fallback',
        model: null,
        message: 'Generated structured complaint template (AI response was empty).',
      };
    }

    return {
      complaintText: text,
      source: 'ollama',
      model: env.ollamaVisionModel,
      message: 'Structured complaint draft generated by local AI. Review and edit freely before submitting.',
    };
  } catch {
    return {
      complaintText: templateFallback,
      source: 'template_fallback',
      model: null,
      message: 'Generated structured complaint template (local AI offline).',
    };
  }
}
