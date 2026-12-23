// Small validation helpers. Every write route uses them, so bad data
// is rejected with a clear 400 instead of reaching the database.

const LANGS = ['en', 'fr', 'de'];

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// A translated text field: { en: "...", fr: "...", de: "..." }.
// English is required; fr/de fall back to English when left empty,
// so a half-translated record can never render blank.
function i18nText(value, field, errors, { required = true, max = 4000 } = {}) {
  if (!isPlainObject(value)) {
    if (required) errors.push(`${field} must be an object with en/fr/de text`);
    return required ? null : { en: '', fr: '', de: '' };
  }
  const out = {};
  for (const lang of LANGS) {
    const v = value[lang];
    if (v !== undefined && typeof v !== 'string') {
      errors.push(`${field}.${lang} must be text`);
      return null;
    }
    out[lang] = (v || '').trim();
    if (out[lang].length > max) {
      errors.push(`${field}.${lang} is too long (max ${max} characters)`);
      return null;
    }
  }
  if (required && !out.en) {
    errors.push(`${field}.en is required`);
    return null;
  }
  if (!out.fr) out.fr = out.en;
  if (!out.de) out.de = out.en;
  return out;
}

// A translated list field: { en: ["..."], fr: [...], de: [...] }.
function i18nList(value, field, errors) {
  if (value === undefined || value === null) {
    return { en: [], fr: [], de: [] };
  }
  if (!isPlainObject(value)) {
    errors.push(`${field} must be an object with en/fr/de lists`);
    return null;
  }
  const out = {};
  for (const lang of LANGS) {
    const v = value[lang] === undefined ? [] : value[lang];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
      errors.push(`${field}.${lang} must be a list of text lines`);
      return null;
    }
    out[lang] = v
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (out[lang].some((x) => x.length > 500)) {
      errors.push(`${field}.${lang} lines are too long (max 500 characters)`);
      return null;
    }
  }
  if (out.fr.length === 0) out.fr = out.en;
  if (out.de.length === 0) out.de = out.en;
  return out;
}

function text(value, field, errors, { required = true, max = 500 } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') {
    errors.push(`${field} must be text`);
    return null;
  }
  const v = value.trim();
  if (required && !v) {
    errors.push(`${field} is required`);
    return null;
  }
  if (v.length > max) {
    errors.push(`${field} is too long (max ${max} characters)`);
    return null;
  }
  return v;
}

function url(value, field, errors, { required = true } = {}) {
  const v = text(value, field, errors, { required, max: 500 });
  if (v === null) return null;
  if (!v) return v;
  // Only http(s) or site-relative paths. This blocks javascript: URLs.
  if (!/^https?:\/\/[^\s]+$/.test(v) && !/^\/[^\s]*$/.test(v)) {
    errors.push(`${field} must be a full http(s) URL or a path starting with /`);
    return null;
  }
  return v;
}

function email(value, field, errors) {
  const v = text(value, field, errors, { max: 200 });
  if (v === null) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    errors.push(`${field} must be a valid email address`);
    return null;
  }
  return v.toLowerCase();
}

function stringList(value, field, errors) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) {
    errors.push(`${field} must be a list of text values`);
    return null;
  }
  const out = value
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 20);
  if (out.some((x) => x.length > 80)) {
    errors.push(`${field} values are too long (max 80 characters)`);
    return null;
  }
  return out;
}

function sortOrder(value, errors) {
  if (value === undefined || value === null || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < -1000 || n > 1000) {
    errors.push('sort must be a whole number');
    return null;
  }
  return n;
}

// Validate an uploaded file sent as a base64 data URI.
// Checks the declared type, the real file signature and the size cap,
// so a renamed executable cannot pass as an image or a PDF.
function dataUriFile(value, field, errors, { kinds, maxBytes }) {
  if (typeof value !== 'string' || !value.startsWith('data:')) {
    errors.push(`${field} must be an uploaded file`);
    return null;
  }
  const match = value.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    errors.push(`${field} is not a valid file upload`);
    return null;
  }
  const [, mime, base64] = match;
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length === 0 || bytes.length > maxBytes) {
    errors.push(`${field} must be between 1 byte and ${Math.round(maxBytes / 1024)} KB`);
    return null;
  }
  const signatures = {
    'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
    'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
    'image/webp': (b) =>
      b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
    'application/pdf': (b) => b.toString('ascii', 0, 4) === '%PDF',
  };
  if (!kinds.includes(mime) || !signatures[mime] || !signatures[mime](bytes)) {
    errors.push(`${field} must be a real ${kinds.join(' or ')} file`);
    return null;
  }
  return { mime, bytes, dataUri: value };
}

// Accent preset ids — keep in sync with src/lib/accents.ts. Only
// curated, contrast-checked presets are accepted, never free colours.
const ACCENT_IDS = ['navy-amber', 'green-emerald', 'teal-cyan', 'violet', 'burgundy-rose'];
function accentPreset(value, field, errors) {
  if (value === undefined || value === null || value === '') return 'navy-amber';
  if (!ACCENT_IDS.includes(value)) {
    errors.push(`${field} must be one of: ${ACCENT_IDS.join(', ')}`);
    return null;
  }
  return value;
}

module.exports = {
  LANGS,
  ACCENT_IDS,
  isPlainObject,
  i18nText,
  i18nList,
  text,
  url,
  email,
  stringList,
  sortOrder,
  dataUriFile,
  accentPreset,
};
