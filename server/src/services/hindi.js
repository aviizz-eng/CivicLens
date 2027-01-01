const issues = {
  Pothole: 'सड़क पर गड्ढा',
  'Damaged Road': 'क्षतिग्रस्त सड़क',
  'Water Leakage': 'पानी का रिसाव',
  'Broken Streetlight': 'खराब स्ट्रीट लाइट',
  'Garbage Accumulation': 'कूड़े का ढेर',
  'Overflowing Drain': 'नाली से पानी का बहकर बाहर आना',
  Other: 'स्थानीय नागरिक समस्या',
};
const severity = { Low: 'कम', Medium: 'मध्यम', High: 'उच्च', Critical: 'अत्यंत गंभीर' };
const places = {
  school: 'स्कूल', market: 'बाज़ार', hospital: 'अस्पताल', 'bus stop': 'बस स्टॉप',
  'post office': 'डाकघर', park: 'पार्क', 'main gate': 'मुख्य द्वार', bridge: 'पुल',
};

// Translate common observations without guessing details from the category.
function observation(text) {
  const parts = text.trim().toLowerCase().replace(/[.!]$/, '').split(/ near (?:the |a )?/);
  if (parts.length > 2 || (parts.length === 2 && !Object.hasOwn(places, parts[1]))) return null;
  const prefix = parts.length === 2 ? places[parts[1]] + ' के पास ' : '';
  const phrase = parts[0].replace(/^(?:there is |there's )?(?:a |the )?/, '');
  const hole = phrase.match(/^(?:(large|big|deep|small|huge) )?pothole(?: has formed)?(?: (?:on|in) the road)?$/);
  if (hole) {
    const size = { large:'बड़ा ', big:'बड़ा ', deep:'गहरा ', small:'छोटा ', huge:'बहुत बड़ा ' };
    return prefix + 'सड़क पर एक ' + (size[hole[1]] || '') + 'गड्ढा है।';
  }
  const waste = phrase.match(/^(?:garbage|trash|waste) has not been collected for (\d+) days$/);
  if (waste) return prefix + waste[1] + ' दिनों से कूड़ा नहीं उठाया गया है।';
  if (/^road is damaged and needs urgent repairs$/.test(phrase)) return prefix + 'सड़क क्षतिग्रस्त है और इसकी तत्काल मरम्मत की आवश्यकता है।';
  if (/^street ?light (?:is broken|is not working|does not work)$/.test(phrase)) return prefix + 'स्ट्रीट लाइट काम नहीं कर रही है।';
  if (/^water is leaking from a (?:broken|damaged) pipe$/.test(phrase)) return prefix + 'टूटे हुए पाइप से पानी रिस रहा है।';
  if (/^drain is overflowing$/.test(phrase)) return prefix + 'नाली का पानी बाहर बह रहा है।';
  return null;
}

let translator;
async function translate(text) {
  // Report text stays on this server. Only model weights are downloaded.
  translator ??= import('@huggingface/transformers').then(({ pipeline }) =>
    pipeline('translation', 'Xenova/opus-mt-en-hi', { dtype: 'q8' }));
  const run = await translator;
  const [result] = await run(text.replace(/\bpotholes?\b/gi, 'pit'), { max_new_tokens: 100 });
  return result.translation_text;
}

function acceptable(source, output) {
  const numbers = s => JSON.stringify(s.match(/\d+(?:\.\d+)?/g) || []);
  if (!/[अ-ह]/.test(output) || /[A-Za-z\u0980-\u0dff]/.test(output) || numbers(source) !== numbers(output)) return false;
  if (output.length > source.length * 2.1 || output.length < source.length * .45) return false;
  if (/[।!?]|\.(?!\d)/.test(output.replace(/[।.!?]+$/, ''))) return false;
  if (/\b(garbage|trash|waste)\b/i.test(source) && !/कूड़|कचर|अपशिष्ट/.test(output)) return false;
  if (/\bpotholes?\b/i.test(source) && !/गड्ढ/.test(output)) return false;
  if (/\b(?:not|never|no)\b/i.test(source) && !/नहीं|नही|बंद/.test(output)) return false;
  return true;
}

export async function hindiDraft(input, translateText = translate) {
  const lines = ['विषय — ' + issues[input.category], 'महोदय/महोदया,'];
  if (input.location_label) lines.push('स्थान — ' + input.location_label);
  if ([input.latitude,input.longitude].every(Number.isFinite)) lines.push('निर्देशांक — ' + input.latitude + ', ' + input.longitude);
  lines.push('गंभीरता — ' + severity[input.severity]);
  let fallback = false;
  const chunks = input.description.trim().split(/(?<=[.!?।])\s+/);
  const details = [];
  for (const raw of chunks) {
    if (/[ऀ-ॿ]/.test(raw) && !/[a-z]/i.test(raw)) { details.push(raw); continue; }
    let result = observation(raw);
    if (!result && chunks.length <= 6 && raw.length <= 350 && !/[^\x00-\x7F]/.test(raw)) {
      try {
        const text = (await translateText(raw)).trim();
        if (acceptable(raw, text)) result = text.replace(/\s*[.।]?$/, '।');
      } catch { /* Preserve the original below. */ }
    }
    if (!result) fallback = true;
    details.push(result || 'मूल विवरण — ' + raw);
  }
  lines.push(details.join(' '), 'कृपया स्थल का निरीक्षण कर समस्या का शीघ्र समाधान करें और मुझे कार्रवाई की जानकारी दें।', 'धन्यवाद।');
  return { complaintText: lines.join('\n\n'), source: fallback ? 'hindi_original' : 'hindi', model: null };
}
