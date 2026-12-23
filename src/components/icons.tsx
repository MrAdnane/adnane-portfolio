// Small inline SVG icons (stroke style, currentColor). No icon font,
// no emoji — each icon inherits the colour of its parent. Skill icons
// are the exception: real coloured brand marks from simple-icons
// (self-hosted npm dependency, named imports so only the icons used
// here ship in the bundle — no CDN hotlink).
import { useEffect, useState, type ReactNode } from 'react';
import { resolveSkillIconSlug, skillIconCdnUrl } from '../lib/skillIcons';
import {
  siCplusplus,
  siCss,
  siExpress,
  siGit,
  siGithub,
  siHtml5,
  siJavascript,
  siLaravel,
  siMongodb,
  siMysql,
  siNodedotjs,
  siPhp,
  siPython,
  siReact,
} from 'simple-icons';

interface IconProps {
  className?: string;
}

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  viewBox: '0 0 24 24',
  'aria-hidden': true,
} as const;

export function ArrowRightIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 12h15M13 5l7 7-7 7" />
    </svg>
  );
}

export function ArrowUpRightIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M6 18 18 6M8 6h10v10" />
    </svg>
  );
}

export function DownloadIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 4v11M6.5 10.5 12 16l5.5-5.5M4.5 20h15" />
    </svg>
  );
}

export function ChevronDownIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="m5 9 7 7 7-7" />
    </svg>
  );
}

export function SunIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4 19 19M19 5l-1.6 1.6M6.6 17.4 5 19" />
    </svg>
  );
}

export function MoonIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z" />
    </svg>
  );
}

export function MenuIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}

export function CloseIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function MailIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

export function PhoneIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M5.5 3.5h3l1.5 4.5-2 1.8a12.5 12.5 0 0 0 6.2 6.2l1.8-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3.5 5.7a2 2 0 0 1 2-2.2Z" />
    </svg>
  );
}

export function PinIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z" />
      <circle cx="12" cy="10.5" r="2.4" />
    </svg>
  );
}

export function AwardIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="9.5" r="5.5" />
      <path d="m8.8 14-1.6 6.5L12 17.8l4.8 2.7L15.2 14" />
    </svg>
  );
}

export function GithubIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
    </svg>
  );
}

export function LinkedinIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

export function ArrowUpIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  );
}

// Real coloured brand icons (simple-icons paths, official hex).
// Express and GitHub are monochrome brands: they follow the theme text
// colour so they stay visible on dark and light tiles alike.
const BRAND_ICONS: Record<string, { path: string; color: string }> = {
  JavaScript: { path: siJavascript.path, color: '#F7DF1E' },
  HTML5: { path: siHtml5.path, color: '#E34F26' },
  CSS3: { path: siCss.path, color: '#1572B6' },
  PHP: { path: siPhp.path, color: '#777BB4' },
  Python: { path: siPython.path, color: '#3776AB' },
  'C++': { path: siCplusplus.path, color: '#00599C' },
  React: { path: siReact.path, color: '#61DAFB' },
  'Node.js': { path: siNodedotjs.path, color: '#5FA04E' },
  Express: { path: siExpress.path, color: 'var(--text)' },
  Laravel: { path: siLaravel.path, color: '#FF2D20' },
  MySQL: { path: siMysql.path, color: '#4479A1' },
  MongoDB: { path: siMongodb.path, color: '#47A248' },
  Git: { path: siGit.path, color: '#F05032' },
  GitHub: { path: siGithub.path, color: 'var(--text)' },
};

// Non-brand skills keep a clean amber line mark (inherits currentColor
// from the tile, which is the accent colour).
const SKILL_PATHS: Record<string, ReactNode> = {
  'Responsive design': (
    <>
      <rect x="3" y="5" width="13" height="10" rx="1.5" />
      <path d="M7.5 19h4M9.5 15v4" />
      <rect x="16.5" y="10" width="5" height="9.5" rx="1.2" />
    </>
  ),
  'REST APIs': <path d="M4 8h13M14 4.5 17.5 8 14 11.5M20 16H7M10 12.5 6.5 16 10 19.5" />,
  JWT: (
    <>
      <circle cx="8" cy="14.5" r="4.5" />
      <path d="m11.2 11.3 8.3-8.3M16.5 6.5l3 3M13.8 9.2l2.4 2.4" />
    </>
  ),
};

const BUNDLED_BY_LOWER: Record<string, { path: string; color: string }> = Object.fromEntries(
  Object.entries(BRAND_ICONS).map(([k, v]) => [k.toLowerCase(), v])
);

/**
 * Skill logo, resolved automatically from the skill name:
 * bundled brand mark first (self-hosted), then the simple-icons CDN
 * by slug, then the amber line mark when no logo exists.
 * onIconStatus reports 'ok' | 'missing' for the admin preview note.
 */
export function SkillIcon({
  name,
  className = 'h-[1.375rem] w-[1.375rem]',
  onIconStatus,
}: {
  name: string;
  className?: string;
  onIconStatus?: (name: string, status: 'ok' | 'missing') => void;
}) {
  const brand = BRAND_ICONS[name] ?? BUNDLED_BY_LOWER[name.trim().toLowerCase()];
  const slug = brand ? null : resolveSkillIconSlug(name);
  const [cdnFailed, setCdnFailed] = useState(false);
  useEffect(() => {
    setCdnFailed(false);
  }, [slug]);
  if (brand) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        aria-hidden="true"
        data-skill-icon={name}
        data-brand-color={brand.color}
      >
        {name.trim().toLowerCase() === 'javascript' ? (
          // Yellow on a dark tile so it keeps contrast in light mode too.
          <>
            <rect x="0.5" y="0.5" width="23" height="23" rx="4.5" fill="#16161a" />
            <path d={brand.path} fill={brand.color} transform="translate(2.7 2.7) scale(0.775)" />
          </>
        ) : (
          <path d={brand.path} fill={brand.color} />
        )}
      </svg>
    );
  }
  if (slug && !cdnFailed) {
    return (
      <img
        src={skillIconCdnUrl(slug)}
        alt=""
        loading="lazy"
        className={`${className} object-contain`}
        data-skill-icon={name}
        data-icon-slug={slug}
        data-icon-source="cdn"
        onLoad={() => onIconStatus?.(name, 'ok')}
        onError={() => {
          setCdnFailed(true);
          onIconStatus?.(name, 'missing');
        }}
      />
    );
  }
  return (
    <svg
      {...base}
      className={className}
      data-skill-icon={name}
      {...(slug ? { 'data-icon-slug': slug, 'data-icon-source': 'fallback' } : {})}
    >
      {SKILL_PATHS[name] ?? <path d="m5 12.5 4.5 4.5L19 7.5" />}
    </svg>
  );
}

// Issuer medallion for certifications: an original seal with the
// issuer's initials. It is a badge, never a fake certificate image.
const ISSUER_INITIALS: Record<string, string> = {
  Web4jobs: 'W4',
  'Qwasar Silicon Valley': 'Q',
  IBM: 'IBM',
};

export function IssuerMedallion({
  issuer,
  className = 'h-12 w-12',
}: {
  issuer: string;
  className?: string;
}) {
  const initials =
    ISSUER_INITIALS[issuer] ??
    issuer
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  const fontSize = initials.length >= 3 ? 6.2 : initials.length === 2 ? 8 : 10.5;
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label={issuer}
      data-issuer-medallion={issuer}
    >
      <path
        d="m8.2 16.8-1.7 5.4 3-1.9 2.5 2.2v-5.7M15.8 16.8l1.7 5.4-3-1.9L12 22.5v-5.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.75"
      />
      <circle
        cx="12"
        cy="10.5"
        r="8.6"
        fill="var(--surface-2, transparent)"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray="2.2 1.8"
      />
      <circle
        cx="12"
        cy="10.5"
        r="6.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        opacity="0.8"
      />
      <text
        x="12"
        y="10.5"
        dy="0.36em"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
        fontSize={fontSize}
      >
        {initials}
      </text>
    </svg>
  );
}
