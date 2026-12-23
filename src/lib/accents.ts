// Curated accent presets the admin can pick in Profile settings.
// Each preset repaints the whole site through the CSS tokens in
// index.css (data-accent attribute on <html>): accent colour, the
// deep identity surfaces (header, contact panel, footer, admin
// sidebar) and the dark-mode background tint. Every text/accent
// pairing was contrast-checked to WCAG AA (>= 4.5:1) in dark and
// light before being added here — that is why there is no free
// colour picker: an unchecked colour could make text unreadable.

import type { Lang } from '../types';

export interface AccentPreset {
  id: string;
  label: Record<Lang, string>;
  /** Deep identity surface (header/footer/contact) for swatches. */
  identity: string;
  /** Main accent colour for swatches. */
  accent: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'navy-amber',
    label: { en: 'Navy + Amber', fr: 'Marine + Ambre', de: 'Marine + Bernstein' },
    identity: '#0a1628',
    accent: '#e8a33d',
  },
  {
    id: 'green-emerald',
    label: { en: 'Deep Green + Emerald', fr: 'Vert profond + Émeraude', de: 'Tiefgrün + Smaragd' },
    identity: '#052e22',
    accent: '#10b981',
  },
  {
    id: 'teal-cyan',
    label: { en: 'Deep Teal + Cyan', fr: 'Sarcelle + Cyan', de: 'Petrol + Cyan' },
    identity: '#042830',
    accent: '#22d3ee',
  },
  {
    id: 'violet',
    label: { en: 'Deep Violet + Lilac', fr: 'Violet profond + Lilas', de: 'Tiefviolett + Flieder' },
    identity: '#1d1138',
    accent: '#a78bfa',
  },
  {
    id: 'burgundy-rose',
    label: { en: 'Burgundy + Rose', fr: 'Bordeaux + Rose', de: 'Bordeaux + Rosa' },
    identity: '#2d0f1c',
    accent: '#fb7185',
  },
];

export const DEFAULT_ACCENT = 'navy-amber';
export const ACCENT_IDS = ACCENT_PRESETS.map((p) => p.id);

export function isAccentId(value: unknown): value is string {
  return typeof value === 'string' && ACCENT_IDS.includes(value);
}

/** Apply a preset to the page and cache it so the next visit paints
 *  in the right colours immediately (index.html reads the cache). */
export function applyAccent(id: string): void {
  const safe = isAccentId(id) ? id : DEFAULT_ACCENT;
  document.documentElement.dataset.accent = safe;
  try {
    localStorage.setItem('adnane-accent', safe);
  } catch {
    /* ignore */
  }
}
