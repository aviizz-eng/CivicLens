import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProduction } from '../src/config/production.js';
import { checkDependencies } from '../src/services/readiness.js';

const config = {
  port: 10000, clientOrigin: 'https://app.example.org', supabaseUrl: 'https://db.example.org',
  isSupabaseConfigured: true, supabaseAnonKey: 'public', supabaseServiceRoleKey: 'private',
};

test('production rejects incomplete credentials, invalid ports and ambiguous origins', () => {
  validateProduction(config);
  for (const override of [{ port: NaN }, { clientOrigin: '*' }, { clientOrigin: 'https://app.example.org/path' },
    { clientOrigin: 'http://localhost:5173' }, { supabaseAnonKey: 'private' }, { isSupabaseConfigured: false }]) {
    assert.throws(() => validateProduction({ ...config, ...override }));
  }
});

test('readiness detects missing deployment tables', async () => {
  const db = missing => ({ from: name => ({
    select() { return this; }, limit() { return this; },
    abortSignal() { return { error: missing === name }; },
  }) });
  assert.equal(await checkDependencies(null), false);
  assert.equal(await checkDependencies(db('neighborhood_alerts')), false);
  assert.equal(await checkDependencies(db()), true);
});
