// Auto-translation for the admin dashboard.
//
// Fallback chain: MyMemory first (free, no key; TRANSLATE_EMAIL
// raises its daily quota), and on quota/failure DeepL automatically
// takes over when DEEPL_API_KEY is set. Set TRANSLATE_PROVIDER=deepl
// to flip the order (DeepL primary, MyMemory backup). The DeepL key
// stays on the server and is never sent to the browser.
//
// Glossary terms (names, places, technologies) are swapped for neutral
// placeholders before sending and restored afterwards, so a translator
// cannot mangle "Sayara" or "Node.js".

const GLOSSARY = [
  'TRAVAUX DIVERS MZAOUROU',
  'Adnane Mouloudi',
  'ProgrammingAdvices',
  'OFPPT-ISTA',
  'Node.js',
  'CodeAlpha',
  'Web4jobs',
  'LinkedIn',
  'GitHub',
  'MongoDB',
  'Laravel',
  'Express',
  'Tinghir',
  'Sayara',
  'INJAZ',
  'React',
  'MySQL',
  'Qwasar',
  'Vera',
  'PHP',
  'DTS',
  'IBM',
];

const LANGS = ['en', 'fr', 'de'];

class TranslateError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function placeholder(i) {
  return `XQZ${i}ZQX`;
}

function protectTerms(text) {
  const found = [];
  let out = text;
  for (const term of GLOSSARY) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu');
    out = out.replace(re, (match) => {
      const token = placeholder(found.length);
      found.push(match);
      return token;
    });
  }
  return { text: out, found };
}

function restoreTerms(text, found) {
  let out = text;
  found.forEach((term, i) => {
    // Tolerate spaces/case a translator may have introduced.
    const re = new RegExp(`XQZ\\s*${i}\\s*ZQX`, 'gi');
    out = out.replace(re, term);
  });
  return out;
}

// Split long text into chunks a translation API accepts, preferring
// paragraph, then sentence, then word boundaries. Joining the chunks
// with the recorded separators rebuilds the original layout.
function chunkText(text, maxLen) {
  if (text.length <= maxLen) return [{ text, sepAfter: '' }];
  const chunks = [];
  let rest = text;
  while (rest.length > maxLen) {
    const window = rest.slice(0, maxLen);
    let cut = window.lastIndexOf('\n\n');
    let sepLen = 2;
    if (cut < maxLen * 0.4) {
      cut = window.lastIndexOf('\n');
      sepLen = 1;
    }
    if (cut < maxLen * 0.4) {
      const sentence = Math.max(
        window.lastIndexOf('. '),
        window.lastIndexOf('! '),
        window.lastIndexOf('? ')
      );
      if (sentence >= maxLen * 0.4) {
        cut = sentence + 1;
        sepLen = 1;
      }
    }
    if (cut < maxLen * 0.4) {
      cut = window.lastIndexOf(' ');
      sepLen = 1;
    }
    if (cut <= 0) {
      cut = maxLen;
      sepLen = 0;
    }
    chunks.push({ text: rest.slice(0, cut), sepAfter: rest.slice(cut, cut + sepLen) });
    rest = rest.slice(cut + sepLen);
  }
  if (rest) chunks.push({ text: rest, sepAfter: '' });
  return chunks;
}

async function fetchJson(fetchImpl, url, options) {
  let res;
  try {
    res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(20000) });
  } catch {
    throw new TranslateError(
      'Translation service could not be reached. Your fields were not changed — try again in a moment.'
    );
  }
  const data = await res.json().catch(() => null);
  return { res, data };
}

async function translateChunkMyMemory(chunk, source, target, { fetchImpl, email }) {
  const params = new URLSearchParams({ q: chunk, langpair: `${source}|${target}` });
  if (email) params.set('de', email);
  const { res, data } = await fetchJson(
    fetchImpl,
    `https://api.mymemory.translated.net/get?${params}`
  );
  const translated = data?.responseData?.translatedText;
  const status = Number(data?.responseStatus ?? res.status);
  const quotaHit =
    status === 403 ||
    status === 429 ||
    (typeof translated === 'string' &&
      /USED ALL AVAILABLE FREE TRANSLATIONS|QUERY LENGTH LIMIT/i.test(translated));
  if (quotaHit) {
    throw new TranslateError(
      'Free translation quota reached for today. Your fields were not changed. ' +
        'Set TRANSLATE_EMAIL for a higher quota, add a DEEPL_API_KEY, or translate manually.',
      429
    );
  }
  if (!res.ok || status !== 200 || typeof translated !== 'string' || !translated) {
    throw new TranslateError(
      'Translation failed. Your fields were not changed — try again in a moment.'
    );
  }
  return translated;
}

async function translateChunkDeepL(chunk, source, target, { fetchImpl, apiKey }) {
  // Free keys end with ":fx" and use the api-free host.
  const host = apiKey.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
  const { res, data } = await fetchJson(fetchImpl, `https://${host}/v2/translate`, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: [chunk],
      source_lang: source.toUpperCase(),
      target_lang: target.toUpperCase(),
    }),
  });
  if (res.status === 456 || res.status === 429) {
    throw new TranslateError('DeepL quota reached. Your fields were not changed.', 429);
  }
  const translated = data?.translations?.[0]?.text;
  if (!res.ok || typeof translated !== 'string' || !translated) {
    throw new TranslateError(
      'Translation failed. Your fields were not changed — try again in a moment.'
    );
  }
  return translated;
}

async function translateText(text, source, target, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const apiKey = options.deeplApiKey || '';
  const email = options.translateEmail || '';
  const provider = options.provider || 'mymemory';
  const maxLen = provider === 'deepl' ? 4000 : 450; // MyMemory caps queries at 500 chars
  const { text: protectedText, found } = protectTerms(text);
  const parts = [];
  for (const chunk of chunkText(protectedText, maxLen)) {
    if (!chunk.text.trim()) {
      parts.push(chunk.text + chunk.sepAfter);
      continue;
    }
    const translated =
      provider === 'deepl'
        ? await translateChunkDeepL(chunk.text, source, target, { fetchImpl, apiKey })
        : await translateChunkMyMemory(chunk.text, source, target, { fetchImpl, email });
    parts.push(translated + chunk.sepAfter);
  }
  return restoreTerms(parts.join(''), found);
}

// Ordered provider chain. DeepL only joins the chain when a key is
// configured; TRANSLATE_PROVIDER=deepl makes it primary.
function providerOrder(options = {}) {
  const hasDeepL = Boolean(options.deeplApiKey);
  const primary =
    String(options.translateProvider || '').toLowerCase() === 'deepl' ? 'deepl' : 'mymemory';
  const order = primary === 'deepl' ? ['deepl', 'mymemory'] : ['mymemory', 'deepl'];
  return order.filter((name) => name !== 'deepl' || hasDeepL);
}

async function translateFieldsWith(provider, fields, source, targets, options) {
  const translations = {};
  for (const target of targets) {
    translations[target] = {};
    for (const [key, text] of Object.entries(fields)) {
      translations[target][key] = text.trim()
        ? await translateText(text, source, target, { ...options, provider })
        : '';
    }
  }
  return translations;
}

// fields: { key: sourceText } -> { targetLang: { key: translatedText } }
// Sequential on purpose: free quotas dislike parallel bursts. The whole
// batch runs on one provider; if it fails (quota or outage) the next
// provider retries the whole batch, so a result is never half from one
// service and half from another, and total failure changes no field.
async function translateFields(fields, source, targets, options = {}) {
  const order = providerOrder(options);
  let lastError = null;
  for (let i = 0; i < order.length; i++) {
    try {
      const translations = await translateFieldsWith(order[i], fields, source, targets, options);
      return { translations, provider: order[i], fallback: i > 0 };
    } catch (err) {
      lastError = err;
    }
  }
  if (order.length > 1 && lastError instanceof TranslateError) {
    throw new TranslateError(
      'Both translation services failed (quota or outage). Your fields were not changed — ' +
        'try again later or translate manually.',
      lastError.status
    );
  }
  throw lastError;
}

module.exports = {
  GLOSSARY,
  LANGS,
  TranslateError,
  protectTerms,
  restoreTerms,
  chunkText,
  translateText,
  translateFields,
  providerOrder,
};
