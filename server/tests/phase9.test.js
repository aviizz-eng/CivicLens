import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { generateComplaintDraft } from '../src/services/aiService.js';
import { estimateInspection } from '../src/services/intelligenceService.js';
import { blurRegions } from '../src/services/visionReview.js';

test('wrong script falls back to a localized template preserving input', async () => {
  const result = await generateComplaintDraft({ language: 'Hindi', title: 'Road', description: 'Test damage' },
    { fetchImpl: async () => ({ ok: true, json: async () => ({ message: { content: 'Incorrect language in a very long model response.' } }) }) });
  assert.equal(result.source, 'template_fallback');
  assert.match(result.complaintText, /विषय — Road/);
});

test('inspection estimate excludes duplicates and requires enough history', () => {
  const rows = [1,11,21,31].map(day => ({ created_at: new Date(Date.UTC(2026,0,day)).toISOString() }));
  assert.equal(estimateInspection(rows), '2026-02-10T00:00:00.000Z');
  rows[1].duplicate_of_id = 'original';
  assert.equal(estimateInspection(rows), null);
});

test('blur maps a padded square detection back onto a landscape image', async () => {
  const image = await sharp({create:{width:672,height:336,channels:3,background:'white'}})
    .composite([{input:Buffer.from('<svg width="4" height="30"><rect width="4" height="30" fill="black"/></svg>'), left:334,top:153}]).png().toBuffer();
  const output = await blurRegions(image, [[300,300,372,372]]);
  const pixels = await sharp(output).greyscale().raw().toBuffer();
  assert(pixels[168*672+335] > 100);
});

import { hindiDraft } from '../src/services/hindi.js';
import { detect, releaseDetectors } from '../src/services/detection.js';

test('Hindi civic terms preserve facts, numbers and exact landmark', async () => {
  const cases = [
    ['There is a large pothole near the school.', 'स्कूल के पास सड़क पर एक बड़ा गड्ढा है।'],
    ['A deep pothole has formed near the bus stop.', 'बस स्टॉप के पास सड़क पर एक गहरा गड्ढा है।'],
    ['Garbage has not been collected for 3 days.', '3 दिनों से कूड़ा नहीं उठाया गया है।'],
    ['The streetlight is not working near the post office.', 'डाकघर के पास स्ट्रीट लाइट काम नहीं कर रही है।'],
    ['Water is leaking from a broken pipe near the market.', 'बाज़ार के पास टूटे हुए पाइप से पानी रिस रहा है।'],
    ['सड़क पर पानी भरा हुआ है।', 'सड़क पर पानी भरा हुआ है।'],
  ];
  for (const [description, expected] of cases) {
    const draft = await hindiDraft({ category:'Other', severity:'High', description, location_label:'Gate 17', latitude:0, longitude:78.1 }, () => { throw Error(); });
    assert.equal(draft.source, 'hindi');
    assert(draft.complaintText.includes(expected));
    assert.match(draft.complaintText, /Gate 17/);
    assert.match(draft.complaintText, /0, 78.1/);
  }
});

test('rejects incorrect meaning or missing numbers even in Devanagari', async () => {
  for (const [description, wrong] of [['Pothole under a tree', 'पेड़ के नीचे शौचालय है'],['Road blocked for 12 days', 'सड़क बंद है']]) {
    const draft = await hindiDraft({ category:'Other', severity:'High', description }, async () => wrong);
    assert.equal(draft.source,'hindi_original');
    assert(draft.complaintText.includes(description));
    assert(!draft.complaintText.includes(wrong));
  }
});

test('detectors do not mask blank frames', async t => {
  t.after(releaseDetectors);
  const image = await sharp({create:{width:540,height:720,channels:3,background:'#777'}}).png().toBuffer();
  assert.deepEqual(await detect(image), []);
});
