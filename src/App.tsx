import { useEffect, useState, type ReactNode } from 'react';
import type { Content, Lang } from './types';
import { uiText } from './i18n';
import { fallbackContent, isLang, normalizeContent, pick, whatsappLink } from './lib/content';
import { applyAccent } from './lib/accents';
import Header from './components/Header';
import Logo from './components/Logo';
import ProjectCard from './components/ProjectCard';
import ContactForm from './components/ContactForm';
import Certifications from './components/Certifications';
import ErrorBoundary from './components/ErrorBoundary';
import Admin from './components/Admin';
import Reveal from './components/Reveal';
import {
  ArrowRightIcon,
  ArrowUpIcon,
  DownloadIcon,
  GithubIcon,
  LinkedinIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
  SkillIcon,
} from './components/icons';

type Theme = 'dark' | 'light';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem('adnane-lang');
    if (isLang(saved)) return saved;
  } catch {
    /* defaults below */
  }
  return 'en';
}

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('adnane-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* defaults below */
  }
  return 'dark';
}

// Section header: mono eyebrow with number + rule, display title, intro.
function SectionHead({
  num,
  eyebrow,
  title,
  intro,
}: {
  num: string;
  eyebrow: string;
  title: string;
  intro?: string;
}) {
  return (
    <Reveal>
      <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-text sm:tracking-[0.2em]">
        <span>{num}</span>
        <span className="h-px w-8 shrink-0 bg-accent sm:w-10" aria-hidden="true" />
        <span className="min-w-0 break-words">{eyebrow}</span>
      </p>
      <h2 className="mt-4 break-words text-[clamp(2rem,9vw,2.5rem)] font-semibold sm:text-5xl">
        {title}
      </h2>
      {intro && (
        <p className="mt-4 max-w-2xl break-words text-lg leading-relaxed text-muted">{intro}</p>
      )}
    </Reveal>
  );
}

function SubHead({ children }: { children: ReactNode }) {
  return (
    <h3 className="flex min-w-0 items-center gap-3 break-words text-2xl font-semibold">
      <span className="h-6 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </h3>
  );
}

// Back-to-top: appears after scrolling, bottom-right stacked above
// the WhatsApp button with a gap, so the two never overlap.
function BackToTop({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      }}
      className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-5 z-40 grid h-12 w-12 place-items-center rounded-full border border-border-strong bg-surface text-accent-text shadow-[var(--shadow)] transition-all duration-200 hover:border-accent ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <ArrowUpIcon />
    </button>
  );
}

export default function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  // Start from the bundled seed so first paint is already correct,
  // then replace with live database content when the API answers.
  const [content, setContent] = useState<Content>(fallbackContent);
  const [apiLive, setApiLive] = useState(false);
  const t = uiText(lang);
  const path = window.location.pathname;
  const isAdmin = path === '/admin' || path.startsWith('/admin/');
  const isHome = path === '/' || path === '/index.html';

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('adnane-lang', lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('adnane-theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  // Accent preset from the profile (Admin → Profile). The cached
  // value already painted via index.html; this syncs the database
  // choice and refreshes the cache for the next visit.
  useEffect(() => {
    applyAccent(content.profile.accent);
  }, [content.profile.accent]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/content')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((raw) => {
        if (cancelled) return;
        setContent(normalizeContent(raw, fallbackContent));
        setApiLive(true);
      })
      .catch(() => {
        // API down: the seed content stays. Never a blank page.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const p = content.profile;
  const cvHref = apiLive
    ? `/api/cv/${lang === 'fr' ? 'fr' : 'en'}`
    : lang === 'fr'
      ? '/cv/CV_Adnane_Mouloudi_FR.pdf'
      : '/cv/CV_Adnane_Mouloudi_EN.pdf';
  const wa = p.whatsappEnabled ? whatsappLink(p.phone) : '';

  const contactRows = [
    { icon: <MailIcon />, label: t.emailLabel, value: p.email, href: `mailto:${p.email}` },
    ...(p.phone
      ? [
          {
            icon: <PhoneIcon />,
            label: t.phoneLabel,
            value: p.phone,
            href: `tel:${p.phone.replace(/\s/g, '')}`,
          },
        ]
      : []),
    { icon: <GithubIcon />, label: 'GitHub', value: 'github.com/MrAdnane', href: p.github },
    {
      icon: <LinkedinIcon />,
      label: 'LinkedIn',
      value: 'linkedin.com/in/adnane-mouloudi',
      href: p.linkedin,
    },
    { icon: <PinIcon />, label: t.locationLabel, value: pick(p.location, lang), href: '' },
  ];

  return (
    <div className="min-h-screen min-w-0 overflow-x-clip bg-bg text-text">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-5 focus:py-2.5 focus:font-semibold focus:text-accent-ink"
      >
        {t.skipToContent}
      </a>
      <Header
        lang={lang}
        onLangChange={setLang}
        theme={theme}
        onThemeChange={setTheme}
        admin={isAdmin}
      />

      {isAdmin ? (
        <ErrorBoundary message={t.sectionError}>
          <Admin lang={lang} />
        </ErrorBoundary>
      ) : !isHome ? (
        <main id="main" className="mx-auto max-w-3xl px-4 pb-24 pt-40 text-center">
          <p className="font-mono text-sm font-semibold uppercase tracking-[0.2em] text-accent-text">
            404
          </p>
          <h1 className="mt-4 break-words text-[clamp(2.25rem,11vw,3rem)] font-semibold">
            {t.notFoundTitle}
          </h1>
          <p className="mt-4 text-lg text-muted">{t.notFoundText}</p>
          <a
            href="/"
            className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong"
          >
            {t.backHome}
            <ArrowRightIcon />
          </a>
        </main>
      ) : (
        <main id="main">
          {/* Hero: name, headline and buttons first on mobile,
              portrait after — never a full-screen photo. */}
          <section id="home" className="relative overflow-hidden">
            <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-24 sm:px-6 sm:pt-28 lg:pb-14 lg:pt-[5.5rem]">
              <div className="grid min-w-0 grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-8">
                <div className="min-w-0 max-w-full lg:col-span-7">
                  <p className="flex w-fit max-w-full items-start gap-2.5 rounded-3xl border border-border-strong/70 bg-surface/80 py-2 pl-3.5 pr-4 text-sm font-medium leading-snug text-muted sm:items-center sm:rounded-full sm:py-1.5">
                    <span
                      className="availability-dot mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400 sm:mt-0"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-words">{pick(p.availability, lang)}</span>
                  </p>
                  <h1 className="mt-6 max-w-full break-words text-[clamp(2.45rem,11.5vw,3.5rem)] font-bold leading-[1.02] sm:text-6xl lg:text-7xl">
                    {p.name}
                  </h1>
                  <p className="mt-4 max-w-full break-words font-display text-[clamp(1.45rem,6.5vw,1.875rem)] font-semibold leading-tight text-accent-text sm:text-3xl">
                    {pick(p.headline, lang)}
                  </p>
                  <p className="mt-5 max-w-xl break-words text-lg leading-relaxed text-muted">
                    {pick(p.tagline, lang)}
                  </p>
                  <div className="mt-8 flex max-w-full flex-wrap items-center gap-3">
                    <a
                      href="#projects"
                      className="inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-center font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong sm:px-6"
                    >
                      {t.viewProjects}
                      <ArrowRightIcon />
                    </a>
                    <a
                      href="#contact"
                      className="inline-flex min-h-12 max-w-full items-center justify-center rounded-full border border-border-strong px-5 text-center font-semibold transition-colors duration-200 hover:border-accent hover:text-accent-text sm:px-6"
                    >
                      {t.contactMe}
                    </a>
                    <a
                      href={cvHref}
                      download
                      className="inline-flex min-h-12 max-w-full items-center justify-center gap-2 px-2 text-center font-semibold text-muted transition-colors duration-200 hover:text-accent-text"
                    >
                      <DownloadIcon />
                      {t.downloadCv}
                    </a>
                  </div>
                  <div className="mt-8 flex max-w-full flex-wrap items-center gap-2">
                    {[
                      { href: p.github, label: 'GitHub', icon: <GithubIcon /> },
                      { href: p.linkedin, label: 'LinkedIn', icon: <LinkedinIcon /> },
                      { href: `mailto:${p.email}`, label: t.emailLabel, icon: <MailIcon /> },
                    ].map((s) => (
                      <a
                        key={s.label}
                        href={s.href}
                        {...(s.href.startsWith('http')
                          ? { target: '_blank', rel: 'noreferrer' }
                          : {})}
                        aria-label={s.label}
                        title={s.label}
                        className="grid h-11 w-11 place-items-center rounded-full border border-border text-muted transition-colors duration-200 hover:border-accent hover:text-accent-text"
                      >
                        {s.icon}
                      </a>
                    ))}
                  </div>
                </div>

                <div className="min-w-0 max-w-full lg:col-span-5">
                  <div className="relative mx-auto w-[calc(100%-1rem)] max-w-[23rem] sm:max-w-sm lg:ml-auto lg:mr-4 lg:w-full lg:max-w-[25rem]">
                    <div
                      className="absolute inset-0 translate-x-3 translate-y-3 rounded-b-3xl rounded-t-[10rem] border-2 border-accent/70 sm:translate-x-4 sm:translate-y-4"
                      aria-hidden="true"
                    />
                    <img
                      src={p.photoUrl}
                      alt={t.photoAlt}
                      className="relative aspect-[4/5] w-full max-w-full rounded-b-3xl rounded-t-[10rem] border border-border-strong object-cover shadow-[var(--shadow)]"
                    />
                  </div>
                </div>
              </div>

              {/* Fact strip: one divided row, not four boxy cards. */}
              <dl className="mt-16 grid min-w-0 grid-cols-2 border-y border-border lg:mt-14 lg:grid-cols-4">
                {[
                  [t.heroFactAvailability, t.heroFactAvailabilityValue],
                  [t.heroFactFocus, t.heroFactFocusValue],
                  [t.heroFactProjects, t.heroFactProjectsValue],
                  [t.heroFactTests, t.heroFactTestsValue],
                ].map(([label, value], i) => (
                  <div
                    key={label}
                    className={`min-w-0 break-words px-2 py-6 sm:px-6 ${i > 0 ? 'border-l border-border' : ''} ${
                      i === 2 ? 'max-lg:border-l-0 max-lg:border-t max-lg:border-border' : ''
                    } ${i === 3 ? 'max-lg:border-t max-lg:border-border' : ''} ${i === 0 ? 'sm:pl-0' : ''}`}
                  >
                    <dt className="break-words font-mono text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-faint sm:text-[0.7rem] sm:tracking-[0.18em]">
                      {label}
                    </dt>
                    <dd className="mt-1.5 break-words font-display text-base font-semibold leading-snug sm:text-lg">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section id="projects" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <SectionHead
              num="01"
              eyebrow={t.navProjects}
              title={t.projectsTitle}
              intro={t.projectsIntro}
            />
            <ErrorBoundary message={t.sectionError}>
              <div className="mt-6 divide-y divide-border">
                {content.projects.map((project, i) => (
                  <Reveal key={project.slug} className="py-14 first:pt-10 last:pb-2">
                    <ProjectCard project={project} lang={lang} index={i} featured={i === 0} />
                  </Reveal>
                ))}
              </div>
            </ErrorBoundary>
          </section>

          <section id="skills" className="border-y border-border bg-surface/40">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
              <SectionHead
                num="02"
                eyebrow={t.navSkills}
                title={t.skillsTitle}
                intro={t.skillsIntro}
              />
              <ErrorBoundary message={t.sectionError}>
                <div className="mt-14 grid min-w-0 grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
                  {content.skills.map((group, i) => (
                    <Reveal key={pick(group.title, 'en')} delay={i * 80}>
                      <p className="font-mono text-xs font-semibold text-accent-text">
                        {String(i + 1).padStart(2, '0')}
                      </p>
                      <h3 className="mt-2 border-t-2 border-accent pt-4 text-xl font-semibold">
                        {pick(group.title, lang)}
                      </h3>
                      <ul className="mt-2 divide-y divide-border">
                        {group.items.map((item) => (
                          <li
                            key={item}
                            className="flex min-w-0 items-center gap-3 py-2.5 font-medium"
                          >
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[0.65rem] border border-border bg-surface text-accent-text">
                              <SkillIcon name={item} />
                            </span>
                            <span className="min-w-0 break-words">{item}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-4 break-words text-sm leading-relaxed text-muted">
                        <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-accent-text">
                          {t.skillProof}
                        </span>
                        <br />
                        {pick(group.proof, lang)}
                      </p>
                    </Reveal>
                  ))}
                </div>
              </ErrorBoundary>
            </div>
          </section>

          <section id="experience" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <SectionHead
              num="03"
              eyebrow={t.navExperience}
              title={t.experienceTitle}
              intro={t.experienceIntro}
            />
            <ErrorBoundary message={t.sectionError}>
              <ol className="relative mt-14 min-w-0 space-y-0 border-l border-border-strong/70 pl-6 sm:pl-10 lg:ml-2">
                {content.experience.map((e) => (
                  <li
                    key={`${e.place}-${pick(e.period, 'en')}`}
                    className="relative min-w-0 pb-10 last:pb-0"
                  >
                    <span
                      className="absolute -left-6 top-1.5 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-bg bg-accent ring-1 ring-accent sm:-left-10"
                      aria-hidden="true"
                    />
                    <Reveal>
                      <div className="grid min-w-0 grid-cols-1 gap-1 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
                        <p className="min-w-0 break-words pt-1 font-mono text-sm font-medium text-faint">
                          {pick(e.period, lang)}
                        </p>
                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                            <h3 className="min-w-0 break-words text-xl font-semibold">
                              {pick(e.title, lang)}
                            </h3>
                            <span className="max-w-full break-words rounded-full border border-accent/60 px-2.5 py-0.5 font-mono text-[0.7rem] font-semibold uppercase tracking-wider text-accent-text">
                              {e.kind === 'training'
                                ? t.kindTraining
                                : e.kind === 'internship'
                                  ? t.kindInternship
                                  : t.kindJob}
                            </span>
                          </div>
                          <p className="mt-1 break-words font-display font-medium text-accent-text">
                            {e.place}
                          </p>
                          <p className="mt-2 max-w-2xl break-words leading-relaxed text-muted">
                            {pick(e.detail, lang)}
                          </p>
                        </div>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ol>
            </ErrorBoundary>

            <div className="mt-20 grid min-w-0 grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-16">
              <Reveal>
                <SubHead>{t.educationTitle}</SubHead>
                <ol className="mt-6 divide-y divide-border border-y border-border">
                  {content.education.map((e) => (
                    <li key={pick(e.title, 'en')} className="min-w-0 py-5">
                      <p className="break-words font-display text-lg font-semibold leading-snug">
                        {pick(e.title, lang)}
                      </p>
                      <p className="mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-1 font-mono text-sm">
                        <span className="min-w-0 break-words font-medium text-accent-text">
                          {pick(e.place, lang)}
                        </span>
                        <span className="text-faint">{pick(e.period, lang)}</span>
                      </p>
                      <p className="mt-2 break-words leading-relaxed text-muted">
                        {pick(e.detail, lang)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Reveal>

              <div className="min-w-0 space-y-14">
                <Reveal>
                  <SubHead>{t.languagesTitle}</SubHead>
                  <ul className="mt-6 divide-y divide-border border-y border-border">
                    {content.languages.map((l) => (
                      <li
                        key={pick(l.name, 'en')}
                        className="flex min-w-0 items-center justify-between gap-4 py-3.5"
                      >
                        <span className="min-w-0 break-words font-medium">
                          {pick(l.name, lang)}
                        </span>
                        <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 font-mono text-xs font-semibold text-accent-text">
                          {pick(l.level, lang)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              </div>
            </div>

            <div className="mt-20">
              <Reveal>
                <SubHead>{t.certificationsTitle}</SubHead>
                <p className="mt-3 max-w-2xl break-words leading-relaxed text-muted">
                  {t.certificationsIntro}
                </p>
              </Reveal>
              <ErrorBoundary message={t.sectionError}>
                <Certifications certifications={content.certifications} lang={lang} />
              </ErrorBoundary>
            </div>
          </section>

          <section id="about" className="border-y border-border bg-surface/40">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
              <SectionHead num="04" eyebrow={t.navAbout} title={t.aboutTitle} />
              <div className="mt-12 grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-12">
                <Reveal className="lg:col-span-5">
                  <blockquote className="break-words border-l-2 border-accent pl-5 font-display text-[clamp(1.7rem,7vw,2.25rem)] font-semibold leading-snug sm:pl-6 sm:text-4xl">
                    {t.aboutQuote}
                  </blockquote>
                  <p className="mt-6 break-words pl-5 font-mono text-sm text-faint sm:pl-6">
                    — {p.name}
                  </p>
                </Reveal>
                <Reveal className="lg:col-span-7" delay={100}>
                  <p className="max-w-2xl break-words text-lg leading-relaxed text-muted">
                    {pick(p.about, lang)}
                  </p>
                  <div className="mt-8 flex max-w-full flex-wrap gap-3">
                    <a
                      href="#contact"
                      className="inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-center font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong sm:px-6"
                    >
                      {t.contactMe}
                      <ArrowRightIcon />
                    </a>
                    <a
                      href={cvHref}
                      download
                      className="inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-full border border-border-strong px-5 text-center font-semibold transition-colors duration-200 hover:border-accent hover:text-accent-text sm:px-6"
                    >
                      <DownloadIcon />
                      {t.downloadCv}
                    </a>
                  </div>
                </Reveal>
              </div>
            </div>
          </section>

          <section id="contact" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <Reveal>
              <div className="on-navy relative min-w-0 overflow-hidden rounded-[2rem] border border-border px-5 py-12 shadow-[var(--shadow)] sm:px-10 lg:px-14 lg:py-16">
                <div
                  className="hero-grid pointer-events-none absolute inset-0 opacity-60"
                  aria-hidden="true"
                />
                <div className="relative">
                  <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-text sm:tracking-[0.2em]">
                    <span>05</span>
                    <span className="h-px w-8 shrink-0 bg-accent sm:w-10" aria-hidden="true" />
                    <span className="min-w-0 break-words">{t.navContact}</span>
                  </p>
                  <h2 className="mt-4 break-words text-[clamp(2rem,9vw,2.5rem)] font-semibold sm:text-5xl">
                    {t.contactTitle}
                  </h2>
                  <p className="mt-4 max-w-2xl break-words text-lg leading-relaxed text-muted">
                    {t.contactText}
                  </p>

                  <div className="mt-12 grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
                    <ErrorBoundary message={t.sectionError}>
                      <ContactForm lang={lang} />
                    </ErrorBoundary>
                    <div className="min-w-0">
                      <ul className="min-w-0 divide-y divide-border border-y border-border">
                        {contactRows.map((row) => (
                          <li
                            key={row.label}
                            className="flex min-w-0 items-center gap-3 py-4 sm:gap-4"
                          >
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border-strong/70 bg-surface text-accent-text">
                              {row.icon}
                            </span>
                            <span className="min-w-0">
                              <span className="block font-mono text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-faint">
                                {row.label}
                              </span>
                              {row.href ? (
                                <a
                                  href={row.href}
                                  {...(row.href.startsWith('http')
                                    ? { target: '_blank', rel: 'noreferrer' }
                                    : {})}
                                  className="block break-words font-semibold [overflow-wrap:anywhere] transition-colors duration-200 hover:text-accent-text"
                                >
                                  {row.value}
                                </a>
                              ) : (
                                <span className="block break-words font-semibold">{row.value}</span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <a
                        href={cvHref}
                        download
                        className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong"
                      >
                        <DownloadIcon />
                        {t.downloadCv}
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </section>
        </main>
      )}

      <footer className="on-navy border-t border-border">
        <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-8">
            <div className="min-w-0 max-w-full">
              <p className="flex min-w-0 items-center">
                <Logo className="text-xl" />
              </p>
              <p className="mt-3 max-w-sm break-words text-sm leading-relaxed text-muted">
                {pick(p.headline, lang)}
              </p>
            </div>
            <nav className="flex min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1" aria-label="Footer">
              {[
                ['/#home', t.navHome],
                ['/#projects', t.navProjects],
                ['/#skills', t.navSkills],
                ['/#experience', t.navExperience],
                ['/#about', t.navAbout],
                ['/#contact', t.navContact],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors duration-200 hover:text-accent-text"
                >
                  {label}
                </a>
              ))}
            </nav>
            <div className="flex max-w-full flex-wrap items-center gap-2">
              {[
                { href: p.github, label: 'GitHub', icon: <GithubIcon /> },
                { href: p.linkedin, label: 'LinkedIn', icon: <LinkedinIcon /> },
                { href: `mailto:${p.email}`, label: t.emailLabel, icon: <MailIcon /> },
              ].map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  {...(s.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                  aria-label={s.label}
                  title={s.label}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border-strong/70 text-muted transition-colors duration-200 hover:border-accent hover:text-accent-text"
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>
          <div className="mt-10 border-t border-border pb-8 pt-6">
            <p className="break-words text-sm text-faint">
              © {new Date().getFullYear()} {p.name} · {t.footerBuilt}
            </p>
          </div>
        </div>
      </footer>

      {!isAdmin && <BackToTop label={t.backToTop} />}

      {wa && !isAdmin && (
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          aria-label={t.whatsappLabel}
          title={t.whatsappLabel}
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] right-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-[#25d366] text-white shadow-[0_16px_32px_-12px_rgb(0_0_0/0.55)] transition-transform duration-200 hover:scale-105"
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current" aria-hidden="true">
            <path d="M17.5 14.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.14-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.5 0 1.47 1.07 2.9 1.22 3.1.15.2 2.11 3.22 5.1 4.51.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.58-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35ZM12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.82 9.82 0 1 1 8.38 4.63Zm0-21.6C5.5.2.16 5.54.16 12.1c0 2.1.55 4.14 1.59 5.95L.06 24l6.1-1.6a11.9 11.9 0 0 0 5.88 1.5h.01c6.55 0 11.89-5.34 11.89-11.9C23.94 5.54 18.6.2 12.05.2Z" />
          </svg>
        </a>
      )}
    </div>
  );
}
