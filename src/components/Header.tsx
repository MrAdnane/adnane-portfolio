import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../types';
import { LANGS } from '../types';
import { uiText } from '../i18n';
import { CloseIcon, MenuIcon, MoonIcon, SunIcon } from './icons';
import Logo from './Logo';

interface Props {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  theme: 'dark' | 'light';
  onThemeChange: (theme: 'dark' | 'light') => void;
  admin?: boolean;
}

// One header for every screen: exactly one language control and one
// theme toggle. The header keeps the navy identity in both themes.
// The mobile menu opens under its button (right side), closes with
// Escape and returns focus to the button.
export default function Header({ lang, onLangChange, theme, onThemeChange, admin }: Props) {
  const t = uiText(lang);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('home');
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Highlight the nav item of the section currently on screen.
  useEffect(() => {
    if (admin || typeof IntersectionObserver === 'undefined') return;
    const sections = ['home', 'projects', 'skills', 'experience', 'about', 'contact']
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-35% 0px -55% 0px' },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [admin]);

  const links = admin
    ? [{ href: '/', id: '', label: t.adminBackToSite }]
    : [
        { href: '/#home', id: 'home', label: t.navHome },
        { href: '/#projects', id: 'projects', label: t.navProjects },
        { href: '/#skills', id: 'skills', label: t.navSkills },
        { href: '/#experience', id: 'experience', label: t.navExperience },
        { href: '/#about', id: 'about', label: t.navAbout },
        { href: '/#contact', id: 'contact', label: t.navContact },
      ];

  return (
    <header className="on-navy fixed inset-x-0 top-0 z-40 border-b border-border/70 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.6)]">
      <div className="mx-auto flex h-16 min-w-0 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <a href="/" className="group flex min-h-11 min-w-0 items-center" aria-label="Adnane Mouloudi — home">
          <span className="shrink-0 transition-opacity duration-200 group-hover:opacity-85">
            <Logo className="text-[0.92rem] min-[400px]:text-[1.05rem] sm:text-lg" />
          </span>
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              aria-current={active === l.id && l.id ? 'true' : undefined}
              className={`relative flex min-h-11 items-center px-3 text-sm font-medium transition-colors duration-200 after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:rounded-full after:bg-accent after:transition-opacity after:duration-200 ${
                active === l.id && l.id
                  ? 'text-text after:opacity-100'
                  : 'text-muted after:opacity-0 hover:text-text hover:after:opacity-60'
              }`}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            className="flex rounded-full border border-border-strong/80 bg-surface/70 p-1"
            role="group"
            aria-label={t.languageLabel}
          >
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => onLangChange(l)}
                aria-pressed={lang === l}
                className={`min-h-10 rounded-full px-2 font-mono text-xs font-semibold uppercase tracking-wider transition-colors duration-200 sm:px-3 ${
                  lang === l
                    ? 'bg-accent text-accent-ink'
                    : 'text-muted hover:text-text'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? t.themeToLight : t.themeToDark}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border-strong/80 bg-surface/70 text-muted sm:h-11 sm:w-11 transition-colors duration-200 hover:border-accent hover:text-accent-text"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? t.closeMenu : t.menu}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border-strong/80 bg-surface/70 text-text sm:h-11 sm:w-11 transition-colors duration-200 hover:border-accent lg:hidden"
          >
            {open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-border/70 px-4 py-3 lg:hidden"
          aria-label="Mobile"
        >
          {links.map((l, i) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-display text-lg font-medium text-text transition-colors duration-200 hover:bg-surface"
            >
              <span className="font-mono text-xs font-semibold text-accent-text">
                {String(i + 1).padStart(2, '0')}
              </span>
              {l.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
