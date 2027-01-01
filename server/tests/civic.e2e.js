import jsQR from 'jsqr';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

// Require an explicit local CLI environment. Never default to the app's hosted project.
const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = parse(readFileSync(process.env.E2E_ENV));
assert.match(API_URL, /^http:\/\/127\.0\.0\.1:\d+$/);
assert(ANON_KEY && SERVICE_ROLE_KEY);
const manual = process.env.E2E_NO_OLLAMA === '1';
const origin = 'http://127.0.0.1:55173';
const api = 'http://127.0.0.1:55000/api';
Object.assign(process.env, {
  NODE_ENV: 'test', CLIENT_ORIGIN: origin, SUPABASE_URL: API_URL,
  SUPABASE_ANON_KEY: ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
  VITE_API_BASE_URL: api, VITE_SUPABASE_URL: API_URL, VITE_SUPABASE_ANON_KEY: ANON_KEY,
  OLLAMA_BASE_URL: manual ? 'http://127.0.0.1:1' : 'http://127.0.0.1:11434',
});
const { default: app } = await import('../src/app.js');
const { supabaseAdmin: db } = await import('../src/config/supabase.js');
const root = resolve('../client');
const { createServer, build, preview } = await import(createRequire(resolve(root, 'package.json')).resolve('vite'));
const server = app.listen(55000, '127.0.0.1');
const users = new Set();
const run = randomUUID();
const password = randomUUID() + 'Test1!';
const citizen = 'citizen-' + run + '@example.com';
const admin = 'admin-' + run + '@example.com';
let browser, vite, outDir;

function checked({ data, error }) {
  if (error) throw error;
  return data;
}

try {
  if (process.env.E2E_BUILD === '1') {
    outDir = resolve(process.env.E2E_ENV, '..', 'civic-preview-' + run);
    const config = { root, envDir: false, logLevel: 'warn', build: { outDir, emptyOutDir: true } };
    process.env.NODE_ENV = 'production';
    await build(config);
    vite = await preview({ ...config, preview: { host: '127.0.0.1', port: 55173, strictPort: true } });
  } else {
    vite = await createServer({
      root, envDir: false, cacheDir: 'node_modules/.vite-e2e',
      server: { host: '127.0.0.1', port: 55173, strictPort: true },
    });
    await vite.listen();
  }
  browser = await chromium.launch({ channel: 'chrome' });
  const browserOptions = {
    permissions: ['geolocation'], geolocation: { latitude: 19.076, longitude: 72.8777 },
  };
  let page = await browser.newPage(browserOptions);
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const go = path => page.goto(origin + path, { waitUntil: 'domcontentloaded' });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const visible = text => page.getByText(text, { exact: false }).first().waitFor();
  async function submit(path, action) {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith(path) &&
        r.request().method() !== 'OPTIONS', { timeout: path.startsWith("/ai/") ? 150000 : 60000 }),
      action(),
    ]);
    const body = await response.json();
    assert(response.ok(), body.error?.message || body.msg || path + ' failed');
    return body;
  }
  async function mobile() {
    for (const width of [320, 375, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      const actual = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.equal(actual, width, page.url() + ' overflow at ' + width + ': ' + actual);
    }
  }
  async function auth(email, signup = false) {
    await go(signup ? '/signup' : '/login');
    await page.fill('#auth-email', email);
    await page.fill('#auth-password', password);
    if (signup) {
      await page.fill('#auth-full-name', 'Test Citizen');
      await page.fill('#auth-confirm-password', password);
    }
    const result = await submit(signup ? '/signup' : '/token?grant_type=password',
      () => page.click('form button[type=submit]'));
    users.add(result.user.id);
    await page.waitForURL(origin + '/dashboard');
    await visible('Sign Out');
    return result;
  }
  const logout = async () => {
    await click('Sign Out');
    await page.waitForURL(origin + '/');
    await visible('Sign In');
  };
  await go('/dashboard');
  await visible('Demo Data');
  await mobile();
  const account = await auth(citizen, true);
  assert.equal(checked(await db.from('profiles').select('role').eq('id', account.user.id).single()).role, 'citizen');
  await go('/profile');
  await page.fill('#profile-neighborhood', 'Test District');
  await submit('/auth/profile', () => click('Save Profile'));
  await page.reload();
  await page.locator('#profile-neighborhood').waitFor();
  await page.waitForFunction(() => document.querySelector('#profile-neighborhood')?.value === 'Test District');
  await go('/admin');
  await visible('Administrator Access Required');
  const headers = { Authorization: 'Bearer ' + account.access_token };
  assert.equal((await fetch(api + '/admin/reports', { headers })).status, 403);
  await logout();
  const owner = await auth(citizen);
  console.log('Passed demo layout, signup, profile persistence, admin denial and login');

  // Draw a small road defect fixture entirely in memory.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#747474';
    ctx.fillRect(0, 0, 480, 320);
    ctx.fillStyle = '#ffdb58';
    for (let y = 0; y < 320; y += 90) ctx.fillRect(80, y, 12, 60);
    for (const [r, color] of [[100, '#55493a'], [84, '#26211d']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(286, 168, r, r / 2, -.24, 0, 2 * Math.PI);
      ctx.fill();
    }
    return canvas.toDataURL().split(',')[1];
  });
  // Local test pictures are optional and never shared with the hosted database.
  const fixtures = process.env.PHASE9_FIXTURES;
  if (fixtures) {
    for (const [picture, faces, plates] of [['face',1,0],['plate',0,1],['india',0,1],['both',1,1]]) {
      await go('/report');
      await page.setInputFiles('#issue-photo-input', resolve(fixtures, picture + '.jpg'));
      const result = await submit('/redact', () => click('Auto-blur faces and plates'));
      assert.equal(result.faces, faces);
      assert.equal(result.plates, plates);
      await visible('privacy-preview.webp');
      const masked = Buffer.from(result.webp, 'base64');
      if (picture === 'face') {
        await click('Cover an area manually');
        const bounds = await page.getByAltText('Uploaded civic issue preview').boundingBox();
        await page.mouse.move(bounds.x + 20, bounds.y + 20);
        await page.mouse.down();
        await page.mouse.move(bounds.x + 65, bounds.y + 60);
        await page.mouse.up();
        await visible('masked-photo.webp');
        await click('Done masking');
      }
      if (picture === 'both') {
        for (const [left, top, width, height] of [[225,97,29,29],[816,258,61,16]]) {
          async function variation(image) {
            const pixels = await sharp(image).extract({ left,top,width,height }).greyscale().raw().toBuffer();
            const mean = pixels.reduce((a,b)=>a+b,0)/pixels.length;
            return pixels.reduce((a,b)=>a+(b-mean)**2,0)/pixels.length;
          }
          assert(await variation(masked) < .25 * await variation(resolve(fixtures, 'both.jpg')));
        }
      }
    }
    console.log('Passed individual and combined face/plate coverage checks');
  }
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: 'There is a large pothole near the school.' }]] });
        this.onend();
      }
      abort() {}
    };
  });
  async function report(ai, title) {
    await go('/report');
    let expectedUpload;
    if (!ai && fixtures) {
      await page.setInputFiles('#issue-photo-input', resolve(fixtures, 'both.jpg'));
      const scan = await submit('/redact', () => click('Auto-blur faces and plates'));
      await visible('privacy-preview.webp');
      expectedUpload = Buffer.from(scan.webp, 'base64');
    } else await page.setInputFiles('#issue-photo-input', {
      name: 'test-road.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
    });
    if (ai) {
      const analysis = await submit('/ai/analyze', () => click('Analyze Photo with AI'));
      if (manual) {
        assert.equal(analysis.aiAvailable, false);
        assert.equal(analysis.fallbackToManual, true);
      } else {
        assert(analysis.aiAvailable && analysis.suggestion, analysis.message);
        console.log('Analyzed fixture with', analysis.model);
      }
    }
    await page.fill('#report-title', title || (ai ? 'Test road damage' : 'Test second pothole'));
    await page.selectOption('#report-category', 'Pothole');
    await page.fill('#report-description', 'Dummy pothole on a simulated test road.');
    await page.fill('#report-location-label', 'Test District');
    await click('Use My Current Location');
    await visible('Clear Pin');
    if (ai) {
      const draft = await submit('/ai/complaint', () => click('Generate Draft'));
      assert.equal(draft.source, manual ? 'template_fallback' : 'ollama');
    }
    if (!ai) {
      await visible('Road maintenance');
      await page.fill('#report-description', '');
      await click('Dictate description');
      await page.getByLabel('Voice and draft language').selectOption('Hindi');
      const draft = await submit('/ai/complaint', () => click('Generate Draft'));
      assert.match(draft.complaintText, /स्कूल के पास सड़क पर एक बड़ा गड्ढा है/);
      assert.match(draft.complaintText, /Test District/);
      assert.doesNotMatch(draft.complaintText, /शौचालय/);
    }
    const { report: row } = await submit('/api/reports', () => click('Submit Civic Report'));
    await visible(row.reference_code);
    await page.getByText('Share report', {exact:true}).click();
    assert.equal(await page.getByLabel('Public report link').inputValue(), origin + '/track/' + row.reference_code);
    assert.equal(row.ai_assisted, ai && !manual);
    if (ai) assert(row.complaint_text.length > 30);
    else assert.match(row.complaint_text, /गड्ढा/);
    assert.equal(row.status_history[0].status, 'Submitted');
    assert.equal(row.latitude, 19.076);
    const stored = await fetch(row.image_url);
    assert(stored.ok);
    if (expectedUpload) {
      assert(Buffer.from(await stored.arrayBuffer()).equals(expectedUpload));
      console.log('Stored upload matches the redacted preview byte for byte');
    }
    return row;
  }
  const impactUrl = api + '/community/impact';
  assert.equal((await fetch(impactUrl)).status, 401);
  const impact = async session => (await request(session, impactUrl)).json();
  const empty = { reports: 0, resolved: 0, rated: 0, supported: 0, supporters: 0 };
  assert.deepEqual(await impact(owner), empty);
  const first = await report(true);
  const community = api + '/community/' + first.id;
  function request(session, url, method = 'GET', body) {
    return fetch(url, {
      method, headers: {
        Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
    });
  }
  assert.equal((await request(owner, community + '/feedback', 'PUT', { rating: 4 })).status, 403);
  const second = await report(false);
  await go('/dashboard');
  await visible(first.title);
  await mobile();
  await page.getByLabel('Search reports').fill('nonexistent-test-record');
  await visible('No matching reports');
  console.log('Passed AI and manual reporting, signed photos, GPS and live dashboard');
  const ownerPage = page;
  page = await browser.newPage(browserOptions);
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  const neighbor = await auth('neighbor-' + run + '@example.com', true);
  await go('/report');
  await page.selectOption('#report-category', 'Pothole');
  await page.fill('#report-title', 'Draft must survive');
  await mobile();
  await click('Use My Current Location');
  await visible('Already reported nearby?');
  await page.getByText(first.title, { exact: true }).click();
  const vote = await submit('/vote', () => click('Upvote'));
  assert.equal(vote.votes, 1);
  assert.equal((await (await request(neighbor, community + '/vote', 'PUT', { voted: true })).json()).votes, 1);
  assert.equal((await submit('/vote', () => click('Remove upvote'))).votes, 0);
  await submit('/vote', () => click('Upvote'));
  await page.getByLabel('Add comment').fill('Temporary observation');
  await submit('/comments', () => click('Post comment'));
  await visible('Temporary observation');
  await click('Delete comment');
  await page.getByText('Temporary observation').waitFor({ state: 'hidden' });
  await page.getByLabel('Add comment').fill('Also visible near the crossing');
  const comment = await submit('/comments', () => click('Post comment'));
  await visible('Also visible near the crossing');
  assert.equal((await request(owner, community + '/comments/' + comment.id, 'DELETE')).status, 404);
  await click('Close report details');
  assert.equal(await page.inputValue('#report-title'), 'Draft must survive');
  await page.selectOption('#report-category', 'Water Leakage');
  await visible('No open reports in this category');
  await go('/map');
  await page.getByText(first.title).first().click();
  await visible('Also visible near the crossing');
  await visible('Upvoted');
  await mobile();
  await click('Close report details');
  console.log('Passed nearby suggestions, retained draft, votes, comments and deletion rules');
  const neighborPage = page;
  page = await browser.newPage(browserOptions);
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  const { user } = checked(await db.auth.admin.createUser({ email: admin, password, email_confirm: true }));
  users.add(user.id);
  checked(await db.from('profiles').update({ role: 'admin' }).eq('id', user.id).select().single());
  const reviewer = await auth(admin);
  // Closed fixtures exercise paging without affecting duplicate matches or the map.
  checked(await db.from('reports').insert(Array.from({ length: 14 }, (_, i) => ({
    user_id: user.id, title: 'Archived test ' + i, status: 'Resolved', category: 'Other',
    reference_code: 'E2E-' + run.slice(0, 8) + '-' + i, description: 'Closed test fixture',
  }))));
  const getPage = async n => (await request(reviewer, api + '/admin/reports?pageSize=1&page=' + n)).json();
  const [one, two] = await Promise.all([getPage(1), getPage(2)]);
  assert.equal(one.total, 16);
  assert.equal(one.reports.length, 1);
  assert.notEqual(one.reports[0].id, two.reports[0].id);
  await go('/admin');
  await visible(first.title);
  await mobile();
  await click('Next');
  await visible('Page 2 of 2');
  await click('Previous');
  await visible(first.title);
  await page.getByRole('tab', { name: 'Intelligence & Analytics' }).click();
  await visible('Resolution Time Analytics');
  await visible('Repeated Issue Hotspots');
  await mobile();
  await page.getByRole('tab', { name: 'Duplicate Review (1)' }).click();
  await visible('Review & Flag Newer as Duplicate');
  await mobile();
  await click('Review & Flag Newer as Duplicate');
  const duplicate = await submit('/' + second.id + '/status', () => click('Save Status Update'));
  assert.equal(duplicate.report.status, 'Rejected');
  assert.equal(duplicate.report.duplicate_of_id, first.id);
  await page.reload();
  await visible(first.title);
  await page.getByLabel('Search all admin reports').fill(first.reference_code);
  await page.getByText(first.title).first().click();
  await visible('Also visible near the crossing');
  await page.selectOption('#admin-next-status', 'Resolved');
  const repaired = await sharp({
    create: { width: 480, height: 320, channels: 3, background: '#747474' },
  }).png().toBuffer();
  await page.setInputFiles('input[aria-label="After repair photo"]', {
    name: 'repair.png', mimeType: 'image/png', buffer: repaired,
  });
  if (manual) {
    await click('Compare repair with AI');
    await visible('Comparison unavailable');
  } else {
    const review = await submit('/ai/repair/' + first.id, () => click('Compare repair with AI'));
    assert(review.finding && review.evidence);
    await visible(review.finding);
  }
  await page.fill('#admin-status-note', 'Test repair complete');
  const update = await submit('/' + first.id + '/status', () => click('Save Status Update'));
  assert.equal(update.report.status, 'Resolved');
  assert.equal(update.report.status_history.length, 2);
  await visible('After repair');
  await click('Close review modal');
  await neighborPage.getByRole('button', { name: 'Notifications, 1 unread' }).waitFor({ timeout: 26000 });
  await ownerPage.getByRole('button', { name: 'Notifications, 2 unread' }).waitFor({ timeout: 26000 });
  assert.equal((await request(neighbor, community + '/feedback', 'PUT', { rating: 4 })).status, 403);
  await neighborPage.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await neighborPage.getByText('Resolved · ' + first.reference_code).click();
  await neighborPage.getByRole('button', { name: 'Notifications, 0 unread' }).waitFor();
  await neighborPage.getByText('After repair').first().waitFor();
  await ownerPage.getByRole('button', { name: 'Notifications, 2 unread' }).click();
  await ownerPage.getByText('Mark all read').click();
  await ownerPage.getByRole('button', { name: 'Notifications, 0 unread' }).waitFor();
  await ownerPage.goto(origin + '/dashboard');
  await ownerPage.getByText(first.title).first().click();
  await ownerPage.locator('label').filter({ has: ownerPage.getByLabel('4 out of 5') }).click();
  await ownerPage.getByLabel('Repair feedback').fill('Repair confirmed by reporter');
  await ownerPage.getByRole('button', { name: 'Submit rating' }).click();
  await ownerPage.getByText('Feedback saved').waitFor();
  assert.equal((await (await request(neighbor, community)).json()).feedback, null);
  await page.getByText(first.title).first().click();
  await visible('Citizen rating · 4/5');
  await visible('Repair confirmed by reporter');
  await click('Close review modal');
  await page.getByRole('tab', { name: 'Intelligence & Analytics' }).click();
  await visible('Average Resolution Time');
  console.log('Passed admin paging, analytics, proof, live inbox, read state and owner-only feedback');
  await logout();
  await go('/map');
  await visible(second.title);
  await mobile();
  for (const mode of ['Density Heatmap', 'Both']) {
    await page.getByText(mode, { exact: true }).click();
    await page.locator('.leaflet-heatmap-layer').waitFor();
    assert.equal(await page.locator('.leaflet-marker-icon').count(), mode === 'Both' ? 2 : 0);
  }
  await page.getByLabel('Filter map by status').selectOption('Resolved');
  await page.getByText(second.title, { exact: true }).waitFor({ state: 'hidden' });
  await visible(first.title);
  await page.getByLabel('Track report by reference ID').fill(first.reference_code);
  const tracked = await submit('/track/' + first.reference_code, () => click('Track Status'));
  assert.equal(tracked.report.status, 'Resolved');
  await visible('Test repair complete');
  const publicMap = await (await fetch(api + '/reports/map')).json();
  for (const result of [publicMap, tracked]) {
    const text = JSON.stringify(result);
    for (const id of users) assert(!text.includes(id));
    assert.doesNotMatch(text, /image_path|changed_by|user_id|@example.com|signedURL|Repair confirmed by reporter/);
  }
  assert.equal(tracked.report.votes, 1);
  for (const label of ['Before repair', 'After repair']) {
    await page.getByAltText(label).evaluate(img => img.decode());
  }
  await page.getByText('Share report', {exact:true}).click();
  const expectedLink = origin + '/track/' + first.reference_code;
  assert.equal(await page.getByLabel('Public report link').inputValue(), expectedLink);
  const [qrDownload] = await Promise.all([
    page.waitForEvent('download'), page.getByText('Download QR code').click(),
  ]);
  assert.equal(qrDownload.suggestedFilename(), first.reference_code + '.png');
  const qrPixels = await sharp(await qrDownload.path()).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const decoded = jsQR(new Uint8ClampedArray(qrPixels.data), qrPixels.info.width, qrPixels.info.height);
  assert.equal(decoded.data, expectedLink);
  await page.goto(decoded.data);
  await visible('Test repair complete');
  await visible('Sign In');
  await page.getByAltText('After repair').evaluate(img => img.decode());
  await page.getByText('Share report', {exact:true}).click();
  await page.context().grantPermissions(['clipboard-read','clipboard-write'], {origin});
  await click('Copy link');
  await visible('Link copied');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expectedLink);
  await mobile();
  await submit('/track/' + first.reference_code, () => click('Refresh status'));
  await visible('Test repair complete');
  await go('/track/CL-MISSING-123');
  await visible('No report found');
  console.log('Passed share URL, QR decoding, signed-out tracking, copy, refresh and missing reference');
  const nearby = await (await request(neighbor, api + '/community/nearby?latitude=19.076&longitude=72.8777&category=Pothole')).json();
  assert.deepEqual(nearby.reports, []);
  const supervisor = await auth(admin);
  const adminPage = page;
  const email = 'worker-' + run + '@example.com';
  const { user: worker } = checked(await db.auth.admin.createUser({ email, password, email_confirm: true }));
  users.add(worker.id);
  const alertsUrl = api + '/community/alerts';
  assert.equal((await fetch(alertsUrl)).status, 401);
  const prefs = { latitude: 19.076, longitude: 72.8777, radius_m: 500, category: 'Pothole' };
  for (const invalid of [{radius_m:0},{latitude:91},{category:'Invalid'},{user_id:owner.user.id}]) {
    assert.equal((await request(neighbor,alertsUrl,'PUT',{...prefs,...invalid})).status,400);
  }
  page = neighborPage;
  await go('/profile');
  await visible('Neighborhood alerts · Off');
  await click('Use current location for alerts');
  await page.getByLabel('Alert radius').selectOption('500');
  await page.getByLabel('Alert category').selectOption('Pothole');
  await submit('/community/alerts', () => click('Save alerts'));
  await visible('Neighborhood alerts saved');
  await page.reload();
  await visible('Neighborhood alerts · On');
  assert.equal(await page.getByLabel('Alert radius').inputValue(), '500');
  assert.deepEqual((await (await request(neighbor,alertsUrl)).json()).alert,prefs);
  assert.equal((await (await request(owner,alertsUrl)).json()).alert,null);
  await mobile();
  page = ownerPage;
  const job = await report(false, 'Municipal test road');
  page = neighborPage;
  await page.getByRole('button',{name:'Notifications, 1 unread'}).click({timeout:26000});
  await page.getByText('New nearby report · ' + job.reference_code).click();
  await visible(job.title);
  await go('/profile');
  await submit('/community/alerts', () => click('Turn off alerts'));
  await visible('Alerts disabled and location deleted');
  assert.equal((await (await request(neighbor,alertsUrl)).json()).alert,null);
  console.log('Passed alert validation, location consent, persistence, isolation, inbox delivery and opt-out');
  const ops = api + '/operations';
  const ticket = ops + '/' + job.id;
  const openJob = async () => {
    await go('/operations');
    await page.getByText(job.title, { exact: true }).click();
  };
  assert.equal((await request(owner, ops)).status, 403);
  page = adminPage;
  const metrics = ops + '/performance';
  assert.equal((await request(owner, metrics)).status, 403);
  assert.equal((await request(supervisor, metrics + '?days=-1')).status, 400);
  const performanceRows = async () => (await (await request(supervisor, metrics)).json()).rows;
  assert.deepEqual(await performanceRows(), []);
  await openJob();
  await page.locator('summary').click();
  await page.getByLabel('Worker email').fill(email);
  await submit('/operations/staff', () => click('Save worker'));
  await visible('Staff updated');
  await mobile();
  await page.getByLabel('Field worker').selectOption(worker.id);
  await page.getByLabel('Resolution deadline (local time)').fill((new Date(Date.now()+604800000)).toISOString().slice(0,16));
  await submit('/assign', () => click('Assign job'));
  await visible('Assignment saved');
  const manualReview = await request(supervisor, api + '/admin/reports/' + job.id + '/status', 'PATCH',
    { status: 'Resolved', note: 'Attempt to skip worker review' });
  assert.equal(manualReview.status, 409);
  const otherStaff = { email: neighbor.user.email, department: 'Water supply' };
  assert.equal((await request(supervisor, ops + '/staff', 'PUT', otherStaff)).status, 200);
  assert.deepEqual((await (await request(neighbor, ops)).json()).reports, []);
  const current = checked(await db.from('work_orders').select('updated_at').eq('report_id', job.id).single());
  assert.equal((await request(neighbor, ticket + '/start', 'POST', { version: current.updated_at })).status, 403);
  assert.equal((await request(supervisor, ops + '/staff', 'PUT', { ...otherStaff, department: null })).status, 200);
  assert.equal((await request(neighbor, ops)).status, 403);
  assert.equal((await request(supervisor, ops + '/staff', 'PUT', { email, department: null })).status, 409);
  for (const minutes of [1, 2, 1500, 1501]) {
    checked(await db.from('work_orders').update({ due_at: new Date(Date.now()-minutes*60000).toISOString() }).eq('report_id', job.id));
    await openJob();
    await visible(minutes > 1440 ? 'Escalated · 24h overdue' : 'Overdue ·');
  }
  for (const status of ['Overdue','Escalated · 24h overdue']) {
    const alerts = checked(await db.from('report_notifications').select('user_id').eq('report_id',job.id).eq('status',status));
    assert.deepEqual(alerts.map(a => a.user_id).sort(), [worker.id,user.id].sort());
  }
  console.log('Passed dispatch, staff protection and deadline escalation');
  assert.equal((await performanceRows())[0].overdue, 1);
  const workerPage = await browser.newPage(browserOptions);
  page = workerPage;
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  const field = await auth(email);
  assert.equal((await request(field, api + '/admin/reports')).status, 403);
  await openJob();
  await submit('/start', () => click('Start work'));
  await visible('Work started');
  await mobile();
  const versionOf = async () => checked(await db.from('work_orders').select('updated_at').eq('report_id',job.id).single()).updated_at;
  assert.equal((await request(field, ticket + '/finish', 'POST', {version: await versionOf(), note:'No photo'})).status, 400);
  async function finishJob() {
    await page.getByLabel('Completion photo', {exact:true}).setInputFiles({name:'proof.png',mimeType:'image/png',buffer:repaired});
    await page.getByLabel('Work completed').fill('Patched road surface');
    await submit('/finish', () => click('Send for confirmation'));
    await visible('Repair sent to the reporter');
    page = ownerPage;
    await go('/dashboard');
    await page.getByText(job.title,{exact:true}).first().click();
    await visible('Confirm repair');
    await page.getByAltText('After repair').first().evaluate(img => img.decode());
  }
  await finishJob();
  assert.equal((await request(field, metrics)).status, 403);
  const [pending] = await performanceRows();
  assert.equal(pending.awaiting, 1);
  assert.equal(pending.overdue, 0);
  const version = await versionOf();
  assert.equal((await request(neighbor,ticket+'/confirm','POST',{version})).status,403);
  await page.getByLabel('Reason for further work').fill('Edge still damaged');
  await submit('/return', () => click('Request further work'));
  assert.equal((await fetch(api+'/reports/'+job.id+'/photos/after')).status,404);
  page = workerPage;
  await openJob();
  await visible('Edge still damaged');
  await finishJob();
  assert.equal((await request(owner,ticket+'/confirm','POST',{version})).status,409);
  await submit('/confirm', () => click('Confirm repair'));
  assert.equal(checked(await db.from('work_orders').select('stage').eq('report_id',job.id).single()).stage,'Closed');
  assert.deepEqual((await (await request(field,ops)).json()).reports,[]);
  assert.deepEqual(checked(await db.from('report_status_history').select('status').eq('report_id',job.id).order('created_at')).map(e=>e.status),
    ['Submitted','Under Review','In Progress','Awaiting Confirmation','In Progress','Awaiting Confirmation','Resolved']);
  console.log('Passed worker proof, reporter rejection, resubmission, stale confirmation protection and closure');
  assert.equal((await request(owner, api + '/community/' + job.id + '/feedback', 'PUT', { rating: 5 })).status, 200);
  const [summary] = await performanceRows();
  assert.equal(summary.closed, 1);
  assert.equal(summary.on_time, 0);
  assert.equal(summary.avg_rating, 5);
  page = adminPage;
  await go('/operations');
  await click('Department performance');
  await visible('0% on time');
  await mobile();
  await page.getByLabel('Closure period').selectOption('7');
  const [download] = await Promise.all([page.waitForEvent('download'), click('Export CSV')]);
  const csv = readFileSync(await download.path(), 'utf8');
  assert.match(csv, /Road maintenance,7,0,0,0,1,0,/);
  assert(!csv.includes(worker.id) && !csv.includes(email));
  checked(await db.from('work_orders').update({updated_at:new Date(Date.now()-9*86400000).toISOString()}).eq('report_id',job.id));
  await submit('/performance?days=7', () => click('Refresh jobs'));
  await visible('No dispatched jobs');
  await page.getByLabel('Closure period').selectOption('30');
  await visible('0% on time');
  console.log('Passed performance access, deadline metrics, ratings, periods and CSV export');
  page = ownerPage;
  await go('/profile');
  await visible('3 of 5 badges earned');
  await mobile();
  const totals = { ...empty, reports: 2, resolved: 2, rated: 2, supporters: 1 };
  assert.deepEqual(await impact(owner), totals);
  assert.deepEqual(await impact(neighbor), { ...empty, supported: 1 });
  const spoof = await request(neighbor, impactUrl + '?user_id=' + owner.user.id);
  assert.deepEqual(await spoof.json(), { ...empty, supported: 1 });
  await request(owner, community + '/feedback', 'PUT', {rating: 5});
  assert.deepEqual(await impact(owner), totals);
  await request(neighbor, community + '/vote', 'PUT', {voted: false});
  assert.deepEqual(await impact(neighbor), empty);
  await submit('/community/impact', () => click('Refresh impact'));
  await visible('2 of 5 badges earned');
  page = neighborPage;
  await go('/profile');
  await visible('0 of 5 badges earned');
  console.log('Passed private impact totals, badge changes, duplicate exclusion and account isolation');
  page = ownerPage;
  await go('/report');
  await page.setInputFiles('#issue-photo-input', {
    name: 'offline-road.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  });
  await page.fill('#report-title', 'Offline road');
  await page.selectOption('#report-category', 'Pothole');
  await click('Use My Current Location');
  await visible('Clear Pin');
  await page.context().setOffline(true);
  await visible('Offline. Save your draft');
  await page.fill('#report-description', 'Road surface has a deep hole');
  await page.fill('#report-location-label', 'Test market');
  await click('Save draft');
  await visible('Draft saved locally');
  assert(await page.getByRole('button',{name:'Submit Civic Report'}).isDisabled());
  await page.fill('#report-title', 'Updated offline road');
  await click('Update draft');
  await visible('Updated offline road');
  await page.context().setOffline(false);
  await logout();
  await auth(admin);
  await go('/report');
  await page.locator('#report-title').waitFor();
  await click('Save draft');
  await visible('Untitled');
  page.once('dialog', dialog => dialog.accept());
  await click('Delete draft');
  await visible('Save draft');
  await logout();
  await auth(citizen);
  await go('/report');
  await click('Restore draft');
  await visible('offline-road.png');
  await visible('Clear Pin');
  assert.equal(await page.inputValue('#report-title'), 'Updated offline road');
  assert.equal(await page.inputValue('#report-description'), 'Road surface has a deep hole');
  assert.equal(await page.inputValue('#report-location-label'), 'Test market');
  await mobile();
  const intercept = async route => route.fulfill({status:503,json:{error:{message:'Simulated outage'}}});
  await page.route(api + '/reports', intercept);
  await click('Submit Civic Report');
  await visible('Simulated outage');
  await page.unroute(api + '/reports', intercept);
  await page.reload();
  await click('Restore draft');
  const recovered = await submit('/api/reports', () => click('Submit Civic Report'));
  assert.equal(recovered.report.title, 'Updated offline road');
  assert.equal(recovered.report.latitude, 19.076);
  assert(Buffer.from(await (await fetch(recovered.report.image_url)).arrayBuffer()).equals(Buffer.from(png,'base64')));
  await go('/report');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Save draft' && !b.disabled));
  assert.equal(await page.getByText('Restore draft').count(), 0);
  console.log('Passed offline save, update, account isolation, deletion, failed send, recovery and cleanup');
  const publicStats = api + '/reports/transparency';
  assert.equal((await fetch(publicStats + '?days=-7')).status, 400);
  const stats = await (await fetch(publicStats)).json();
  assert.equal(stats.rows.reduce((n,r) => n+r.total, 0), 17);
  for (const row of stats.rows) {
    assert.deepEqual(Object.keys(row).sort(), ['category','department','status','total']);
    assert.notEqual(row.status, 'Rejected');
  }
  assert(stats.rows.some(r => r.department === 'Road maintenance' && r.total === 1));
  checked(await db.from('reports').update({created_at:new Date(Date.now()-10*86400000).toISOString()})
    .eq('id', recovered.report.id));
  page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await go('/');
  await page.getByRole('link',{name:'See citywide progress'}).click();
  await visible('16 of 17 resolved');
  await page.getByLabel('Issue category').selectOption('Pothole');
  await visible('2 of 3 resolved');
  await mobile();
  await page.getByLabel('Submission period').selectOption('7');
  await visible('2 of 2 resolved');
  await page.getByLabel('Issue category').selectOption('Water Leakage');
  await visible('No matching reports');
  await page.getByLabel('Issue category').selectOption('Pothole');
  await page.getByLabel('Submission period').selectOption('0');
  await visible('2 of 3 resolved');
  await submit('/transparency?days=0', () => click('Refresh statistics'));
  console.log('Passed signed-out transparency counts, privacy, time windows, categories and empty results');
  assert.deepEqual(errors, []);
  console.log('Passed duplicate detection, admin review, public map and status history');
} finally {
  const { releaseDetectors } = await import('../src/services/detection.js');
  await releaseDetectors();
  await browser?.close();
  if (vite?.close) await vite.close();
  else vite?.httpServer.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
  server.close();
  const bucket = db.storage.from('issue-photos');
  for (const id of users) {
    const files = checked(await bucket.list(id));
    if (files.length) checked(await bucket.remove(files.map(f => id + '/' + f.name)));
    checked(await db.auth.admin.deleteUser(id));
  }
  if (users.size) {
    const ids = [...users];
    assert.deepEqual(checked(await db.from('profiles').select('id').in('id', ids)), []);
    assert.deepEqual(checked(await db.from('reports').select('id').in('user_id', ids)), []);
  }
  console.log('Removed test accounts and photos');
}
