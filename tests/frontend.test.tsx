// Frontend tests: server-render the real components in all three
// languages and check structure, translations and the safety net.
// (Layout itself still needs a human eye — see README checklist.)
import { describe, it, expect, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ui } from '../src/i18n';
import { fallbackContent, normalizeContent, pick, whatsappLink } from '../src/lib/content';
import Header from '../src/components/Header';
import ProjectCard from '../src/components/ProjectCard';
import { SkillIcon } from '../src/components/icons';
import { resolveSkillIconSlug, skillIconCdnUrl } from '../src/lib/skillIcons';
import type { Lang } from '../src/types';

let App: React.ComponentType;

beforeAll(async () => {
  // Minimal browser stubs so App can server-render.
  (globalThis as any).window = { location: { pathname: '/' } };
  (globalThis as any).localStorage = {
    getItem: () => null,
    setItem: () => {},
  };
  App = (await import('../src/App')).default;
});

describe('translations', () => {
  it('every UI string exists in EN, FR and DE, none empty', () => {
    const enKeys = Object.keys(ui.en).sort();
    for (const lang of ['fr', 'de'] as const) {
      expect(Object.keys(ui[lang]).sort()).toEqual(enKeys);
    }
    for (const lang of ['en', 'fr', 'de'] as const) {
      for (const [key, value] of Object.entries(ui[lang])) {
        expect(value, `${lang}.${key}`).toBeTruthy();
      }
    }
  });

  it('seed content is fully translated (no empty fr/de fields)', () => {
    const check = (obj: unknown, path: string) => {
      if (Array.isArray(obj)) return obj.forEach((v, i) => check(v, `${path}[${i}]`));
      if (obj && typeof obj === 'object') {
        const rec = obj as Record<string, unknown>;
        if ('en' in rec && 'fr' in rec && 'de' in rec) {
          for (const l of ['en', 'fr', 'de']) {
            const v = rec[l];
            if (typeof v === 'string') {
              // limits may be short but never empty in the seed
              expect(v.length, `${path}.${l}`).toBeGreaterThan(0);
            } else if (Array.isArray(v)) {
              expect(v.length, `${path}.${l}`).toBeGreaterThan(0);
            }
          }
          return;
        }
        Object.entries(rec).forEach(([k, v]) => check(v, `${path}.${k}`));
      }
    };
    check(fallbackContent, 'content');
  });
});

describe('seed content correctness', () => {
  it('projects are Sayara, Vera, INJAZ with live + code links', () => {
    expect(fallbackContent.projects.map((p) => p.name)).toEqual(['Sayara', 'Vera', 'INJAZ']);
    for (const p of fallbackContent.projects) {
      expect(p.liveUrl).toMatch(/^https:\/\//);
      expect(p.codeUrl).toMatch(/^https:\/\/github\.com\/MrAdnane\//);
      expect(p.image).toMatch(/^\/projects\//);
    }
  });

  it('no banned skill claims, C++ present', () => {
    const all = fallbackContent.skills.flatMap((s) => s.items);
    for (const banned of [
      'Flask',
      'TypeScript',
      'PostgreSQL',
      'Tailwind CSS',
      'Redux',
      'Bootstrap',
      'AWS',
      'PythonAnywhere',
      'Stripe',
    ]) {
      expect(all).not.toContain(banned);
    }
    expect(all).toContain('C++');
    expect(all).toContain('PHP');
    expect(all).toContain('Laravel');
    expect(all).toContain('MySQL');
  });

  it('10 evidence-backed certifications, strongest first, all with images', () => {
    const certs = fallbackContent.certifications;
    expect(certs).toHaveLength(10);
    expect(certs[0].name.en).toContain('IBM Full Stack Software Developer');
    expect(certs[1].name.en).toBe('Advanced Backend Development');
    // The file named Back_End_Development_And_Apis actually shows
    // Front End Development Libraries — named by content, not filename.
    expect(certs[2].name.en).toBe('Front End Development Libraries');
    expect(certs.map((c) => c.name.en)).not.toContain('Back End Development and APIs');
    expect(certs.map((c) => c.name.en)).not.toContain('Introduction to Software Engineering');
    for (const c of certs) {
      expect(c.imageUrl).toMatch(/^\/certificates\/.+\.jpg$/);
      expect(c.issuer.length).toBeGreaterThan(0);
      expect(c.date.en).toMatch(/2026/);
      expect(c.name.fr.length).toBeGreaterThan(0);
      expect(c.name.de.length).toBeGreaterThan(0);
    }
  });

  it('Qwasar/Web4jobs are training, SMI without degree, in all languages', () => {
    for (const lang of ['en', 'fr', 'de'] as Lang[]) {
      const qwasar = fallbackContent.experience[0];
      expect(qwasar.kind).toBe('training');
      expect(pick(fallbackContent.education[1].detail, lang).length).toBeGreaterThan(10);
    }
    expect(pick(fallbackContent.education[1].detail, 'en')).toContain('without a degree');
  });

  it('WhatsApp link is built from the profile phone', () => {
    expect(whatsappLink(fallbackContent.profile.phone)).toMatch(/^https:\/\/wa\.me\/\d+$/);
    expect(fallbackContent.profile.whatsappEnabled).toBe(true);
  });
});

describe('safety net', () => {
  it('garbage API data falls back instead of crashing', () => {
    expect(normalizeContent(null, fallbackContent)).toBe(fallbackContent);
    expect(normalizeContent('nope', fallbackContent)).toBe(fallbackContent);
    const repaired = normalizeContent(
      { profile: { name: 42 }, projects: [null, { name: 'X' }, 'junk'], skills: 'bad' },
      fallbackContent
    );
    expect(repaired.profile.name).toBe('Adnane Mouloudi');
    expect(repaired.projects).toHaveLength(1);
    expect(repaired.projects[0].name).toBe('X');
    expect(repaired.skills).toEqual(fallbackContent.skills);
  });

  it('javascript: URLs from the API are stripped', () => {
    const repaired = normalizeContent(
      {
        projects: [
          { name: 'Evil', liveUrl: 'javascript:alert(1)', codeUrl: 'https://github.com/x/y' },
        ],
      },
      fallbackContent
    );
    expect(repaired.projects[0].liveUrl).toBe('');
    expect(repaired.projects[0].codeUrl).toBe('https://github.com/x/y');
  });
});

describe('rendered structure', () => {
  it('header has exactly one language control and one theme toggle, each language', () => {
    for (const lang of ['en', 'fr', 'de'] as Lang[]) {
      const html = renderToString(
        <Header lang={lang} onLangChange={() => {}} theme="dark" onThemeChange={() => {}} />
      );
      expect(html.match(/role="group"/g)).toHaveLength(1);
      expect(html.match(/aria-pressed/g)).toHaveLength(3); // EN FR DE in the one group
      const themeButtons = html.match(/aria-label="(Switch|Passer|Zum|In den)[^"]*"/g) || [];
      expect(themeButtons).toHaveLength(1);
    }
  });

  it('project card shows screenshot, stack and both links in DE', () => {
    const html = renderToString(<ProjectCard project={fallbackContent.projects[0]} lang="de" />);
    expect(html).toContain('/projects/sayara.jpg');
    expect(html).toContain('Live-Demo');
    expect(html).toContain('https://sayara-car-rental-saas.vercel.app');
    expect(html).toContain('https://github.com/MrAdnane/sayara-car-rental-saas');
    expect(html).not.toContain('Live demo');
  });

  it('home page: H1 is the name, hero text before portrait, WhatsApp present', () => {
    const html = renderToString(<App />);
    expect(html).toContain('<h1');
    // Hero text comes before the portrait <img> in the DOM, so on
    // mobile the name/headline/buttons are the first screen.
    // (React hoists an image preload <link> to the top; ignore that.)
    expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('<img'));
    expect(html).toContain('Junior Full Stack Developer');
    expect(html).toContain('wa.me/');
    expect(html).toContain('Sayara');
    expect(html).toContain('Vera');
    expect(html).toContain('INJAZ');
    // exactly one language group on the whole page
    expect(html.match(/role="group"/g)).toHaveLength(1);
    // no placeholder / fake content
    expect(html.toLowerCase()).not.toContain('lorem');
    expect(html).not.toContain('Working withReact');
    // v2 design: numbered sections, navy identity surfaces, fact strip
    expect(html).toContain('on-navy');
    expect(html).toContain('01');
    expect(html).toContain('SaaS platform');
    expect(html).toContain('309 across the three projects');
  });

  it('project showcase: browser frame host, number and category in FR', () => {
    const html = renderToString(
      <ProjectCard project={fallbackContent.projects[2]} lang="fr" index={2} />
    );
    expect(html).toContain('injaz-focus.vercel.app');
    expect(html).toContain('03');
    expect(html).toContain('PWA hors ligne');
    expect(html).toContain('Démo en ligne');
  });
});

describe('design system', () => {
  it('navy + amber tokens in both themes, self-hosted fonts, no template tells', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    expect(css).toContain('--bg: #0a1628');
    expect(css).toContain("[data-theme='light']");
    expect(css).toContain('@fontsource/space-grotesk');
    expect(css).toContain('@fontsource/inter');
    expect(css).toContain('@fontsource/jetbrains-mono');
    expect(css.toLowerCase()).not.toContain('purple');
    expect(css).not.toContain('backdrop-filter');
    // old beige identity is gone
    expect(css).not.toContain('#faf7f0');
    expect(css).not.toContain('#101613');
  });
});

describe('v5 review fixes (Adnane screenshot notes)', () => {
  it('Tinghir only in hero intro + contact, plus factual institution names', () => {
    const html = renderToString(<App />);
    // hero tagline (1) + contact location (1) + OFPPT-ISTA Tinghir in
    // About and Education (2) + TRAVAUX DIVERS MZAOUROU, Tinghir (1)
    // + Lycée Moulay Abdallah Ben Hssain, Tinghir (1).
    // Portrait chip, fact strip, about signature and footer no longer repeat it.
    expect(html.match(/Tinghir/g)).toHaveLength(6);
    expect(html).toContain('Based in Tinghir, Morocco');
    expect(html).toContain('Remote or relocation');
    expect(html).not.toContain('>Based in<');
  });

  it('footer: studied-facing built line, no public Admin link', () => {
    const html = renderToString(<App />);
    expect(html).toContain('Built with React and Node/Express.');
    expect(html).not.toContain('href="/admin"');
    for (const lang of ['en', 'fr', 'de'] as Lang[]) {
      expect(ui[lang].footerBuilt).not.toContain('TypeScript');
      expect(ui[lang].footerBuilt).not.toContain('PostgreSQL');
    }
  });

  it('back-to-top bottom-right above WhatsApp, localized label', () => {
    const html = renderToString(<App />);
    expect(html).toContain('aria-label="Back to top"');
    // stacked above the WhatsApp button on the right, never overlapping
    expect(html).toContain('right-5');
    expect(html).toContain('5.5rem');
    expect(html).toContain('wa.me/');
    expect(ui.fr.backToTop).toBeTruthy();
    expect(ui.de.backToTop).toBeTruthy();
  });

  it('every skill row has an icon; PHP visible in skills', () => {
    const html = renderToString(<App />);
    const total = fallbackContent.skills.flatMap((g) => g.items).length;
    expect(html.match(/data-skill-icon=/g)).toHaveLength(total);
    expect(html).toContain('data-skill-icon="PHP"');
    expect(html).toContain('React · Node/Express · Laravel');
  });

  it('skill icons are real coloured brand marks (simple-icons)', () => {
    const html = renderToString(<App />);
    const expected: Record<string, string> = {
      JavaScript: '#F7DF1E',
      HTML5: '#E34F26',
      CSS3: '#1572B6',
      PHP: '#777BB4',
      Python: '#3776AB',
      'C++': '#00599C',
      React: '#61DAFB',
      'Node.js': '#5FA04E',
      Laravel: '#FF2D20',
      MySQL: '#4479A1',
      MongoDB: '#47A248',
      Git: '#F05032',
    };
    for (const [name, color] of Object.entries(expected)) {
      expect(html).toContain(`data-skill-icon="${name}" data-brand-color="${color}"`);
      expect(html).toContain(`fill="${color}"`);
    }
    // Monochrome brands follow the theme text colour.
    expect(html).toContain('data-skill-icon="Express" data-brand-color="var(--text)"');
    expect(html).toContain('data-skill-icon="GitHub" data-brand-color="var(--text)"');
    // Non-brand skills keep the amber line mark (no brand colour).
    for (const name of ['Responsive design', 'REST APIs', 'JWT']) {
      expect(html).toContain(`data-skill-icon="${name}"`);
      expect(html).not.toContain(`data-skill-icon="${name}" data-brand-color`);
    }
  });

  it('certifications carousel: one row, arrows, 10 real image cards', () => {
    const html = renderToString(<App />);
    expect(html.match(/data-certificate-card=/g)).toHaveLength(10);
    expect(html).toContain('data-certificate-track="true"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('snap-x');
    expect(html).toContain('aria-label="Previous"');
    expect(html).toContain('aria-label="Next"');
    expect(html).toContain('/certificates/ibm-full-stack-software-developer.jpg');
    expect(html).toContain('/certificates/front-end-development-libraries.jpg');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('View certificate: Advanced Backend Development');
    expect(html).toContain('Dec 5, 2026');
    // no medallion fallback needed: every seeded cert has a real image
    expect(html).not.toContain('data-issuer-medallion=');
    // lightbox labels exist in all three languages
    for (const lang of ['en', 'fr', 'de'] as Lang[]) {
      expect(ui[lang].viewCertificate).toBeTruthy();
      expect(ui[lang].closeCertificate).toBeTruthy();
      expect(ui[lang].certificationsIntro).toBeTruthy();
    }
  });
});

describe('admin auto-translation UI strings', () => {
  it('translate labels exist in EN, FR and DE with a {lang} slot', () => {
    for (const lang of ['en', 'fr', 'de'] as const) {
      expect(ui[lang].adminTranslateFrom).toContain('{lang}');
      expect(ui[lang].adminTranslateAll).toContain('{lang}');
      expect(ui[lang].adminTranslateDone.length).toBeGreaterThan(10);
      expect(ui[lang].adminTranslateConfirm.length).toBeGreaterThan(10);
      expect(ui[lang].adminAutoReview.length).toBeGreaterThan(3);
      expect(ui[lang].adminTranslatedVia).toContain('{provider}');
      expect(ui[lang].adminUnsaved.length).toBeGreaterThan(3);
      expect(ui[lang].adminSearch.length).toBeGreaterThan(3);
      expect(ui[lang].certificatesScroll.length).toBeGreaterThan(10);
    }
  });
});

describe('logo and DTS title', () => {
  it('<MrAdnane /> wordmark replaces the tile logo in header and footer', () => {
    const html = renderToString(<App />);
    // Header + footer both render the wordmark component.
    expect(html.match(/data-logo="mradnane-wordmark"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('Mr');
    expect(html).toContain('Adnane');
    expect(html).not.toContain('am-interlock');
    expect(html).not.toContain('>AM<');
  });

  it('DTS is expanded before the abbreviation in EN, FR and DE', () => {
    const title = fallbackContent.education[0].title;
    expect(pick(title, 'en')).toBe(
      'Specialized Technician Diploma (DTS) in Digital Development — Web Full Stack'
    );
    expect(pick(title, 'fr')).toBe(
      'Diplôme de Technicien Spécialisé (DTS) en Développement Digital — Web Full Stack'
    );
    expect(pick(title, 'de')).toContain('(DTS)');
    expect(pick(title, 'de').indexOf('DTS')).toBeGreaterThan(10);
  });
});

describe('bac school and automatic skill logos', () => {
  it('baccalaureate place is Lycée Moulay Abdallah Ben Hssain, Tinghir', () => {
    const bac = fallbackContent.education.find((e) =>
      pick(e.title, 'en').includes('Baccalaureate')
    );
    expect(bac).toBeTruthy();
    for (const lang of ['en', 'fr', 'de'] as Lang[]) {
      expect(pick(bac!.place, lang)).toBe('Lycée Moulay Abdallah Ben Hssain, Tinghir');
    }
    const html = renderToString(<App />);
    expect(html).toContain('Lycée Moulay Abdallah Ben Hssain, Tinghir');
  });

  it('curated aliases resolve to simple-icons slugs', () => {
    const expected: Record<string, string> = {
      'Node.js': 'nodedotjs',
      'C++': 'cplusplus',
      'C#': 'csharp',
      '.NET': 'dotnet',
      'Vue.js': 'vuedotjs',
      'Next.js': 'nextdotjs',
      'Tailwind CSS': 'tailwindcss',
      PostgreSQL: 'postgresql',
      TypeScript: 'typescript',
      Docker: 'docker',
      'Spring Boot': 'springboot',
      'React Native': 'react',
      AWS: 'amazonwebservices',
      'Google Cloud': 'googlecloud',
      'GitHub Actions': 'githubactions',
      'Three.js': 'threedotjs',
      '  docker  ': 'docker',
      TYPESCRIPT: 'typescript',
    };
    for (const [name, slug] of Object.entries(expected)) {
      expect(resolveSkillIconSlug(name), name).toBe(slug);
    }
  });

  it('unknown names normalize to a CDN slug; non-brand skills get none', () => {
    expect(resolveSkillIconSlug('Foobar Framework')).toBe('foobarframework');
    expect(resolveSkillIconSlug('My Cool.js Lib')).toBe('mycooldotjslib');
    expect(resolveSkillIconSlug('REST APIs')).toBeNull();
    expect(resolveSkillIconSlug('Responsive design')).toBeNull();
    expect(resolveSkillIconSlug('JWT')).toBeNull();
    expect(resolveSkillIconSlug('   ')).toBeNull();
    expect(skillIconCdnUrl('docker')).toBe('https://cdn.simpleicons.org/docker');
  });

  it('a newly added skill renders its CDN logo automatically', () => {
    const html = renderToString(<SkillIcon name="TypeScript" />);
    expect(html).toContain('src="https://cdn.simpleicons.org/typescript"');
    expect(html).toContain('data-icon-slug="typescript"');
    expect(html).toContain('data-icon-source="cdn"');
    // Bundled skills stay self-hosted (no CDN request).
    const bundled = renderToString(<SkillIcon name="react" />);
    expect(bundled).toContain('data-brand-color="#61DAFB"');
    expect(bundled).not.toContain('cdn.simpleicons.org');
    // Non-brand skills keep the amber mark, no CDN attempt.
    const amber = renderToString(<SkillIcon name="REST APIs" />);
    expect(amber).not.toContain('cdn.simpleicons.org');
    expect(amber).not.toContain('data-icon-source');
  });

  it('admin preview strings exist in EN, FR and DE', () => {
    for (const lang of ['en', 'fr', 'de'] as const) {
      expect(ui[lang].adminSkillIconAuto.length).toBeGreaterThan(10);
      expect(ui[lang].adminSkillIconMissing).toContain('{names}');
    }
  });
});

describe('accent presets and image uploads', () => {
  it('curated presets include navy-amber default and Lovable-like green', async () => {
    const { ACCENT_PRESETS, DEFAULT_ACCENT, isAccentId } = await import('../src/lib/accents');
    expect(DEFAULT_ACCENT).toBe('navy-amber');
    expect(ACCENT_PRESETS.map((p) => p.id)).toEqual([
      'navy-amber',
      'green-emerald',
      'teal-cyan',
      'violet',
      'burgundy-rose',
    ]);
    for (const preset of ACCENT_PRESETS) {
      expect(preset.identity).toMatch(/^#[0-9a-f]{6}$/);
      expect(preset.accent).toMatch(/^#[0-9a-f]{6}$/);
      for (const lang of ['en', 'fr', 'de'] as const) {
        expect(preset.label[lang].length).toBeGreaterThan(3);
      }
    }
    expect(isAccentId('green-emerald')).toBe(true);
    expect(isAccentId('#ff0000')).toBe(false);
    expect(fallbackContent.profile.accent).toBe('navy-amber');
  });

  it('CSS repaints identity surfaces per preset, index.html pre-paints cache', async () => {
    const fs = await import('node:fs');
    const css = fs.readFileSync('src/index.css', 'utf8');
    for (const id of ['green-emerald', 'teal-cyan', 'violet', 'burgundy-rose']) {
      expect(css).toContain(`data-accent='${id}'`);
    }
    expect(css).toContain('--identity: #052e22');
    expect(css).toContain('background-color: var(--identity)');
    const html = fs.readFileSync('index.html', 'utf8');
    expect(html).toContain('adnane-accent');
    expect(html).toContain('data-accent="navy-amber"');
  });

  it('invalid accent from API falls back; uploaded image fields survive normalize', () => {
    const raw = structuredClone(fallbackContent) as any;
    raw.profile.accent = 'hot-pink';
    raw.projects[0].image = '/api/projects/1/image';
    raw.projects[0].imagePath = '/projects/sayara.jpg';
    raw.projects[0].hasUploadedImage = true;
    raw.certifications[0].imageUrl = '/api/certifications/1/image';
    raw.certifications[0].imagePath = '/certificates/ibm.jpg';
    raw.certifications[0].hasUploadedImage = true;
    const normalized = normalizeContent(raw, fallbackContent);
    expect(normalized.profile.accent).toBe('navy-amber');
    expect(normalized.projects[0].image).toBe('/api/projects/1/image');
    expect(normalized.projects[0].imagePath).toBe('/projects/sayara.jpg');
    expect(normalized.projects[0].hasUploadedImage).toBe(true);
    expect(normalized.certifications[0].hasUploadedImage).toBe(true);
  });

  it('image downscale dimensions fit 1600px without upscaling', async () => {
    const { fitDimensions } = await import('../src/lib/imageUpload');
    expect(fitDimensions(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitDimensions(800, 2400)).toEqual({ width: 533, height: 1600 });
    expect(fitDimensions(1200, 900)).toEqual({ width: 1200, height: 900 });
  });

  it('admin accent/upload strings exist in EN, FR and DE', () => {
    for (const lang of ['en', 'fr', 'de'] as const) {
      expect(ui[lang].adminAccent.length).toBeGreaterThan(3);
      expect(ui[lang].adminAccentNote.length).toBeGreaterThan(10);
      expect(ui[lang].adminImageUpload).toContain('JPG');
      expect(ui[lang].adminImageRemoveUploaded.length).toBeGreaterThan(5);
    }
  });
});

describe('v14 compact hero and Home nav', () => {
  it('Home label exists in EN, FR and DE', () => {
    expect(ui.en.navHome).toBe('Home');
    expect(ui.fr.navHome).toBe('Accueil');
    expect(ui.de.navHome).toBe('Start');
  });

  it('Home is first in header and footer, hero is compact and top-aligned', async () => {
    const html = renderToString(<App />);
    // Header (desktop) + footer; the mobile menu reuses the header list.
    expect(html.match(/href="\/#home"/g)).toHaveLength(2);
    expect(html.indexOf('>Home<')).toBeGreaterThan(-1);
    expect(html.indexOf('>Home<')).toBeLessThan(html.indexOf('>Projects<'));
    expect(html).toContain('id="home"');
    expect(html).toContain('lg:pt-[5.5rem]');
    expect(html).not.toContain('lg:pt-36');
    expect(html).toContain('grid min-w-0 grid-cols-1 items-start gap-12');
    expect(html).toContain('lg:max-w-[25rem]');
    // Mobile order unchanged: hero text before portrait.
    expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('<img'));
    const fs = await import('node:fs');
    const header = fs.readFileSync('src/components/Header.tsx', 'utf8');
    expect(header).toContain("['home', 'projects', 'skills', 'experience', 'about', 'contact']");
    expect(header.indexOf("id: 'home'")).toBeLessThan(header.indexOf("id: 'projects'"));
    const css = fs.readFileSync('src/index.css', 'utf8');
    expect(css).toContain('#home {\n  scroll-margin-top: 0;\n}');
  });
});

describe('v15 mobile horizontal overflow fix', () => {
  it('hero cannot be widened by the availability pill, name or portrait', () => {
    const html = renderToString(<App />);
    // Root cause was the truncated (nowrap) pill text setting the
    // grid column's min-content width on phones.
    expect(html).toContain('grid min-w-0 grid-cols-1 items-start');
    expect(html).toContain('min-w-0 max-w-full lg:col-span-7');
    expect(html).toContain('flex w-fit max-w-full items-start');
    expect(html).toContain('min-w-0 break-words');
    expect(html).not.toContain('class="truncate"');
    expect(html).toContain('text-[clamp(2.45rem,11.5vw,3.5rem)]');
    expect(html).toContain('w-[calc(100%-1rem)]');
    expect(html).toContain('translate-x-3 translate-y-3');
    expect(html).toContain('overflow-x-clip');
  });

  it('every section uses min-w-0 single-column mobile grids', async () => {
    const fs = await import('node:fs');
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    const project = fs.readFileSync('src/components/ProjectCard.tsx', 'utf8');
    const certs = fs.readFileSync('src/components/Certifications.tsx', 'utf8');
    const admin = fs.readFileSync('src/components/Admin.tsx', 'utf8');
    const header = fs.readFileSync('src/components/Header.tsx', 'utf8');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('max-width: 100%');
    // Fact strip, skills, experience, about, contact.
    expect(app).toContain('grid min-w-0 grid-cols-2');
    expect(app).toContain('grid min-w-0 grid-cols-1 gap-x-10');
    expect(app).toContain('lg:grid-cols-[13rem_minmax(0,1fr)]');
    expect(app).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]');
    expect(project).toContain('grid min-w-0 grid-cols-1');
    expect(project).toContain('min-w-0 flex-1 truncate');
    expect(certs).toContain('overflow-x-auto overscroll-x-contain');
    expect(certs).toContain('w-[85%] min-w-0 shrink-0');
    expect(admin).toContain('grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]');
    expect(admin).toContain('overflow-x-clip');
    expect(header).toContain('min-w-0 max-w-6xl');
  });
});
