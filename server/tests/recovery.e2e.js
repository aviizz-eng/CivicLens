// Opt-in production smoke test. Uses a disposable identity and sends no mail.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';
import { supabaseAdmin as db } from '../src/config/supabase.js';

const origin = process.env.TEST_LIVE_RECOVERY;
assert.ok(origin && new URL(origin).origin === origin && origin.startsWith('https://'),
  'Set TEST_LIVE_RECOVERY to your staging HTTPS origin without a trailing slash.');
assert.ok(db, 'Configure the matching staging Supabase instance.');
const email = 'recovery-' + randomUUID() + '@example.com';
const original = randomUUID() + 'Aa1!';
const replacement = randomUUID() + 'Aa1!';
const { data, error } = await db.auth.admin.createUser({ email, password: original, email_confirm: true });
if (error) throw new Error(error.code);
let browser, stage = 'launch';
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  page.setDefaultTimeout(45000);
  async function login(password, valid) {
    await page.goto(origin + '/login');
    await page.fill('#auth-email', email);
    await page.fill('#auth-password', password);
    const profile = valid && page.waitForResponse(r => r.url() === (process.env.VITE_API_BASE_URL || origin + '/api') + '/auth/me' && r.request().method() === 'GET');
    await page.click('form button[type=submit]');
    if (!valid) return page.getByText('Email or password did not match', {exact:false}).waitFor();
    const result = await profile;
    assert.equal(result.status(), 200);
    assert.equal((await result.json()).profile.id, data.user.id);
    await page.waitForURL(origin + '/dashboard');
    await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
    await page.waitForURL(origin + '/');
    await page.getByRole("button", {name:"Sign Out", exact:true}).waitFor({state:"hidden"});
  }
  stage = 'initial login';
  await login(original, true);
  console.log('Initial password, authenticated profile and logout passed');
  stage = 'recovery request';
  await page.goto(origin + '/login');
  await page.getByText('Forgot password?').click();
  await page.getByLabel('Account email').fill(email);
  // Capture the form's request and substitute an admin-generated Supabase
  // recovery URL for delivery to a non-existent mailbox.
  let redirect;
  await page.route('**/auth/v1/recover**', async route => {
    redirect = new URL(route.request().url()).searchParams.get('redirect_to');
    await route.fulfill({ json: {}, headers: { 'access-control-allow-origin': origin } });
  });
  await page.getByText('Send reset link').click();
  await page.getByText('check your inbox', {exact:false}).waitFor();
  assert.equal(redirect, origin + '/reset-password');
  stage = 'Supabase link';
  const link = await db.auth.admin.generateLink({ type:'recovery', email, options:{ redirectTo: redirect } });
  if (link.error) throw new Error(link.error.code);
  const target = new URL(link.data.properties.redirect_to);
  console.log('Supabase redirect', target.origin, target.pathname);
  assert.equal(target.origin, origin);
  stage = 'recovery form';
  await page.goto(link.data.properties.action_link);
  await page.locator('input[name=password]').waitFor();
  await page.waitForURL(url => url.origin === origin && url.pathname === '/reset-password' && !url.hash);
  await page.fill('input[name=password]', replacement);
  await page.fill('input[name=confirm]', original);
  await page.getByText('Save new password').click();
  await page.getByText('Passwords must match.').waitFor();
  await page.fill('input[name=confirm]', replacement);
  stage = 'saving password';
  await page.getByText('Save new password').click();
  await page.waitForURL(origin + '/dashboard');
  await page.getByRole('button', { name:'Sign Out', exact:true }).click();
  await page.waitForURL(origin + '/');
    await page.getByRole("button", {name:"Sign Out", exact:true}).waitFor({state:"hidden"});
  console.log('Recovery redirect, mismatch validation and update passed');
  stage = 'rejecting previous password';
  await login(original, false);
  stage = 'replacement login';
  await login(replacement, true);
  console.log('Old password rejected and replacement login passed');
} catch (err) {
  // Avoid logging recovery links or credentials from browser exceptions.
  throw new Error(stage + ' failed (' + err.name + ')');
} finally {
  await browser?.close();
  const removed = await db.auth.admin.deleteUser(data.user.id);
  assert.ifError(removed.error);
  console.log('Removed temporary user');
}
