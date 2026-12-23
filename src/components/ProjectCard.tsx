import { useState } from 'react';
import type { Lang, Project } from '../types';
import { uiText } from '../i18n';
import { pick, pickList } from '../lib/content';
import { ArrowUpRightIcon, ChevronDownIcon, GithubIcon } from './icons';

// One project as an editorial showcase row: real screenshot in a
// browser frame, number + category label, problem, mono stack list,
// working Live/Code buttons and an expandable case study.
// The first project is featured (larger screenshot), the rest
// alternate sides on desktop. DOM order is always image then text,
// so mobile reads screenshot first, then the story.
export default function ProjectCard({
  project,
  lang,
  index = 0,
  featured = false,
}: {
  project: Project;
  lang: Lang;
  index?: number;
  featured?: boolean;
}) {
  const t = uiText(lang);
  const [expanded, setExpanded] = useState(false);
  const features = pickList(project.features, lang);
  const limits = pick(project.limits, lang);
  const reverse = !featured && index % 2 === 0 && index > 0;
  const category =
    project.slug === 'sayara'
      ? t.kindSaas
      : project.slug === 'vera'
        ? t.kindEcommerce
        : project.slug === 'injaz'
          ? t.kindPwa
          : t.kindProject;
  const host = project.liveUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');

  return (
    <article
      className={`grid min-w-0 grid-cols-1 items-center gap-8 lg:gap-14 ${
        featured ? 'lg:grid-cols-12' : 'lg:grid-cols-12'
      }`}
    >
      {/* Screenshot in a browser frame */}
      <div
        className={`min-w-0 max-w-full ${featured ? 'lg:col-span-7' : 'lg:col-span-6'} ${reverse ? 'lg:order-2' : ''}`}
      >
        <div className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow)] transition-transform duration-300 hover:-translate-y-1">
          <div className="flex min-w-0 items-center gap-3 border-b border-border bg-surface-2/70 px-4 py-2.5">
            <span className="flex shrink-0 gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
              <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
              <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            </span>
            <span className="min-w-0 flex-1 truncate rounded-md bg-bg/60 px-2.5 py-0.5 font-mono text-[0.7rem] text-faint">
              {host}
            </span>
          </div>
          {project.image && (
            <div className="overflow-hidden">
              <img
                src={project.image}
                alt={pick(project.imageAlt, lang)}
                loading="lazy"
                className="aspect-[16/10] w-full max-w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Story */}
      <div
        className={`min-w-0 max-w-full ${featured ? 'lg:col-span-5' : 'lg:col-span-6'} ${reverse ? 'lg:order-1' : ''}`}
      >
        <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-accent-text sm:tracking-[0.18em]">
          <span>{String(index + 1).padStart(2, '0')}</span>
          <span className="h-px w-8 shrink-0 bg-accent" aria-hidden="true" />
          <span className="min-w-0 break-words">{category}</span>
        </p>
        <h3
          className={`mt-4 break-words font-semibold ${featured ? 'text-[clamp(2rem,9vw,2.5rem)] sm:text-5xl' : 'text-[clamp(1.75rem,8vw,2rem)] sm:text-4xl'}`}
        >
          {project.name}
        </h3>
        <p className="mt-2 break-words font-display text-lg font-medium text-accent-text">
          {pick(project.title, lang)}
        </p>
        <p className="mt-4 max-w-xl break-words leading-relaxed text-muted">
          {pick(project.problem, lang)}
        </p>

        <p
          className="mt-5 break-words font-mono text-[0.8rem] leading-relaxed text-faint [overflow-wrap:anywhere]"
          aria-label="Stack"
        >
          {project.stack.join('  ·  ')}
        </p>

        {expanded && (
          <div className="mt-6 min-w-0 space-y-5 border-l-2 border-accent bg-surface/60 py-1 pl-4 pr-3 sm:pl-5 sm:pr-4">
            {features.length > 0 && (
              <div>
                <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-text">
                  {t.whatIBuilt}
                </h4>
                <ul className="mt-2.5 space-y-1.5 text-muted">
                  {features.map((f) => (
                    <li key={f} className="flex min-w-0 gap-2.5">
                      <span
                        className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-text">
                {t.mainChallenge}
              </h4>
              <p className="mt-2 break-words leading-relaxed text-muted">
                {pick(project.challenge, lang)}
              </p>
            </div>
            {limits && (
              <div>
                <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-text">
                  {t.honestLimits}
                </h4>
                <p className="mt-2 break-words leading-relaxed text-muted">{limits}</p>
              </div>
            )}
          </div>
        )}

        <div className="mt-7 flex max-w-full flex-wrap items-center gap-3">
          {project.liveUrl && (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-center font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong"
            >
              {t.liveDemo}
              <ArrowUpRightIcon />
            </a>
          )}
          {project.codeUrl && (
            <a
              href={project.codeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full border border-border-strong px-5 text-center font-semibold transition-colors duration-200 hover:border-accent hover:text-accent-text"
            >
              <GithubIcon className="h-4.5 w-4.5" />
              {t.code}
            </a>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            className="inline-flex min-h-11 max-w-full cursor-pointer items-center justify-center gap-1.5 px-2 text-center font-semibold text-accent-text transition-colors duration-200 hover:text-text"
          >
            {expanded ? t.hideCaseStudy : t.caseStudy}
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>
    </article>
  );
}
