import Logo from './Logo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdminMessage, Content, Lang } from '../types';
import { LANGS } from '../types';
import { uiText, type UiText } from '../i18n';
import { api, apiSend } from '../lib/api';
import { normalizeContent, fallbackContent } from '../lib/content';
import { SkillIcon } from './icons';
import { resolveSkillIconSlug } from '../lib/skillIcons';
import { ACCENT_PRESETS, applyAccent } from '../lib/accents';
import { fileToImageDataUri } from '../lib/imageUpload';

// The real admin dashboard. Sign-in is checked by the server
// (JWT httpOnly cookie); every save goes to PostgreSQL through the
// API, so edits appear for every visitor, from any device.

type Tab =
  | 'overview'
  | 'projects'
  | 'experience'
  | 'skills'
  | 'certifications'
  | 'profile'
  | 'messages'
  | 'password';

const inputClass =
  'min-h-11 w-full min-w-0 max-w-full rounded-lg border border-border bg-bg px-3 py-2 text-text transition-colors focus:border-accent';
type Notify = (message: string, kind?: 'success' | 'error') => void;
const btnClass =
  'flex min-h-11 max-w-full items-center justify-center rounded-lg bg-accent px-4 text-center font-semibold text-accent-ink disabled:opacity-60';
const ghostBtn =
  'flex min-h-11 max-w-full items-center justify-center rounded-lg border border-border px-3 text-center font-semibold';

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}

// Live logo preview for the skills editor: each typed skill name
// resolves to its brand logo automatically (same component as the
// public site). Names with no logo are listed in a note.
function SkillItemsPreview({ items, t }: { items: string[]; t: UiText }) {
  const [status, setStatus] = useState<Record<string, 'ok' | 'missing'>>({});
  const names = items.map((s) => s.trim()).filter(Boolean);
  if (!names.length) return null;
  const missing = names.filter((n) => resolveSkillIconSlug(n) === null || status[n] === 'missing');
  return (
    <div className="mt-2" data-skill-preview>
      <p className="mb-1.5 text-sm text-muted">{t.adminSkillIconAuto}</p>
      <ul className="flex flex-wrap gap-1.5">
        {names.map((name) => (
          <li
            key={name}
            className="flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-sm font-semibold"
          >
            <span className="grid h-6 w-6 place-items-center text-accent-text">
              <SkillIcon
                name={name}
                className="h-5 w-5"
                onIconStatus={(n, s) =>
                  setStatus((prev) => (prev[n] === s ? prev : { ...prev, [n]: s }))
                }
              />
            </span>
            {name}
          </li>
        ))}
      </ul>
      {missing.length > 0 && (
        <p role="status" className="mt-1.5 text-sm text-muted">
          {t.adminSkillIconMissing.replace('{names}', missing.join(', '))}
        </p>
      )}
    </div>
  );
}

// Ask the server to translate texts from one language into the other
// two. Returns { fr: {key: text}, de: {key: text} } (for source 'en').
// Throws with a clear message on failure; callers then change nothing.
interface TranslateResult {
  translations: Partial<Record<Lang, Record<string, string>>>;
  provider: string;
  fallback: boolean;
}

async function requestTranslations(
  fields: Record<string, string>,
  source: Lang
): Promise<TranslateResult> {
  const targets = LANGS.filter((l) => l !== source);
  return apiSend<TranslateResult>('/api/admin/translate', 'POST', { source, targets, fields });
}

function providerNote(t: UiText, result: TranslateResult): string {
  const name = result.provider === 'deepl' ? 'DeepL' : 'MyMemory';
  return (
    t.adminTranslatedVia.replace('{provider}', name) + (result.fallback ? t.adminFallbackNote : '')
  );
}

function langName(t: UiText, l: Lang): string {
  return l === 'en' ? t.langEn : l === 'fr' ? t.langFr : t.langDe;
}

// Three inputs side by side: English, French, German, with a
// "Translate from …" button that fills the other two languages.
// It never saves: filled fields are marked "auto — review" until
// edited by hand, and the admin presses Save when satisfied.
function I18nField({
  label,
  value,
  onChange,
  t,
  textarea,
  autoLangs,
  onAutoClear,
}: {
  label: string;
  value: Record<Lang, string>;
  onChange: (v: Record<Lang, string>) => void;
  t: UiText;
  textarea?: boolean;
  autoLangs?: Lang[];
  onAutoClear?: (l: Lang) => void;
}) {
  const [source, setSource] = useState<Lang>('en');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [auto, setAuto] = useState<Lang[]>([]);
  const marked = new Set<Lang>([...auto, ...(autoLangs || [])]);

  async function translate() {
    setNote('');
    setError('');
    if (!(value[source] || '').trim()) {
      setError(t.adminTranslateEmpty);
      return;
    }
    const targets = LANGS.filter((l) => l !== source);
    if (targets.some((l) => (value[l] || '').trim()) && !window.confirm(t.adminTranslateConfirm))
      return;
    setBusy(true);
    try {
      const result = await requestTranslations({ text: value[source] }, source);
      const translations = result.translations;
      const next = { ...value };
      for (const l of targets) next[l] = translations[l]?.text ?? value[l];
      onChange(next);
      setAuto(targets);
      setNote(providerNote(t, result));
    } catch (err) {
      // Fields stay exactly as they were.
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  function edit(l: Lang, text: string) {
    if (marked.has(l)) {
      setAuto(auto.filter((x) => x !== l));
      onAutoClear?.(l);
    }
    onChange({ ...value, [l]: text });
  }

  return (
    <fieldset className="min-w-0 max-w-full rounded-xl border border-border p-3">
      <legend className="px-1 text-sm font-bold">{label}</legend>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select
          aria-label={label}
          value={source}
          onChange={(e) => setSource(e.target.value as Lang)}
          className="min-h-11 rounded-lg border border-border bg-bg px-2 text-text"
        >
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {langName(t, l)}
            </option>
          ))}
        </select>
        <button type="button" disabled={busy} onClick={translate} className={ghostBtn}>
          {busy ? t.adminTranslating : t.adminTranslateFrom.replace('{lang}', langName(t, source))}
        </button>
        {note && (
          <span role="status" className="text-sm text-muted">
            {note}
          </span>
        )}
        {error && (
          <span role="alert" className="text-sm text-red-500">
            {error}
          </span>
        )}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
        {LANGS.map((l) => (
          <Field
            key={l}
            label={
              <>
                {langName(t, l)}
                {marked.has(l) && (
                  <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                    {t.adminAutoReview}
                  </span>
                )}
              </>
            }
          >
            {textarea ? (
              <textarea
                rows={4}
                value={value[l] || ''}
                className={`${inputClass} ${marked.has(l) ? 'border-accent' : ''}`}
                onChange={(e) => edit(l, e.target.value)}
              />
            ) : (
              <input
                value={value[l] || ''}
                className={`${inputClass} ${marked.has(l) ? 'border-accent' : ''}`}
                onChange={(e) => edit(l, e.target.value)}
              />
            )}
          </Field>
        ))}
      </div>
    </fieldset>
  );
}

// "Translate all fields from …" bar shown above a record editor.
// The parent collects its trilingual fields and applies the result.
function TranslateAllBar({
  t,
  busy,
  note,
  error,
  onTranslate,
}: {
  t: UiText;
  busy: boolean;
  note: string;
  error: string;
  onTranslate: (source: Lang) => void;
}) {
  const [source, setSource] = useState<Lang>('en');
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3">
      <select
        aria-label={t.adminTranslateAll.replace('{lang}', '')}
        value={source}
        onChange={(e) => setSource(e.target.value as Lang)}
        className="min-h-11 rounded-lg border border-border bg-bg px-2 text-text"
      >
        {LANGS.map((l) => (
          <option key={l} value={l}>
            {langName(t, l)}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={busy}
        className={ghostBtn}
        onClick={() => onTranslate(source)}
      >
        {busy ? t.adminTranslating : t.adminTranslateAll.replace('{lang}', langName(t, source))}
      </button>
      {note && (
        <span role="status" className="text-sm text-muted">
          {note}
        </span>
      )}
      {error && (
        <span role="alert" className="text-sm text-red-500">
          {error}
        </span>
      )}
    </div>
  );
}

type RecordData = Record<string, any>;

interface FieldDef {
  key: string;
  label: (t: UiText) => string;
  type: 'text' | 'url' | 'number' | 'i18n' | 'i18nText' | 'i18nList' | 'list' | 'kind';
}

const ENTITY_FIELDS: Record<string, FieldDef[]> = {
  projects: [
    { key: 'name', label: (t) => t.fieldName, type: 'text' },
    { key: 'slug', label: (t) => t.fieldSlug, type: 'text' },
    { key: 'image', label: (t) => t.fieldImage, type: 'url' },
    { key: 'imageAlt', label: (t) => t.fieldImageAlt, type: 'i18n' },
    { key: 'title', label: (t) => t.fieldTitle, type: 'i18n' },
    { key: 'problem', label: (t) => t.fieldProblem, type: 'i18nText' },
    { key: 'features', label: (t) => t.fieldFeatures, type: 'i18nList' },
    { key: 'challenge', label: (t) => t.fieldChallenge, type: 'i18nText' },
    { key: 'limits', label: (t) => t.fieldLimits, type: 'i18nText' },
    { key: 'stack', label: (t) => t.fieldStack, type: 'list' },
    { key: 'liveUrl', label: (t) => t.fieldLiveUrl, type: 'url' },
    { key: 'codeUrl', label: (t) => t.fieldCodeUrl, type: 'url' },
    { key: 'sort', label: (t) => t.fieldSort, type: 'number' },
  ],
  experience: [
    { key: 'place', label: (t) => t.fieldPlace, type: 'text' },
    { key: 'kind', label: (t) => t.fieldKind, type: 'kind' },
    { key: 'period', label: (t) => t.fieldPeriod, type: 'i18n' },
    { key: 'title', label: (t) => t.fieldTitle, type: 'i18n' },
    { key: 'detail', label: (t) => t.fieldDetail, type: 'i18nText' },
    { key: 'sort', label: (t) => t.fieldSort, type: 'number' },
  ],
  skills: [
    { key: 'title', label: (t) => t.fieldTitle, type: 'i18n' },
    { key: 'items', label: (t) => t.fieldItems, type: 'list' },
    { key: 'proof', label: (t) => t.fieldProof, type: 'i18n' },
    { key: 'sort', label: (t) => t.fieldSort, type: 'number' },
  ],
  certifications: [
    { key: 'name', label: (t) => t.fieldName, type: 'i18n' },
    { key: 'issuer', label: (t) => t.fieldIssuer, type: 'text' },
    { key: 'date', label: (t) => t.fieldDate, type: 'i18n' },
    { key: 'imageUrl', label: (t) => t.fieldCertImage, type: 'url' },
    { key: 'sort', label: (t) => t.fieldSort, type: 'number' },
  ],
};

function emptyRecord(entity: string): RecordData {
  const out: RecordData = {};
  for (const f of ENTITY_FIELDS[entity]) {
    if (f.type === 'i18n' || f.type === 'i18nText') out[f.key] = { en: '', fr: '', de: '' };
    else if (f.type === 'i18nList') out[f.key] = { en: [], fr: [], de: [] };
    else if (f.type === 'list') out[f.key] = [];
    else if (f.type === 'number') out[f.key] = 0;
    else if (f.type === 'kind') out[f.key] = 'training';
    else out[f.key] = '';
  }
  return out;
}

function EntityEditor({
  entity,
  records,
  t,
  onChanged,
  notify,
  onDirtyChange,
}: {
  entity: string;
  records: RecordData[];
  t: UiText;
  onChanged: () => void;
  notify: Notify;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [editing, setEditingState] = useState<RecordData | null>(null);
  const [original, setOriginal] = useState('');
  const [search, setSearch] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // Pending image upload/removal for projects & certifications,
  // applied on Save (so a new record gets its id first).
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [removeUploaded, setRemoveUploaded] = useState(false);
  const [imageError, setImageError] = useState('');
  const dirty =
    editing !== null &&
    (JSON.stringify(editing) !== original || pendingImage !== null || removeUploaded);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  // The URL field edits the stored path/URL; an uploaded image (if
  // any) overrides it publicly and is managed by the upload control.
  function editableRecord(record: RecordData): RecordData {
    const clone = structuredClone(record);
    if (entity === 'projects') clone.image = record.imagePath ?? record.image ?? '';
    if (entity === 'certifications') clone.imageUrl = record.imagePath ?? record.imageUrl ?? '';
    return clone;
  }

  function startEditing(record: RecordData) {
    const editable = editableRecord(record);
    setOriginal(JSON.stringify(editable));
    setFieldErrors({});
    setPendingImage(null);
    setRemoveUploaded(false);
    setImageError('');
    setEditingState(editable);
  }
  function setEditing(record: RecordData | null) {
    setEditingState(record);
  }
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoFields, setAutoFields] = useState<Record<string, Lang[]>>({});
  const [translateBusy, setTranslateBusy] = useState(false);
  const [translateNote, setTranslateNote] = useState('');
  const [translateError, setTranslateError] = useState('');

  const i18nDefs = ENTITY_FIELDS[entity].filter(
    (f) => f.type === 'i18n' || f.type === 'i18nText' || f.type === 'i18nList'
  );
  const fieldText = (record: RecordData, f: FieldDef, l: Lang): string =>
    f.type === 'i18nList' ? (record[f.key]?.[l] || []).join('\n') : record[f.key]?.[l] || '';

  async function translateAll(source: Lang) {
    if (!editing) return;
    setTranslateNote('');
    setTranslateError('');
    const fields: Record<string, string> = {};
    for (const f of i18nDefs) {
      const text = fieldText(editing, f, source);
      if (text.trim()) fields[f.key] = text;
    }
    if (!Object.keys(fields).length) {
      setTranslateError(t.adminTranslateEmpty);
      return;
    }
    const targets = LANGS.filter((l) => l !== source);
    const wouldOverwrite = i18nDefs.some((f) =>
      targets.some((l) => fieldText(editing, f, l).trim())
    );
    if (wouldOverwrite && !window.confirm(t.adminTranslateConfirm)) return;
    setTranslateBusy(true);
    try {
      const result = await requestTranslations(fields, source);
      const translations = result.translations;
      const next = structuredClone(editing);
      const marked: Record<string, Lang[]> = {};
      for (const f of i18nDefs) {
        if (!(f.key in fields)) continue;
        for (const l of targets) {
          const text = translations[l]?.[f.key];
          if (typeof text !== 'string') continue;
          next[f.key][l] =
            f.type === 'i18nList'
              ? text
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : text;
        }
        marked[f.key] = targets;
      }
      setEditing(next);
      setAutoFields(marked);
      setTranslateNote(providerNote(t, result));
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Error');
    } finally {
      setTranslateBusy(false);
    }
  }

  function validate(record: RecordData): Record<string, string> {
    const errors: Record<string, string> = {};
    const urlOk = (v: string) => !v || /^https?:\/\/[^\s]+$/.test(v) || /^\/[^\s]*$/.test(v);
    for (const f of ENTITY_FIELDS[entity]) {
      const v = record[f.key];
      if (f.type === 'url' && typeof v === 'string' && !urlOk(v.trim())) {
        errors[f.key] = t.adminInvalidUrl;
      }
    }
    if (entity === 'projects') {
      if (!String(record.name || '').trim()) errors.name = t.adminRequired;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(record.slug || ''))) {
        errors.slug = t.adminInvalidSlug;
      }
      if (!record.title?.en?.trim()) errors.title = t.adminRequired;
    }
    if (entity === 'experience') {
      if (!String(record.place || '').trim()) errors.place = t.adminRequired;
      if (!record.title?.en?.trim()) errors.title = t.adminRequired;
    }
    if (entity === 'skills') {
      if (!record.title?.en?.trim()) errors.title = t.adminRequired;
      if (!(record.items || []).filter(Boolean).length) errors.items = t.adminRequired;
    }
    if (entity === 'certifications') {
      if (!record.name?.en?.trim()) errors.name = t.adminRequired;
      if (!String(record.issuer || '').trim()) errors.issuer = t.adminRequired;
    }
    return errors;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const errors = validate(editing);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      let recordId = editing.id;
      if (editing.id) await apiSend(`/api/admin/${entity}/${editing.id}`, 'PUT', editing);
      else {
        const created = await apiSend<{ id: number }>(`/api/admin/${entity}`, 'POST', editing);
        recordId = created.id;
      }
      if (pendingImage && recordId) {
        await apiSend(`/api/admin/${entity}/${recordId}/image`, 'POST', { dataUri: pendingImage });
      } else if (removeUploaded && recordId) {
        await api(`/api/admin/${entity}/${recordId}/image`, { method: 'DELETE' });
      }
      setPendingImage(null);
      setRemoveUploaded(false);
      setSaved(true);
      setEditing(null);
      notify(t.adminSaved);
      onChanged();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error';
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, dir: -1 | 1) {
    const other = records[index + dir];
    const current = records[index];
    if (!other || !current) return;
    try {
      // Swap order values; equal sorts get nudged apart first.
      let a = Number(current.sort || 0);
      let b = Number(other.sort || 0);
      if (a === b) {
        a = index;
        b = index + dir;
      }
      await apiSend(`/api/admin/${entity}/${current.id}`, 'PUT', {
        ...editableRecord(current),
        sort: b,
      });
      await apiSend(`/api/admin/${entity}/${other.id}`, 'PUT', {
        ...editableRecord(other),
        sort: a,
      });
      notify(t.adminSaved);
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error', 'error');
    }
  }

  async function remove(record: RecordData) {
    if (!window.confirm(t.adminDeleteConfirm)) return;
    try {
      await api(`/api/admin/${entity}/${record.id}`, { method: 'DELETE' });
      notify(t.adminDeleted);
      onChanged();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error';
      setError(message);
      notify(message, 'error');
    }
  }

  const labelOf = (r: RecordData) =>
    (typeof r.name === 'string' ? r.name : r.name?.en) || r.place || r.title?.en || `#${r.id}`;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [records, search]);

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg border border-border bg-surface p-3 text-red-500">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg border border-border bg-surface p-3">
          {t.adminSaved}
        </p>
      )}

      {!editing && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnClass}
              onClick={() => startEditing(emptyRecord(entity))}
            >
              + {t.adminAdd}
            </button>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.adminSearch}
              aria-label={t.adminSearch}
              className={`${inputClass} max-w-xs`}
            />
            <span className="font-mono text-sm text-faint">{records.length}</span>
          </div>
          {records.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-muted">
              {t.adminEmptyList}
            </p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-muted">
              {t.adminNoResults}
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {filtered.map((r) => {
                const index = records.indexOf(r);
                const thumb = r.image || r.imageUrl;
                return (
                  <li key={r.id} className="flex min-w-0 flex-wrap items-center gap-2 p-3">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        className="h-11 w-16 shrink-0 rounded-lg border border-border bg-white object-cover"
                      />
                    ) : (
                      <span className="grid h-11 w-16 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 font-mono text-xs text-faint">
                        {index + 1}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{labelOf(r)}</span>
                      {(r.issuer || r.place) && (
                        <span className="block truncate text-sm text-muted">
                          {r.issuer || r.place}
                        </span>
                      )}
                      {entity === 'skills' && Array.isArray(r.items) && (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-accent-text">
                          {r.items.filter(Boolean).map((item: string) => (
                            <SkillIcon key={item} name={item} className="h-5 w-5" />
                          ))}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className={ghostBtn}
                      disabled={index === 0}
                      aria-label={`${t.adminMoveUp}: ${labelOf(r)}`}
                      title={t.adminMoveUp}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={ghostBtn}
                      disabled={index === records.length - 1}
                      aria-label={`${t.adminMoveDown}: ${labelOf(r)}`}
                      title={t.adminMoveDown}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </button>
                    <button type="button" className={ghostBtn} onClick={() => startEditing(r)}>
                      {t.adminEdit}
                    </button>
                    <button type="button" className={ghostBtn} onClick={() => remove(r)}>
                      {t.adminDelete}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {editing && (
        <form
          onSubmit={save}
          noValidate
          className="min-w-0 max-w-full space-y-4 rounded-xl border border-border bg-surface p-4"
        >
          {dirty && (
            <p
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-accent px-3 py-1 text-sm font-semibold text-accent-text"
            >
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              {t.adminUnsaved}
            </p>
          )}
          <TranslateAllBar
            t={t}
            busy={translateBusy}
            note={translateNote}
            error={translateError}
            onTranslate={translateAll}
          />
          {ENTITY_FIELDS[entity].map((f) => {
            const value = editing[f.key];
            const set = (val: any) => setEditing({ ...editing, [f.key]: val });
            const autoProps = {
              autoLangs: autoFields[f.key] || [],
              onAutoClear: (l: Lang) =>
                setAutoFields({
                  ...autoFields,
                  [f.key]: (autoFields[f.key] || []).filter((x) => x !== l),
                }),
            };
            if (f.type === 'i18n' || f.type === 'i18nText') {
              return (
                <div key={f.key}>
                  <I18nField
                    label={f.label(t)}
                    t={t}
                    textarea={f.type === 'i18nText'}
                    value={value}
                    onChange={set}
                    {...autoProps}
                  />
                  {fieldErrors[f.key] && (
                    <p role="alert" className="mt-1 text-sm text-red-500">
                      {fieldErrors[f.key]}
                    </p>
                  )}
                </div>
              );
            }
            if (f.type === 'i18nList') {
              const asText = {
                en: (value.en || []).join('\n'),
                fr: (value.fr || []).join('\n'),
                de: (value.de || []).join('\n'),
              };
              return (
                <I18nField
                  key={f.key}
                  label={f.label(t)}
                  t={t}
                  textarea
                  value={asText}
                  {...autoProps}
                  onChange={(v) =>
                    set({
                      en: v.en.split('\n'),
                      fr: v.fr.split('\n'),
                      de: v.de.split('\n'),
                    })
                  }
                />
              );
            }
            if (f.type === 'list') {
              return (
                <div key={f.key}>
                  <Field label={f.label(t)}>
                    <input
                      className={inputClass}
                      value={(value || []).join(', ')}
                      aria-invalid={Boolean(fieldErrors[f.key])}
                      onChange={(e) => set(e.target.value.split(',').map((s) => s.trim()))}
                    />
                  </Field>
                  {fieldErrors[f.key] && (
                    <p role="alert" className="mt-1 text-sm text-red-500">
                      {fieldErrors[f.key]}
                    </p>
                  )}
                  {entity === 'skills' && f.key === 'items' && (
                    <SkillItemsPreview items={value || []} t={t} />
                  )}
                </div>
              );
            }
            if (f.type === 'kind') {
              return (
                <Field key={f.key} label={f.label(t)}>
                  <select
                    className={inputClass}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                  >
                    <option value="training">{t.kindTraining}</option>
                    <option value="internship">{t.kindInternship}</option>
                    <option value="job">{t.kindJob}</option>
                  </select>
                </Field>
              );
            }
            const isImage = f.key === 'image' || f.key === 'imageUrl';
            return (
              <div key={f.key}>
                <Field label={f.label(t)}>
                  <input
                    className={inputClass}
                    type={f.type === 'number' ? 'number' : 'text'}
                    value={value ?? ''}
                    aria-invalid={Boolean(fieldErrors[f.key])}
                    onChange={(e) =>
                      set(f.type === 'number' ? Number(e.target.value) : e.target.value)
                    }
                  />
                </Field>
                {fieldErrors[f.key] && (
                  <p role="alert" className="mt-1 text-sm text-red-500">
                    {fieldErrors[f.key]}
                  </p>
                )}
                {isImage &&
                  (() => {
                    const uploadedSrc =
                      editing.hasUploadedImage && editing.id
                        ? `/api/${entity}/${editing.id}/image`
                        : '';
                    const preview =
                      pendingImage ||
                      (!removeUploaded && uploadedSrc) ||
                      (typeof value === 'string' ? value : '');
                    return (
                      <div className="mt-2 space-y-2">
                        {preview && (
                          <img
                            src={preview}
                            alt=""
                            className="max-h-44 rounded-xl border border-border bg-white object-contain"
                          />
                        )}
                        {editing.hasUploadedImage && !pendingImage && !removeUploaded && (
                          <p role="status" className="text-sm text-muted">
                            {t.adminImageUploadedActive}
                          </p>
                        )}
                        {pendingImage && (
                          <p role="status" className="text-sm font-semibold text-accent-text">
                            {t.adminImageWillUpload}
                          </p>
                        )}
                        {removeUploaded && (
                          <p role="status" className="text-sm font-semibold text-accent-text">
                            {t.adminImageWillRemove}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            aria-label={t.adminImageUpload}
                            className="min-h-11 text-sm"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setImageError('');
                              try {
                                setPendingImage(await fileToImageDataUri(file));
                                setRemoveUploaded(false);
                              } catch (err) {
                                setImageError(err instanceof Error ? err.message : 'Error');
                              }
                            }}
                          />
                          {(pendingImage || (editing.hasUploadedImage && !removeUploaded)) && (
                            <button
                              type="button"
                              className={ghostBtn}
                              onClick={() => {
                                if (pendingImage) setPendingImage(null);
                                else setRemoveUploaded(true);
                              }}
                            >
                              {t.adminImageRemoveUploaded}
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-muted">{t.adminImageUploadNote}</p>
                        {imageError && (
                          <p role="alert" className="text-sm text-red-500">
                            {imageError}
                          </p>
                        )}
                      </div>
                    );
                  })()}
              </div>
            );
          })}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={btnClass}>
              {busy ? t.adminSaving : t.adminSave}
            </button>
            <button
              type="button"
              className={ghostBtn}
              onClick={() => {
                if (!dirty || window.confirm(t.adminDiscardConfirm)) setEditing(null);
              }}
            >
              {t.adminCancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function UploadField({
  label,
  path,
  accept,
  maxBytes,
  active,
  t,
  onChanged,
  notify,
  previewUrl,
}: {
  label: string;
  path: string;
  accept: string;
  maxBytes: number;
  active: boolean;
  t: UiText;
  onChanged: () => void;
  notify: Notify;
  previewUrl?: string;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError('');
    if (file.size > maxBytes) {
      setError(`${label}: max ${Math.round(maxBytes / 1024)} KB`);
      return;
    }
    setBusy(true);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read the file.'));
        reader.readAsDataURL(file);
      });
      await apiSend(path, 'POST', { dataUri });
      notify(t.adminSaved);
      onChanged();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error';
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-border p-3">
      <p className="mb-1 text-sm font-bold">{label}</p>
      {previewUrl && (
        <img
          src={previewUrl}
          alt=""
          className="mb-2 h-24 w-20 rounded-xl border border-border object-cover"
        />
      )}
      <p className="mb-2 text-sm text-muted">{active ? t.adminUploaded : t.adminBundled}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept={accept}
          aria-label={label}
          onChange={(e) => onFile(e.target.files?.[0])}
          className="min-h-11 text-sm"
        />
        {active && (
          <button
            type="button"
            className={ghostBtn}
            disabled={busy}
            onClick={async () => {
              await api(path, { method: 'DELETE' }).catch(() => {});
              notify(t.adminDeleted);
              onChanged();
            }}
          >
            {t.adminRemoveFile}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}

function ProfileEditor({
  content,
  t,
  lang,
  onChanged,
  notify,
  onDirtyChange,
}: {
  content: Content;
  t: UiText;
  lang: Lang;
  onChanged: () => void;
  notify: Notify;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [form, setForm] = useState<RecordData>(() => structuredClone(content.profile));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoFields, setAutoFields] = useState<Record<string, Lang[]>>({});
  const [translateBusy, setTranslateBusy] = useState(false);
  const [translateNote, setTranslateNote] = useState('');
  const [translateError, setTranslateError] = useState('');
  const set = (key: string, val: any) => setForm({ ...form, [key]: val });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const initialRef = useRef(JSON.stringify(content.profile));
  const savedAccentRef = useRef(content.profile.accent);
  const dirty = JSON.stringify(form) !== initialRef.current;
  // Leaving without saving reverts the live colour preview.
  useEffect(() => () => applyAccent(savedAccentRef.current), []);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const PROFILE_I18N = ['headline', 'tagline', 'about', 'availability', 'location'];

  async function translateAll(source: Lang) {
    setTranslateNote('');
    setTranslateError('');
    const fields: Record<string, string> = {};
    for (const key of PROFILE_I18N) {
      const text = form[key]?.[source] || '';
      if (text.trim()) fields[key] = text;
    }
    if (!Object.keys(fields).length) {
      setTranslateError(t.adminTranslateEmpty);
      return;
    }
    const targets = LANGS.filter((l) => l !== source);
    const wouldOverwrite = PROFILE_I18N.some((key) =>
      targets.some((l) => (form[key]?.[l] || '').trim())
    );
    if (wouldOverwrite && !window.confirm(t.adminTranslateConfirm)) return;
    setTranslateBusy(true);
    try {
      const result = await requestTranslations(fields, source);
      const translations = result.translations;
      const next = structuredClone(form);
      const marked: Record<string, Lang[]> = {};
      for (const key of Object.keys(fields)) {
        for (const l of targets) {
          const text = translations[l]?.[key];
          if (typeof text === 'string') next[key][l] = text;
        }
        marked[key] = targets;
      }
      setForm(next);
      setAutoFields(marked);
      setTranslateNote(providerNote(t, result));
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Error');
    } finally {
      setTranslateBusy(false);
    }
  }

  const autoProps = (key: string) => ({
    autoLangs: autoFields[key] || [],
    onAutoClear: (l: Lang) =>
      setAutoFields({
        ...autoFields,
        [key]: (autoFields[key] || []).filter((x) => x !== l),
      }),
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!String(form.name || '').trim()) errors.name = t.adminRequired;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(form.email || ''))) {
      errors.email = t.adminInvalidEmail;
    }
    for (const key of ['github', 'linkedin']) {
      if (form[key] && !/^https?:\/\/[^\s]+$/.test(form[key])) errors[key] = t.adminInvalidUrl;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await apiSend('/api/admin/profile', 'PUT', form);
      initialRef.current = JSON.stringify(form);
      savedAccentRef.current = form.accent;
      setSaved(true);
      notify(t.adminSaved);
      onChanged();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error';
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg border border-border bg-surface p-3 text-red-500">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg border border-border bg-surface p-3">
          {t.adminSaved}
        </p>
      )}
      {dirty && (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-full border border-accent px-3 py-1 text-sm font-semibold text-accent-text"
        >
          <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          {t.adminUnsaved}
        </p>
      )}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t.fieldName}>
          <input
            className={inputClass}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </Field>
        <Field label={t.adminEmail}>
          <input
            className={inputClass}
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </Field>
        <Field label={t.fieldPhone}>
          <input
            className={inputClass}
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
          />
        </Field>
        <Field label={t.fieldGithub}>
          <input
            className={inputClass}
            value={form.github}
            onChange={(e) => set('github', e.target.value)}
          />
        </Field>
        <Field label={t.fieldLinkedin}>
          <input
            className={inputClass}
            value={form.linkedin}
            onChange={(e) => set('linkedin', e.target.value)}
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={Boolean(form.whatsappEnabled)}
            onChange={(e) => set('whatsappEnabled', e.target.checked)}
          />
          {t.adminWhatsapp}
        </label>
      </div>
      {Object.entries(fieldErrors).map(([key, message]) => (
        <p key={key} role="alert" className="text-sm text-red-500">
          {message}
        </p>
      ))}
      <fieldset className="min-w-0 max-w-full rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-bold">{t.adminAccent}</legend>
        <p className="mb-3 text-sm text-muted">{t.adminAccentNote}</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.adminAccent}>
          {ACCENT_PRESETS.map((preset) => {
            const selected = form.accent === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-accent-preset={preset.id}
                onClick={() => {
                  set('accent', preset.id);
                  applyAccent(preset.id);
                }}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 font-semibold transition-colors ${
                  selected ? 'border-accent bg-surface-2' : 'border-border hover:border-accent'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border"
                  style={{ backgroundColor: preset.identity }}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: preset.accent }}
                  />
                </span>
                {preset.label[lang]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <TranslateAllBar
        t={t}
        busy={translateBusy}
        note={translateNote}
        error={translateError}
        onTranslate={translateAll}
      />
      <I18nField
        label={t.fieldHeadline}
        t={t}
        value={form.headline}
        onChange={(v) => set('headline', v)}
        {...autoProps('headline')}
      />
      <I18nField
        label={t.fieldTagline}
        t={t}
        textarea
        value={form.tagline}
        onChange={(v) => set('tagline', v)}
        {...autoProps('tagline')}
      />
      <I18nField
        label={t.fieldAbout}
        t={t}
        textarea
        value={form.about}
        onChange={(v) => set('about', v)}
        {...autoProps('about')}
      />
      <I18nField
        label={t.fieldAvailability}
        t={t}
        value={form.availability}
        onChange={(v) => set('availability', v)}
        {...autoProps('availability')}
      />
      <I18nField
        label={t.fieldLocation}
        t={t}
        value={form.location}
        onChange={(v) => set('location', v)}
        {...autoProps('location')}
      />
      <button type="submit" disabled={busy} className={btnClass}>
        {busy ? t.adminSaving : t.adminSave}
      </button>

      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
        <UploadField
          label={t.adminPhoto}
          path="/api/admin/profile/photo"
          accept="image/jpeg,image/png,image/webp"
          maxBytes={800 * 1024}
          active={content.profile.photoUrl.startsWith('/api/')}
          t={t}
          onChanged={onChanged}
          notify={notify}
          previewUrl={content.profile.photoUrl}
        />
        <UploadField
          label={t.adminCvEn}
          path="/api/admin/profile/cv-en"
          accept="application/pdf"
          maxBytes={1500 * 1024}
          active={Boolean(content.profile.hasCvEn)}
          t={t}
          onChanged={onChanged}
          notify={notify}
        />
        <UploadField
          label={t.adminCvFr}
          path="/api/admin/profile/cv-fr"
          accept="application/pdf"
          maxBytes={1500 * 1024}
          active={Boolean(content.profile.hasCvFr)}
          t={t}
          onChanged={onChanged}
          notify={notify}
        />
      </div>
    </form>
  );
}

function MessagesInbox({
  t,
  lang,
  onChanged,
  notify,
}: {
  t: UiText;
  lang: Lang;
  onChanged: () => void;
  notify: Notify;
}) {
  const [messages, setMessages] = useState<AdminMessage[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = useCallback(async () => {
    try {
      setMessages(await api<AdminMessage[]>('/api/admin/messages'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error)
    return (
      <p role="alert" className="text-red-500">
        {error}
      </p>
    );
  if (!messages) return <SkeletonRows label={t.adminLoading} />;
  if (messages.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-muted">
        {t.adminNoMessages}
      </p>
    );
  }
  const visible = messages.filter((m) => {
    if (unreadOnly && m.isRead) return false;
    const q = search.trim().toLowerCase();
    return !q || `${m.name} ${m.email} ${m.message}`.toLowerCase().includes(q);
  });

  const dateFormat = new Intl.DateTimeFormat(
    lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : 'en-GB',
    { dateStyle: 'medium', timeStyle: 'short' }
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.adminSearch}
          aria-label={t.adminSearch}
          className={`${inputClass} max-w-xs`}
        />
        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          {t.adminOnlyUnread}
        </label>
        <span className="font-mono text-sm text-faint">{visible.length}</span>
      </div>
      {visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-muted">
          {t.adminNoResults}
        </p>
      )}
      <ul className="space-y-3">
        {visible.map((m) => (
          <li
            key={m.id}
            className={`rounded-xl border border-border bg-surface p-4 ${m.isRead ? 'opacity-75' : ''}`}
          >
            <div className="flex flex-wrap items-baseline gap-x-3">
              <strong>{m.name}</strong>
              <a href={`mailto:${m.email}`} className="text-accent-text">
                {m.email}
              </a>
              <span className="text-sm text-muted">{dateFormat.format(new Date(m.createdAt))}</span>
              {!m.isRead && (
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                  {t.adminUnread}
                </span>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed">{m.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`mailto:${m.email}`} className={ghostBtn}>
                {t.adminReply}
              </a>
              <button
                type="button"
                className={ghostBtn}
                onClick={async () => {
                  await apiSend(`/api/admin/messages/${m.id}/read`, 'PATCH', { isRead: !m.isRead });
                  load();
                  onChanged();
                }}
              >
                {m.isRead ? t.adminMarkUnread : t.adminMarkRead}
              </button>
              <button
                type="button"
                className={ghostBtn}
                onClick={async () => {
                  if (!window.confirm(t.adminDeleteConfirm)) return;
                  await api(`/api/admin/messages/${m.id}`, { method: 'DELETE' });
                  notify(t.adminDeleted);
                  load();
                  onChanged();
                }}
              >
                {t.adminDelete}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SkeletonRows({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="animate-pulse rounded-xl border border-border bg-surface p-4">
          <div className="h-4 w-1/3 rounded bg-surface-2" />
          <div className="mt-3 h-4 w-2/3 rounded bg-surface-2" />
          <div className="mt-2 h-4 w-1/2 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

export default function Admin({ lang }: { lang: Lang }) {
  const t = uiText(lang);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [content, setContent] = useState<Content | null>(null);
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordNote, setPasswordNote] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toasts, setToasts] = useState<
    { id: number; message: string; kind: 'success' | 'error' }[]
  >([]);
  const [recent, setRecent] = useState<AdminMessage[]>([]);

  const notify = useCallback<Notify>((message, kind = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-3), { id, message, kind }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
  }, []);

  // Warn before closing/reloading with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  function goTab(next: Tab) {
    if (next === tab) return;
    if (dirty && !window.confirm(t.adminDiscardConfirm)) return;
    setDirty(false);
    setTab(next);
  }

  const loadAll = useCallback(async () => {
    const [raw, counts, msgs] = await Promise.all([
      api<unknown>('/api/content'),
      api<Record<string, number>>('/api/admin/overview'),
      api<AdminMessage[]>('/api/admin/messages').catch(() => [] as AdminMessage[]),
    ]);
    setContent(normalizeContent(raw, fallbackContent));
    setOverview(counts);
    setRecent(msgs.slice(0, 3));
  }, []);

  useEffect(() => {
    api('/api/auth/me')
      .then(async () => {
        setSignedIn(true);
        await loadAll();
      })
      .catch(() => setSignedIn(false));
  }, [loadAll]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLoginError('');
    try {
      await apiSend('/api/auth/login', 'POST', { email, password });
      setSignedIn(true);
      setPassword('');
      await loadAll();
    } catch {
      setLoginError(t.adminLoginError);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (dirty && !window.confirm(t.adminDiscardConfirm)) return;
    await apiSend('/api/auth/logout', 'POST', {}).catch(() => {});
    setSignedIn(false);
    setContent(null);
  }

  if (signedIn === null) {
    return (
      <main className="mx-auto min-w-0 max-w-6xl overflow-x-clip px-4 pt-28">
        <SkeletonRows label={t.adminLoading} />
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto min-w-0 max-w-md overflow-x-clip px-4 pb-24 pt-28">
        <div className="on-navy overflow-hidden rounded-[1.75rem] border border-border shadow-[var(--shadow)]">
          <div className="border-b border-border px-7 py-7">
            <p className="flex items-center">
              <Logo className="text-2xl" />
            </p>
            <h1 className="mt-5 text-3xl font-bold">{t.adminTitle}</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t.adminSignInIntro}</p>
          </div>
          <form onSubmit={login} className="space-y-4 px-7 py-7">
            <Field label={t.adminEmail}>
              <input
                className={inputClass}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label={t.adminPassword}>
              <span className="relative block">
                <input
                  className={`${inputClass} pr-24`}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? t.adminHidePassword : t.adminShowPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 min-h-9 -translate-y-1/2 rounded-lg px-3 text-sm font-semibold text-accent-text hover:bg-surface-2"
                >
                  {showPassword
                    ? t.adminHidePassword.split(' ')[0]
                    : t.adminShowPassword.split(' ')[0]}
                </button>
              </span>
            </Field>
            {loginError && (
              <p role="alert" className="text-red-400">
                {loginError}
              </p>
            )}
            <button type="submit" disabled={busy} className={`${btnClass} w-full justify-center`}>
              {busy ? t.adminSigningIn : t.adminSignIn}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'overview', label: t.adminOverview },
    { id: 'projects', label: t.adminProjects },
    { id: 'experience', label: t.adminExperience },
    { id: 'skills', label: t.adminSkills },
    { id: 'certifications', label: t.adminCerts },
    { id: 'profile', label: t.adminProfile },
    { id: 'messages', label: t.adminMessages, badge: overview?.unreadMessages },
    { id: 'password', label: t.adminPasswordTab },
  ];

  return (
    <main className="mx-auto min-w-0 max-w-7xl overflow-x-clip px-4 pb-24 pt-24 sm:px-6">
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="on-navy h-fit min-w-0 max-w-full rounded-[1.5rem] border border-border p-4 lg:sticky lg:top-24">
          <div className="px-2">
            <Logo className="text-lg" />
            <span className="mt-1.5 block truncate text-sm font-semibold text-muted">
              {t.adminTitle}
            </span>
            {dirty && (
              <span className="block text-xs font-semibold text-accent-text">{t.adminUnsaved}</span>
            )}
          </div>
          <nav
            className="mt-4 flex max-w-full gap-1 overflow-x-auto overscroll-x-contain pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
            aria-label={t.adminTitle}
          >
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => goTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 font-semibold transition-colors duration-200 ${
                  tab === item.id
                    ? 'bg-accent text-accent-ink'
                    : 'text-muted hover:bg-surface-2 hover:text-text'
                }`}
              >
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge ? (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
          <div className="mt-4 flex gap-2 border-t border-border pt-4 lg:flex-col">
            <a href="/" className={`${ghostBtn} flex-1 justify-center lg:justify-start`}>
              {t.adminBackToSite}
            </a>
            <button
              type="button"
              onClick={logout}
              className={`${ghostBtn} flex-1 justify-center lg:justify-start`}
            >
              {t.adminSignOut}
            </button>
          </div>
        </aside>

        <section className="min-w-0">
          <h1 className="mb-5 break-words font-display text-3xl font-bold">
            {tabs.find((x) => x.id === tab)?.label}
          </h1>
          {!content && <SkeletonRows label={t.adminLoading} />}

          {content && tab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    [t.adminProjects, overview.projects, 'projects'],
                    [t.adminExperience, overview.experience, 'experience'],
                    [t.adminSkills, overview.skills, 'skills'],
                    [t.adminCerts, overview.certifications, 'certifications'],
                    [t.adminTotalMessages, overview.messages, 'messages'],
                    [t.adminUnread, overview.unreadMessages, 'messages'],
                  ] as [string, number, Tab][]
                ).map(([label, value, target]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => goTab(target)}
                    className="min-w-0 max-w-full rounded-2xl border border-border bg-surface p-5 text-left shadow-[var(--shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent"
                  >
                    <span className="block font-display text-4xl font-bold text-accent-text">
                      {value}
                    </span>
                    <span className="mt-1 block text-muted">{label}</span>
                  </button>
                ))}
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="min-w-0 max-w-full rounded-2xl border border-border bg-surface p-5">
                  <h2 className="font-display text-xl font-semibold">{t.adminQuickActions}</h2>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className={btnClass} onClick={() => goTab('projects')}>
                      + {t.adminProjects}
                    </button>
                    <button
                      type="button"
                      className={ghostBtn}
                      onClick={() => goTab('certifications')}
                    >
                      + {t.adminCerts}
                    </button>
                    <button type="button" className={ghostBtn} onClick={() => goTab('profile')}>
                      {t.adminProfile}
                    </button>
                  </div>
                </div>
                <div className="min-w-0 max-w-full rounded-2xl border border-border bg-surface p-5">
                  <h2 className="font-display text-xl font-semibold">{t.adminRecentMessages}</h2>
                  {recent.length === 0 ? (
                    <p className="mt-3 text-muted">{t.adminNoMessages}</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-border">
                      {recent.map((m) => (
                        <li key={m.id} className="py-3">
                          <button
                            type="button"
                            onClick={() => goTab('messages')}
                            className="block w-full text-left"
                          >
                            <span className="flex flex-wrap items-baseline gap-x-2">
                              <strong>{m.name}</strong>
                              {!m.isRead && (
                                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                                  {t.adminUnread}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate text-sm text-muted">
                              {m.message}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {content &&
            (tab === 'projects' ||
              tab === 'experience' ||
              tab === 'skills' ||
              tab === 'certifications') && (
              <EntityEditor
                key={tab}
                entity={tab}
                records={content[tab] as unknown as RecordData[]}
                t={t}
                onChanged={loadAll}
                notify={notify}
                onDirtyChange={setDirty}
              />
            )}

          {content && tab === 'profile' && (
            <ProfileEditor
              content={content}
              t={t}
              lang={lang}
              onChanged={loadAll}
              notify={notify}
              onDirtyChange={setDirty}
            />
          )}

          {tab === 'messages' && (
            <MessagesInbox t={t} lang={lang} onChanged={loadAll} notify={notify} />
          )}

          {tab === 'password' && (
            <form
              className="min-w-0 max-w-md space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
              onSubmit={async (e) => {
                e.preventDefault();
                setPasswordNote('');
                if (newPassword.length < 10) {
                  setPasswordNote(t.adminPasswordTooShort);
                  return;
                }
                try {
                  await apiSend('/api/auth/change-password', 'POST', {
                    currentPassword,
                    newPassword,
                  });
                  setPasswordNote(t.adminPasswordChanged);
                  notify(t.adminPasswordChanged);
                  setCurrentPassword('');
                  setNewPassword('');
                } catch (err) {
                  const message = err instanceof Error ? err.message : 'Error';
                  setPasswordNote(message);
                  notify(message, 'error');
                }
              }}
            >
              <Field label={t.adminCurrentPassword}>
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </Field>
              <Field label={t.adminNewPassword}>
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </Field>
              {passwordNote && <p role="status">{passwordNote}</p>}
              <button type="submit" className={btnClass}>
                {t.adminChangePassword}
              </button>
            </form>
          )}
        </section>
      </div>

      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex w-[min(22rem,calc(100vw-2.5rem))] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 font-semibold shadow-[var(--shadow)] ${
              toast.kind === 'error'
                ? 'border-red-500 bg-surface text-red-500'
                : 'border-accent bg-surface text-accent-text'
            }`}
          >
            {toast.message}
          </p>
        ))}
      </div>
    </main>
  );
}
