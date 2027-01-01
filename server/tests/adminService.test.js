import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateDistanceMeters,
  computeAdminAnalytics,
  findCandidateDuplicates,
} from '../src/services/adminService.js';
import { updateReportStatusSchema } from '../src/validators/adminValidators.js';

test('calculateDistanceMeters accurately computes short civic distances', () => {
  const samePoint = calculateDistanceMeters(12.9716, 77.5946, 12.9716, 77.5946);
  assert.equal(samePoint, 0);

  // ~111m per 0.001 degree latitude
  const nearby = calculateDistanceMeters(12.9716, 77.5946, 12.9725, 77.5946);
  assert.ok(nearby > 90 && nearby < 110);
});

test('findCandidateDuplicates pairs active reports of the same category within 150m', () => {
  const reports = [
    {
      id: 'r1',
      category: 'Pothole',
      status: 'Submitted',
      latitude: 12.9716,
      longitude: 77.5946,
      created_at: '2026-12-20T10:00:00Z',
    },
    {
      id: 'r2',
      category: 'Pothole',
      status: 'Under Review',
      latitude: 12.9721, // ~55m away
      longitude: 77.5946,
      created_at: '2026-12-21T10:00:00Z',
    },
    {
      id: 'r3',
      category: 'Water Leakage', // different category nearby
      status: 'Submitted',
      latitude: 12.9717,
      longitude: 77.5946,
      created_at: '2026-12-21T11:00:00Z',
    },
    {
      id: 'r4',
      category: 'Pothole',
      status: 'Resolved', // already resolved, should not trigger duplicate pair
      latitude: 12.97165,
      longitude: 77.5946,
      created_at: '2026-12-19T10:00:00Z',
    },
  ];

  const pairs = findCandidateDuplicates(reports, 150);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].olderReport.id, 'r1');
  assert.equal(pairs[0].newerReport.id, 'r2');
  assert.ok(pairs[0].distanceMeters < 100);
});

test('computeAdminAnalytics aggregates real counts by status, category, and severity', () => {
  const analytics = computeAdminAnalytics([
    { status: 'Submitted', category: 'Pothole', severity: 'High' },
    { status: 'Submitted', category: 'Pothole', severity: 'Medium' },
    { status: 'Resolved', category: 'Water Leakage', severity: 'Critical' },
  ]);

  assert.equal(analytics.totalReports, 3);
  assert.deepEqual(analytics.byStatus, { Submitted: 2, Resolved: 1 });
  assert.deepEqual(analytics.byCategory, { Pothole: 2, 'Water Leakage': 1 });
  assert.deepEqual(analytics.bySeverity, { High: 1, Medium: 1, Critical: 1 });
});

test('updateReportStatusSchema validates statuses, notes, and duplicate UUID', () => {
  const valid = updateReportStatusSchema.parse({
    status: 'In Progress',
    note: '  Assigned to ward road maintenance team.  ',
    duplicate_of_id: null,
  });
  assert.equal(valid.status, 'In Progress');
  assert.equal(valid.note, 'Assigned to ward road maintenance team.');

  assert.throws(() => {
    updateReportStatusSchema.parse({
      status: 'Closed',
      note: 'Invalid status',
    });
  });

  assert.throws(() => {
    updateReportStatusSchema.parse({
      status: 'Rejected',
      note: 'Ok',
    });
  });
});
