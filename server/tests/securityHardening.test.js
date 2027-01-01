import { publicReport } from '../src/services/publicReport.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { patchAdminReportStatus } from '../src/controllers/adminController.js';
import { trackReport } from '../src/controllers/reportController.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createRateLimiter } from '../src/middleware/rateLimiter.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('createRateLimiter blocks requests exceeding max within window', () => {
  const limiter = createRateLimiter({
    windowMs: 60_000,
    max: 2,
    skipInTest: false,
  });

  const req = { ip: '192.0.2.1' };
  let passCount = 0;

  limiter(req, createMockRes(), () => {
    passCount += 1;
  });
  limiter(req, createMockRes(), () => {
    passCount += 1;
  });

  const blockedRes = createMockRes();
  limiter(req, blockedRes, () => {
    passCount += 1;
  });

  assert.equal(passCount, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.error.code, 'RATE_LIMITED');
  assert.ok(Number(blockedRes.headers['Retry-After']) >= 1);
});

test('errorHandler maps PostgreSQL 22P02 and 23505 safely', () => {
  const resInvalid = createMockRes();
  errorHandler({ code: '22P02', message: 'raw sql details' }, {}, resInvalid, () => {});
  assert.equal(resInvalid.statusCode, 400);
  assert.equal(resInvalid.body.error.code, 'INVALID_IDENTIFIER');

  const resConflict = createMockRes();
  errorHandler({ code: '23505', message: 'raw constraint name' }, {}, resConflict, () => {});
  assert.equal(resConflict.statusCode, 409);
  assert.equal(resConflict.body.error.code, 'DUPLICATE_CONFLICT');
});

test('patchAdminReportStatus rejects non-UUID report IDs via Zod validation', async () => {
  const req = {
    params: { id: 'not-a-valid-uuid' },
    body: { status: 'Under Review', note: 'Checking report' },
    user: { id: 'admin-1' },
  };
  let caughtError = null;

  await patchAdminReportStatus(req, createMockRes(), (err) => {
    caughtError = err;
  });

  assert.ok(caughtError);
  const res = createMockRes();
  errorHandler(caughtError, req, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
});

test('trackReport rejects malformed reference codes with 400', async () => {
  const req = { params: { referenceCode: '../etc/passwd' } };
  const res = createMockRes();

  await trackReport(req, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, 'INVALID_REFERENCE_CODE');
});

test('public photos and history do not reveal identifiers or storage paths', () => {
  const dto = publicReport({
    id: 'report', image_path: 'owner-id/abc.jpg', user_id: 'owner-id',
    image_url: 'https://storage/owner-id/photo', resolution_image_path: 'admin-id/xyz.jpg',
    status_history: [{ note: 'Fixed', changed_by: 'admin-id' }],
  });
  assert.doesNotMatch(JSON.stringify(dto), /owner-id|admin-id|image_path|changed_by/);
  assert.equal(dto.image_url, '/reports/report/photos/before');
});
