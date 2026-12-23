// Content loading with a safety net.
//
// The page renders instantly from the bundled seed content
// (shared/content.json — the same data the database is seeded with),
// then swaps in the live database content when /api/content answers.
// If the API is down, slow, or returns a broken record, visitors still
// see the correct portfolio. The page can never be blank, and one bad
// record can never crash the whole site.

import fallbackJson from '../../shared/content.json';
import type { Content, I18nList, I18nText, Lang } from '../types';
import { LANGS } from '../types';
import { isAccentId, DEFAULT_ACCENT } from './accents';

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function safeUrl(v: unknown): string {
  const s = str(v);
  return /^https?:\/\/[^\s]+$/.test(s) || /^\/[^\s]*$/.test(s) ? s : '';
}

function i18n(v: unknown, fallback: I18nText): I18nText {
  if (!isObject(v)) return fallback;
  const en = str(v.en, fallback.en);
  return {
    en,
    fr: str(v.fr) || en,
    de: str(v.de) || en,
  };
}

function i18nList(v: unknown, fallback: I18nList): I18nList {
  if (!isObject(v)) return fallback;
  const list = (x: unknown, fb: string[]) =>
    Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : fb;
  const en = list(v.en, fallback.en);
  const fr = list(v.fr, []);
  const de = list(v.de, []);
  return { en, fr: fr.length ? fr : en, de: de.length ? de : en };
}

function stringList(v: unknown, fallback: string[]): string[] {
  return Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : fallback;
}

const EMPTY_I18N: I18nText = { en: '', fr: '', de: '' };
const EMPTY_LIST: I18nList = { en: [], fr: [], de: [] };

// Turn unknown API JSON into safe Content, record by record.
// A malformed record is repaired from the fallback or dropped —
// never thrown.
export function normalizeContent(raw: unknown, fallback: Content): Content {
  if (!isObject(raw)) return fallback;

  const rawProfile = isObject(raw.profile) ? raw.profile : {};
  const fp = fallback.profile;
  const profile = {
    name: str(rawProfile.name, fp.name),
    headline: i18n(rawProfile.headline, fp.headline),
    tagline: i18n(rawProfile.tagline, fp.tagline),
    about: i18n(rawProfile.about, fp.about),
    availability: i18n(rawProfile.availability, fp.availability),
    email: str(rawProfile.email, fp.email),
    phone: str(rawProfile.phone, fp.phone),
    whatsappEnabled:
      typeof rawProfile.whatsappEnabled === 'boolean'
        ? rawProfile.whatsappEnabled
        : fp.whatsappEnabled,
    location: i18n(rawProfile.location, fp.location),
    github: safeUrl(rawProfile.github) || fp.github,
    linkedin: safeUrl(rawProfile.linkedin) || fp.linkedin,
    photoUrl: safeUrl(rawProfile.photoUrl) || fp.photoUrl,
    accent: isAccentId(rawProfile.accent) ? rawProfile.accent : fp.accent || DEFAULT_ACCENT,
    hasCvEn: rawProfile.hasCvEn === true,
    hasCvFr: rawProfile.hasCvFr === true,
  };

  const list = <T>(
    value: unknown,
    fb: T[],
    map: (item: Record<string, unknown>) => T | null
  ): T[] => {
    if (!Array.isArray(value)) return fb;
    const out: T[] = [];
    for (const item of value) {
      if (!isObject(item)) continue;
      try {
        const mapped = map(item);
        if (mapped) out.push(mapped);
      } catch {
        // Skip the broken record, keep the rest of the page.
      }
    }
    return out;
  };

  return {
    profile,
    projects: list(raw.projects, fallback.projects, (p) => {
      const name = str(p.name);
      if (!name) return null;
      return {
        id: typeof p.id === 'number' ? p.id : undefined,
        slug: str(p.slug, name.toLowerCase().replace(/\s+/g, '-')),
        name,
        image: safeUrl(p.image),
        imagePath: safeUrl(p.imagePath) || safeUrl(p.image),
        hasUploadedImage: p.hasUploadedImage === true,
        imageAlt: i18n(p.imageAlt, EMPTY_I18N),
        title: i18n(p.title, EMPTY_I18N),
        problem: i18n(p.problem, EMPTY_I18N),
        features: i18nList(p.features, EMPTY_LIST),
        challenge: i18n(p.challenge, EMPTY_I18N),
        limits: i18n(p.limits, EMPTY_I18N),
        stack: stringList(p.stack, []),
        liveUrl: safeUrl(p.liveUrl),
        codeUrl: safeUrl(p.codeUrl),
        sort: typeof p.sort === 'number' ? p.sort : 0,
      };
    }),
    skills: list(raw.skills, fallback.skills, (s) => ({
      id: typeof s.id === 'number' ? s.id : undefined,
      title: i18n(s.title, EMPTY_I18N),
      items: stringList(s.items, []),
      proof: i18n(s.proof, EMPTY_I18N),
      sort: typeof s.sort === 'number' ? s.sort : 0,
    })),
    experience: list(raw.experience, fallback.experience, (e) => ({
      id: typeof e.id === 'number' ? e.id : undefined,
      period: i18n(e.period, EMPTY_I18N),
      title: i18n(e.title, EMPTY_I18N),
      place: str(e.place),
      kind: e.kind === 'internship' || e.kind === 'job' ? e.kind : 'training',
      detail: i18n(e.detail, EMPTY_I18N),
      sort: typeof e.sort === 'number' ? e.sort : 0,
    })),
    education: list(raw.education, fallback.education, (e) => ({
      id: typeof e.id === 'number' ? e.id : undefined,
      period: i18n(e.period, EMPTY_I18N),
      title: i18n(e.title, EMPTY_I18N),
      place: i18n(
        typeof e.place === 'string' ? { en: e.place, fr: e.place, de: e.place } : e.place,
        EMPTY_I18N
      ),
      detail: i18n(e.detail, EMPTY_I18N),
      sort: typeof e.sort === 'number' ? e.sort : 0,
    })),
    languages: list(raw.languages, fallback.languages, (l) => ({
      id: typeof l.id === 'number' ? l.id : undefined,
      name: i18n(l.name, EMPTY_I18N),
      level: i18n(l.level, EMPTY_I18N),
      sort: typeof l.sort === 'number' ? l.sort : 0,
    })),
    certifications: list(raw.certifications, fallback.certifications, (c) => {
      // Name/date are translated objects; a plain string (older API)
      // is accepted and shown in every language.
      const asI18n = (v: unknown) =>
        typeof v === 'string' ? { en: v, fr: v, de: v } : i18n(v, EMPTY_I18N);
      const name = asI18n(c.name);
      if (!name.en) return null;
      return {
        id: typeof c.id === 'number' ? c.id : undefined,
        name,
        issuer: str(c.issuer),
        date: asI18n(c.date),
        imageUrl: safeUrl(c.imageUrl) || undefined,
        imagePath: safeUrl(c.imagePath) || safeUrl(c.imageUrl),
        hasUploadedImage: c.hasUploadedImage === true,
        sort: typeof c.sort === 'number' ? c.sort : 0,
      };
    }),
  };
}

// The bundled seed, normalized through the same defensive path.
export const fallbackContent: Content = normalizeContent(
  fallbackJson,
  // Minimal shell only used if the JSON itself were broken.
  {
    profile: {
      name: 'Adnane Mouloudi',
      headline: {
        en: 'Junior Full Stack Developer',
        fr: 'Développeur Full Stack Junior',
        de: 'Junior Full-Stack-Entwickler',
      },
      tagline: EMPTY_I18N,
      about: EMPTY_I18N,
      availability: EMPTY_I18N,
      email: 'adn.mouloudi@gmail.com',
      phone: '',
      whatsappEnabled: false,
      location: EMPTY_I18N,
      github: 'https://github.com/MrAdnane',
      linkedin: 'https://www.linkedin.com/in/adnane-mouloudi',
      photoUrl: '/portrait.jpg',
      accent: DEFAULT_ACCENT,
    },
    projects: [],
    skills: [],
    experience: [],
    education: [],
    languages: [],
    certifications: [],
  }
);

export function pick(text: I18nText, lang: Lang): string {
  return text[lang] || text.en || '';
}

export function pickList(list: I18nList, lang: Lang): string[] {
  return list[lang]?.length ? list[lang] : list.en || [];
}

export function whatsappLink(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return digits ? `https://wa.me/${digits}` : '';
}

export function isLang(value: string | null): value is Lang {
  return value !== null && (LANGS as string[]).includes(value);
}
