import assert from 'node:assert/strict';
import test from 'node:test';
import { getHealth } from '../src/controllers/healthController.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { errorHandler, notFoundHandler } from '../src/middleware/errorHandler.js';
import { updateProfileSchema } from '../src/validators/authValidators.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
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

function makeMockAdminClient({ user, profile, authError = null }) {
  return {
    auth: {
      async getUser(token) {
        if (authError || token !== 'valid-token') {
          return { data: { user: null }, error: authError || new Error('Invalid token') };
        }
        return { data: { user }, error: null };
      },
    },
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        async maybeSingle() {
          return { data: profile, error: null };
        },
      };
    },
  };
}

test('getHealth returns 200 metadata with supabaseConfigured boolean', () => {
  const res = createMockRes();
  getHealth({}, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.service, 'civiclens-api');
  assert.equal(typeof res.body.supabaseConfigured, 'boolean');
});

test('requireAuth rejects missing Bearer token with 401', async () => {
  const { requireAuth } = createAuthMiddleware({ adminClient: null });
  const req = { headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  await requireAuth(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error.code, 'UNAUTHORIZED');
});

test('requireAuth returns 503 when Supabase is not configured', async () => {
  const { requireAuth } = createAuthMiddleware({ adminClient: null });
  const req = { headers: { authorization: 'Bearer some-token' } };
  const res = createMockRes();

  await requireAuth(req, res, () => {});
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error.code, 'SUPABASE_NOT_CONFIGURED');
});

test('requireAuth + requireAdmin enforces citizen (403) vs admin (next)', async () => {
  const citizenClient = makeMockAdminClient({
    user: { id: 'u1', email: 'citizen@example.com' },
    profile: { id: 'u1', email: 'citizen@example.com', role: 'citizen', full_name: 'Ada' },
  });
  const citizenAuth = createAuthMiddleware({ adminClient: citizenClient });
  const reqCitizen = { headers: { authorization: 'Bearer valid-token' } };
  const resCitizen = createMockRes();
  let citizenPassedAuth = false;

  await citizenAuth.requireAuth(reqCitizen, resCitizen, () => {
    citizenPassedAuth = true;
  });
  assert.equal(citizenPassedAuth, true);
  assert.equal(reqCitizen.profile.role, 'citizen');

  const resAdminBlock = createMockRes();
  let citizenPassedAdmin = false;
  citizenAuth.requireAdmin(reqCitizen, resAdminBlock, () => {
    citizenPassedAdmin = true;
  });
  assert.equal(citizenPassedAdmin, false);
  assert.equal(resAdminBlock.statusCode, 403);
  assert.equal(resAdminBlock.body.error.code, 'FORBIDDEN');

  const adminClient = makeMockAdminClient({
    user: { id: 'u2', email: 'admin@example.com' },
    profile: { id: 'u2', email: 'admin@example.com', role: 'admin', full_name: 'Admin' },
  });
  const adminAuth = createAuthMiddleware({ adminClient });
  const reqAdmin = { headers: { authorization: 'Bearer valid-token' } };
  const resAdmin = createMockRes();
  let adminPassed = false;

  await adminAuth.requireAuth(reqAdmin, resAdmin, () => {});
  adminAuth.requireAdmin(reqAdmin, resAdmin, () => {
    adminPassed = true;
  });
  assert.equal(adminPassed, true);
});

test('updateProfileSchema rejects extra role field and trims valid inputs', () => {
  assert.throws(() => {
    updateProfileSchema.parse({
      full_name: 'Test Citizen',
      neighborhood: 'Ward 4',
      role: 'admin',
    });
  });

  const valid = updateProfileSchema.parse({
    full_name: '  Test Citizen  ',
    neighborhood: ' Ward 4 ',
  });
  assert.equal(valid.full_name, 'Test Citizen');
  assert.equal(valid.neighborhood, 'Ward 4');
});

test('errorHandler formats Zod validation errors as 400 and notFoundHandler returns 404', () => {
  const notFoundRes = createMockRes();
  notFoundHandler({ method: 'GET', originalUrl: '/api/missing' }, notFoundRes);
  assert.equal(notFoundRes.statusCode, 404);
  assert.equal(notFoundRes.body.error.code, 'NOT_FOUND');

  let zodErr = null;
  try {
    updateProfileSchema.parse({ full_name: 'A' });
  } catch (err) {
    zodErr = err;
  }
  const errRes = createMockRes();
  errorHandler(zodErr, {}, errRes, () => {});
  assert.equal(errRes.statusCode, 400);
  assert.equal(errRes.body.error.code, 'VALIDATION_ERROR');
});
