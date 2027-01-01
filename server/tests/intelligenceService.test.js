import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  computeDHashFromPixels,
  computeDHashSimilarity,
  computeImageDHash,
} from '../src/services/imageSimilarityService.js';
import {
  computeNeighborhoodAnalytics,
  computePriorityScore,
  computeResolutionAnalytics,
  detectRepeatedHotspots,
  detectSmartDuplicates,
} from '../src/services/intelligenceService.js';

test('computeDHashFromPixels and computeDHashSimilarity compare gradients accurately', () => {
  const row = [100, 90, 80, 70, 60, 50, 40, 30, 20];
  const descendingPixels = Buffer.from(Array.from({ length: 8 }, () => row).flat());
  const hashA = computeDHashFromPixels(descendingPixels);
  assert.equal(hashA, 'ffffffffffffffff');

  const ascendingRow = [10, 20, 30, 40, 50, 60, 70, 80, 90];
  const ascendingPixels = Buffer.from(Array.from({ length: 8 }, () => ascendingRow).flat());
  const hashB = computeDHashFromPixels(ascendingPixels);
  assert.equal(hashB, '0000000000000000');

  assert.equal(computeDHashSimilarity(hashA, hashA), 1);
  assert.equal(computeDHashSimilarity(hashA, hashB), 0);
});

test('computeImageDHash generates consistent 16-char hex hash across resized copies', async () => {
  // Create a 32x32 horizontal gradient PNG and an enlarged 64x64 copy
  const createGradientPng = async (size) => {
    const raw = Buffer.alloc(size * size * 3);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const val = Math.round((x / size) * 255);
        const idx = (y * size + x) * 3;
        raw[idx] = val;
        raw[idx + 1] = val;
        raw[idx + 2] = val;
      }
    }
    return sharp(raw, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer();
  };

  const pngSmall = await createGradientPng(32);
  const pngLarge = await createGradientPng(64);
  const hashSmall = await computeImageDHash(pngSmall);
  const hashLarge = await computeImageDHash(pngLarge);

  assert.match(hashSmall, /^[0-9a-f]{16}$/);
  assert.equal(computeDHashSimilarity(hashSmall, hashLarge), 1);
});

test('computePriorityScore uses severity, age and nearby reports equally for manual and AI-assisted reports', () => {
  const now = new Date('2026-12-22T00:00:00Z');
  const criticalReport = {
    id: 'r1',
    severity: 'Critical',
    status: 'Submitted',
    category: 'Overflowing Drain',
    latitude: 12.9716,
    longitude: 77.5946,
    created_at: '2026-12-18T00:00:00Z', // 4 days old -> +10
    ai_assisted: true,
    ai_confidence: 0.9,
  };
  const nearbySameCat = {
    id: 'r2',
    severity: 'Medium',
    status: 'Under Review',
    category: 'Overflowing Drain',
    latitude: 12.972, // ~44m away -> +7 cluster boost
    longitude: 77.5946,
    created_at: '2026-12-21T00:00:00Z',
  };
  const resolvedReport = {
    id: 'r3',
    severity: 'Critical',
    status: 'Resolved',
    category: 'Pothole',
    created_at: '2026-12-01T00:00:00Z',
  };

  const scoredCritical = computePriorityScore(criticalReport, [criticalReport, nearbySameCat], now);
  assert.equal(scoredCritical.priorityTier, 'High');
  assert.equal(scoredCritical.priorityScore, 45 + 10 + 7);
  const manual = { ...criticalReport, ai_assisted: false, ai_confidence: null };
  assert.deepEqual(computePriorityScore(manual, [manual, nearbySameCat], now), scoredCritical);

  const scoredResolved = computePriorityScore(resolvedReport, [resolvedReport], now);
  assert.equal(scoredResolved.priorityScore, 0);
  assert.equal(scoredResolved.priorityTier, 'Closed');
});

test('detectSmartDuplicates catches visual + proximity matches even across related categories', () => {
  const reports = [
    {
      id: 'a',
      category: 'Pothole',
      status: 'Submitted',
      latitude: 12.9716,
      longitude: 77.5946,
      image_dhash: 'ffffffffffffffff',
      created_at: '2026-12-20T10:00:00Z',
    },
    {
      id: 'b',
      category: 'Damaged Road',
      status: 'Under Review',
      latitude: 12.9722, // ~67m away
      longitude: 77.5946,
      image_dhash: 'fffffffffffffffe', // 63/64 bits match (~0.984)
      created_at: '2026-12-21T10:00:00Z',
    },
  ];

  const pairs = detectSmartDuplicates(reports);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].sameCategory, false);
  assert.ok(pairs[0].imageSimilarity > 0.95);
  assert.ok(pairs[0].combinedScore >= 50);
});

test('detectRepeatedHotspots, computeNeighborhoodAnalytics, and computeResolutionAnalytics aggregate real stats', () => {
  const reports = [
    {
      id: '1',
      reference_code: 'CL-1',
      category: 'Pothole',
      severity: 'High',
      status: 'Resolved',
      location_label: 'Ward 4 — Oakwood Stop',
      latitude: 12.9716,
      longitude: 77.5946,
      created_at: '2026-12-20T00:00:00Z',
      updated_at: '2026-12-20T12:00:00Z',
      status_history: [
        { status: 'Submitted', created_at: '2026-12-20T00:00:00Z' },
        { status: 'Resolved', created_at: '2026-12-20T12:00:00Z' },
      ],
    },
    {
      id: '2',
      reference_code: 'CL-2',
      category: 'Pothole',
      severity: 'Critical',
      status: 'Submitted',
      location_label: 'Ward 4 — Oakwood Lane',
      latitude: 12.972,
      longitude: 77.5946,
      created_at: '2026-12-21T00:00:00Z',
      updated_at: '2026-12-21T00:00:00Z',
      status_history: [],
    },
  ];

  const hotspots = detectRepeatedHotspots(reports);
  assert.equal(hotspots.length, 1);
  assert.equal(hotspots[0].totalCount, 2);
  assert.equal(hotspots[0].activeCount, 1);
  assert.equal(hotspots[0].resolvedCount, 1);

  const neighborhoods = computeNeighborhoodAnalytics(reports);
  assert.equal(neighborhoods.length, 1);
  assert.equal(neighborhoods[0].neighborhood, 'Ward 4');
  assert.equal(neighborhoods[0].highOrCritical, 2);
  assert.equal(neighborhoods[0].avgResolutionHours, 12);

  const resStats = computeResolutionAnalytics(reports);
  assert.equal(resStats.resolvedCount, 1);
  assert.equal(resStats.averageResolutionHours, 12);
  assert.equal(resStats.medianResolutionHours, 12);
});

test('chain hotspots are stable across permutations and respect category boundaries', () => {
  const points = [0, 0.0018, 0.0036].map((longitude, i) => ({
    id: String(i), latitude: 0, longitude, category: 'Pothole', status: 'Submitted',
  }));
  const expected = detectRepeatedHotspots(points);
  assert.equal(expected[0].totalCount, 3);
  assert.deepEqual(detectRepeatedHotspots([
    points[1], points[2], points[0], { ...points[0], id: 'x', category: 'Other' },
  ]), expected);
});
