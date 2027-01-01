import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../src/config/env.js';
import {
  analyzeIssueImage,
  buildTemplateComplaintDraft,
  checkOllamaStatus,
  extractJsonFromModelText,
  generateComplaintDraft,
} from '../src/services/aiService.js';
import { createReportSchema } from '../src/validators/reportValidators.js';

test('extractJsonFromModelText parses fenced and raw JSON objects', () => {
  const fenced = '```json\n{"category":"Pothole","severity":"High"}\n```';
  assert.deepEqual(extractJsonFromModelText(fenced), {
    category: 'Pothole',
    severity: 'High',
  });

  const noisy = 'Here is the analysis:\n{"category":"Water Leakage","confidence":0.87}\nDone.';
  assert.deepEqual(extractJsonFromModelText(noisy), {
    category: 'Water Leakage',
    confidence: 0.87,
  });
});

test('checkOllamaStatus detects installed model vs unreachable service', async () => {
  const ready = await checkOllamaStatus({
    fetchImpl: async () => ({
      ok: true,
      async json() {
        return { models: [{ name: env.ollamaVisionModel }] };
      },
    }),
  });
  assert.equal(ready.available, true);
  assert.equal(ready.reachable, true);
  assert.equal(ready.modelInstalled, true);

  const wrongTag = await checkOllamaStatus({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ models: [{ name: env.ollamaVisionModel.split(':')[0] + ':other-test-tag' }] }),
    }),
  });
  assert.equal(wrongTag.available, false);
  assert.equal(wrongTag.reachable, true);

  const offline = await checkOllamaStatus({
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(offline.available, false);
  assert.equal(offline.reachable, false);
});

test('analyzeIssueImage normalizes Ollama JSON suggestions and falls back gracefully on failure', async () => {
  const buffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

  const success = await analyzeIssueImage({
    buffer,
    fetchImpl: async () => ({
      ok: true,
      async json() {
        return {
          message: {
            content: JSON.stringify({
              category: 'pothole',
              suggested_title: 'Deep road pothole near curb',
              brief_description: 'Deep asphalt cavity filled with standing rainwater near the lane edge.',
              severity: 'high',
              confidence: 0.92,
              recommended_action: 'Place warning cones and patch the asphalt cavity.',
            }),
          },
        };
      },
    }),
  });

  assert.equal(success.aiAvailable, true);
  assert.equal(success.fallbackToManual, false);
  assert.equal(success.suggestion.category, 'Pothole');
  assert.equal(success.suggestion.severity, 'High');
  assert.equal(success.suggestion.confidence, 0.92);

  const fallback = await analyzeIssueImage({
    buffer,
    fetchImpl: async () => {
      throw new Error('connect ECONNREFUSED');
    },
  });

  assert.equal(fallback.aiAvailable, false);
  assert.equal(fallback.fallbackToManual, true);
  assert.equal(fallback.suggestion, null);
});

test('generateComplaintDraft uses template fallback honestly when Ollama is offline', async () => {
  const input = {
    title: 'Broken streetlight pole #14',
    category: 'Broken Streetlight',
    severity: 'Medium',
    description: 'Streetlight has been unlit for three nights along the park walkway.',
    location_label: 'Ward 7 — Cedar Park',
    latitude: 12.9716,
    longitude: 77.5946,
    recommended_action: 'Inspect feeder circuit and replace LED driver.',
  };

  const fallbackResult = await generateComplaintDraft(input, {
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });

  assert.equal(fallbackResult.source, 'template_fallback');
  assert.match(fallbackResult.complaintText, /Broken streetlight pole #14/);
  assert.match(fallbackResult.complaintText, /12\.971600, 77\.594600/);
  assert.match(fallbackResult.complaintText, /Not automatically transmitted/);

  const template = buildTemplateComplaintDraft(input);
  assert.equal(fallbackResult.complaintText, template);
});

test('createReportSchema coerces multipart ai_assisted and ai_confidence fields', () => {
  const parsed = createReportSchema.parse({
    title: 'Blocked storm drain at corner',
    category: 'Overflowing Drain',
    severity: 'Critical',
    description: 'Catch basin overflowing across pedestrian path after heavy rain.',
    location_label: 'Ward 2 — Market Lane',
    latitude: '12.97',
    longitude: '77.59',
    ai_assisted: 'true',
    ai_confidence: '0.89',
    ai_suggested_category: 'Overflowing Drain',
    ai_recommended_action: 'Clear grate and vacuum silt.',
    complaint_text: 'Subject: Civic Infrastructure Issue Report',
  });

  assert.equal(parsed.ai_assisted, true);
  assert.equal(parsed.ai_confidence, 0.89);
  assert.equal(parsed.complaint_text, 'Subject: Civic Infrastructure Issue Report');
});
