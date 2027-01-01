import assert from 'node:assert/strict';
import test from 'node:test';
import { detectImageFormat } from '../src/middleware/upload.js';
import { generateReferenceCode } from '../src/services/reportService.js';
import { createReportSchema } from '../src/validators/reportValidators.js';

test('detectImageFormat identifies JPEG, PNG, and WebP magic bytes and rejects fake payloads', () => {
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(detectImageFormat(jpegBuf), {
    mimeType: 'image/jpeg',
    extension: 'jpg',
  });

  const pngBuf = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
  ]);
  assert.deepEqual(detectImageFormat(pngBuf), {
    mimeType: 'image/png',
    extension: 'png',
  });

  const webpBuf = Buffer.from('RIFF1234WEBP', 'ascii');
  assert.deepEqual(detectImageFormat(webpBuf), {
    mimeType: 'image/webp',
    extension: 'webp',
  });

  const fakeScript = Buffer.from('#!/bin/sh\nrm -rf /\n', 'ascii');
  assert.equal(detectImageFormat(fakeScript), null);

  const tinyBuf = Buffer.from([0xff, 0xd8]);
  assert.equal(detectImageFormat(tinyBuf), null);
});

test('createReportSchema validates required fields and coerces coordinates', () => {
  const parsed = createReportSchema.parse({
    title: '  Overflowing drain near bus bay  ',
    category: 'Overflowing Drain',
    severity: 'High',
    description: 'Standing greywater blocking the pedestrian crossing after rain.',
    location_label: 'Ward 2 — Market Corner',
    latitude: '12.971599',
    longitude: '77.594563',
  });

  assert.equal(parsed.title, 'Overflowing drain near bus bay');
  assert.equal(parsed.latitude, 12.971599);
  assert.equal(parsed.longitude, 77.594563);

  assert.throws(() => {
    createReportSchema.parse({
      title: 'Bad',
      category: 'Invalid Category',
      description: 'Too short',
      location_label: 'Ok',
      latitude: 120,
      longitude: 77,
    });
  });
});

test('generateReferenceCode produces CL-YYYYMMDD-XXXXXX format', () => {
  const fixedDate = new Date('2026-12-21T10:00:00Z');
  const code = generateReferenceCode(fixedDate);
  assert.match(code, /^CL-20261221-[0-9A-F]{6}$/);
});
