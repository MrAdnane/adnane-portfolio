import { useCallback, useEffect, useRef, useState } from 'react';
import type { Certification, Lang } from '../types';
import { uiText } from '../i18n';
import { pick } from '../lib/content';
import { IssuerMedallion } from './icons';

// Certificate carousel: one row of real certificate cards that
// auto-advances slowly, with prev/next arrows and native swipe/drag
// scrolling. It pauses on hover, focus or touch and resumes after a
// few idle seconds; prefers-reduced-motion disables autoplay.
// Clicking a card opens an accessible lightbox. Records without an
// image fall back to the issuer medallion — never a fake picture.
export default function Certifications({
  certifications,
  lang,
}: {
  certifications: Certification[];
  lang: Lang;
}) {
  const t = uiText(lang);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const trackRef = useRef<HTMLUListElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState(0);
  const resumeTimer = useRef<number | undefined>(undefined);

  const pauseThenResume = useCallback(() => {
    setPaused(true);
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setPaused(false), 6000);
  }, []);

  const scrollByCard = useCallback((dir: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector<HTMLElement>('[data-cert-item]');
    const step = card ? card.offsetWidth + 20 : track.clientWidth * 0.8;
    const max = track.scrollWidth - track.clientWidth;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Wrap around at both ends so autoplay loops forever.
    if (dir === 1 && track.scrollLeft >= max - 8) {
      track.scrollTo({ left: 0, behavior: reduced ? 'auto' : 'smooth' });
    } else if (dir === -1 && track.scrollLeft <= 8) {
      track.scrollTo({ left: max, behavior: reduced ? 'auto' : 'smooth' });
    } else {
      track.scrollBy({ left: dir * step, behavior: reduced ? 'auto' : 'smooth' });
    }
  }, []);

  // Slow autoplay; off for reduced motion, while paused, or while the
  // lightbox is open.
  useEffect(() => {
    if (paused || openIndex !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => scrollByCard(1), 3500);
    return () => window.clearInterval(id);
  }, [paused, openIndex, scrollByCard]);

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  const withImages = certifications.filter((c) => c.imageUrl);
  const current = openIndex !== null ? withImages[openIndex] : undefined;

  const close = useCallback(() => {
    setOpenIndex(null);
    // Return focus to the card that opened the lightbox.
    triggerRef.current?.focus();
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      setOpenIndex((i) => (i === null ? i : (i + dir + withImages.length) % withImages.length));
    },
    [withImages.length]
  );

  useEffect(() => {
    if (!current) return;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Tab') {
        // Keep focus inside the dialog (close / prev / next buttons).
        const dialog = document.getElementById('certificate-lightbox');
        const focusables = dialog?.querySelectorAll<HTMLElement>('button');
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [current, close, step]);

  return (
    <>
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={t.certificatesScroll}
        className="relative mt-8 min-w-0 max-w-full"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={pauseThenResume}
        onPointerDown={pauseThenResume}
      >
        <div className="mb-4 flex items-center justify-end gap-2">
          <button
            type="button"
            aria-label={t.previousCertificate}
            onClick={() => {
              pauseThenResume();
              scrollByCard(-1);
            }}
            className="grid h-11 w-11 place-items-center rounded-full border border-border-strong bg-surface text-lg transition-colors duration-200 hover:border-accent hover:text-accent-text"
          >
            ←
          </button>
          <button
            type="button"
            aria-label={t.nextCertificate}
            onClick={() => {
              pauseThenResume();
              scrollByCard(1);
            }}
            className="grid h-11 w-11 place-items-center rounded-full border border-border-strong bg-surface text-lg transition-colors duration-200 hover:border-accent hover:text-accent-text"
          >
            →
          </button>
        </div>
        <ul
          ref={trackRef}
          data-certificate-track="true"
          onScroll={(e) => {
            const track = e.currentTarget;
            const card = track.querySelector<HTMLElement>('[data-cert-item]');
            if (card) setActive(Math.round(track.scrollLeft / (card.offsetWidth + 20)));
          }}
          className="no-scrollbar flex max-w-full snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain scroll-smooth pb-2"
        >
          {certifications.map((c) => {
            const title = pick(c.name, lang);
            const imageIndex = c.imageUrl ? withImages.indexOf(c) : -1;
            const card = (
              <>
                {c.imageUrl ? (
                  <img
                    src={c.imageUrl}
                    alt={`${t.certificateAlt}: ${title} — ${c.issuer}`}
                    loading="lazy"
                    className="aspect-[4/3] w-full border-b border-border bg-white object-contain"
                  />
                ) : (
                  <span className="grid aspect-[4/3] w-full place-items-center border-b border-border bg-surface">
                    <IssuerMedallion issuer={c.issuer} className="h-20 w-20 text-accent-text" />
                  </span>
                )}
                <span className="block p-4">
                  <span className="block break-words font-display font-semibold leading-snug">
                    {title}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-x-3 font-mono text-xs uppercase tracking-wider">
                    <span className="min-w-0 break-words font-medium text-accent-text">
                      {c.issuer}
                    </span>
                    {pick(c.date, lang) && <span className="text-faint">{pick(c.date, lang)}</span>}
                  </span>
                </span>
              </>
            );
            return (
              <li
                key={`${pick(c.name, 'en')}-${c.sort}`}
                data-cert-item="true"
                className="w-[85%] min-w-0 shrink-0 snap-start sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.875rem)]"
              >
                {c.imageUrl ? (
                  <button
                    type="button"
                    data-certificate-card={pick(c.name, 'en')}
                    aria-haspopup="dialog"
                    aria-label={`${t.viewCertificate}: ${title}`}
                    onClick={(e) => {
                      triggerRef.current = e.currentTarget;
                      setOpenIndex(imageIndex);
                    }}
                    className="block h-full w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-[var(--shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {card}
                  </button>
                ) : (
                  <div className="h-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-surface">
                    {card}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
          {certifications.map((c, i) => (
            <span
              key={`${pick(c.name, 'en')}-dot`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === Math.min(active, certifications.length - 1)
                  ? 'w-6 bg-accent'
                  : 'w-1.5 bg-border-strong'
              }`}
            />
          ))}
        </div>
      </div>

      {current && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={close}>
          <div
            id="certificate-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${t.certificateAlt}: ${pick(current.name, lang)} — ${current.issuer}`}
            className="max-h-full w-full min-w-0 max-w-4xl overflow-auto rounded-2xl border border-border-strong bg-surface p-4 shadow-[var(--shadow)] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-start justify-between gap-4">
              <div>
                <p className="min-w-0 break-words font-display text-xl font-semibold leading-snug">
                  {pick(current.name, lang)}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs uppercase tracking-wider">
                  <span className="min-w-0 break-words font-medium text-accent-text">
                    {current.issuer}
                  </span>
                  {pick(current.date, lang) && (
                    <span className="text-faint">{pick(current.date, lang)}</span>
                  )}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label={t.closeCertificate}
                title={t.closeCertificate}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-xl leading-none transition-colors duration-200 hover:border-accent hover:text-accent-text"
              >
                ×
              </button>
            </div>
            <img
              src={current.imageUrl}
              alt={`${t.certificateAlt}: ${pick(current.name, lang)} — ${current.issuer}`}
              className="mt-4 w-full rounded-xl border border-border bg-white object-contain"
            />
            {withImages.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label={t.previousCertificate}
                  className="flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold transition-colors duration-200 hover:border-accent hover:text-accent-text sm:px-4 sm:text-base"
                >
                  ← {t.previousCertificate}
                </button>
                <span className="font-mono text-sm text-faint">
                  {(openIndex ?? 0) + 1} / {withImages.length}
                </span>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label={t.nextCertificate}
                  className="flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold transition-colors duration-200 hover:border-accent hover:text-accent-text sm:px-4 sm:text-base"
                >
                  {t.nextCertificate} →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
