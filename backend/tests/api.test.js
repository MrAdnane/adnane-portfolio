// API tests against an in-memory PostgreSQL (pg-mem): the same SQL
// and the same Express app as production, no database server needed.
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { newDb } from 'pg-mem';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app.js');

const ADMIN = { email: 'admin@example.com', password: 'test-password-123' };
let app;
let agent; // signed-in agent (keeps the auth cookie)

beforeAll(async () => {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  const db = { query: (t, p) => pool.query(t, p) };
  app = createApp({
    db,
    jwtSecret: 'test-secret-not-for-production',
    adminEmail: ADMIN.email,
    adminPassword: ADMIN.password,
    isProduction: false,
  });
  agent = request.agent(app);
});

describe('public content', () => {
  it('health answers ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('seeds the correct content: 3 projects, 4 experience, 10 certifications', async () => {
    const res = await request(app).get('/api/content');
    expect(res.status).toBe(200);
    expect(res.body.projects.map((p) => p.name)).toEqual(['Sayara', 'Vera', 'INJAZ']);
    expect(res.body.experience).toHaveLength(4);
    expect(res.body.certifications).toHaveLength(10);
    expect(res.body.certifications[0].name.en).toContain('IBM Full Stack Software Developer');
    expect(res.body.certifications[0].imageUrl).toBe(
      '/certificates/ibm-full-stack-software-developer.jpg'
    );
    expect(res.body.certifications[2].name.en).toBe('Front End Development Libraries');
    for (const c of res.body.certifications) {
      expect(c.imageUrl).toMatch(/^\/certificates\//);
      expect(c.date.en).toMatch(/2026/);
    }
    expect(res.body.profile.name).toBe('Adnane Mouloudi');
    expect(res.body.profile.whatsappEnabled).toBe(true);
  });

  it('never exposes password hashes or uploaded file data', async () => {
    const res = await request(app).get('/api/content');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('password_hash');
    expect(raw).not.toContain('$2a$'); // bcrypt hash prefix
    expect(raw).not.toContain('data:application/pdf');
  });

  it('skills contain C++ and none of the removed claims', async () => {
    const res = await request(app).get('/api/content');
    const all = res.body.skills.flatMap((s) => s.items);
    expect(all).toContain('C++');
    expect(all).toContain('PHP');
    expect(all).toContain('Laravel');
    expect(all).toContain('MySQL');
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
  });

  it('training is labelled training, SMI has no degree claim', async () => {
    const res = await request(app).get('/api/content');
    const qwasar = res.body.experience.find((e) => e.place.includes('Qwasar'));
    expect(qwasar.kind).toBe('training');
    const smi = res.body.education.find((e) => e.place.en.includes('Ibn Zohr'));
    expect(smi.detail.en).toContain('without a degree');
    const bac = res.body.education.find((e) => e.title.en.includes('Baccalaureate'));
    expect(bac.place.en).toBe('Lycée Moulay Abdallah Ben Hssain, Tinghir');
    expect(bac.place.fr).toBe('Lycée Moulay Abdallah Ben Hssain, Tinghir');
    expect(bac.place.de).toBe('Lycée Moulay Abdallah Ben Hssain, Tinghir');
  });

  it('CV download falls back to the bundled PDF', async () => {
    const res = await request(app).get('/api/cv/fr');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('CV_Adnane_Mouloudi_FR.pdf');
  });

  it('unknown API route is a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
  });
});

describe('contact messages', () => {
  it('saves a valid message', async () => {
    const res = await request(app).post('/api/messages').send({
      name: 'Test Visitor',
      email: 'visitor@example.com',
      message: 'Hello, I saw your Sayara project and I have a question.',
    });
    expect(res.status).toBe(201);
  });

  it('rejects invalid email and short message', async () => {
    const bad = await request(app).post('/api/messages').send({
      name: 'X',
      email: 'not-an-email',
      message: 'short',
    });
    expect(bad.status).toBe(400);
  });

  it('honeypot submissions are silently dropped', async () => {
    const res = await request(app).post('/api/messages').send({
      name: 'Bot',
      email: 'bot@example.com',
      message: 'Buy followers now please click here',
      website: 'http://spam.example',
    });
    expect(res.status).toBe(201); // bot thinks it worked
  });
});

describe('auth', () => {
  it('admin routes answer 401 without a session', async () => {
    for (const path of ['/api/admin/overview', '/api/admin/projects', '/api/admin/messages']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
    }
    const write = await request(app).post('/api/admin/projects').send({});
    expect(write.status).toBe(401);
  });

  it('wrong password is rejected, right password signs in with httpOnly cookie', async () => {
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: 'wrong-password' });
    expect(wrong.status).toBe(401);

    const res = await agent.post('/api/auth/login').send(ADMIN);
    expect(res.status).toBe(200);
    const cookie = (res.headers['set-cookie'] || []).join(';');
    expect(cookie).toContain('HttpOnly');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.email).toBe(ADMIN.email);
  });

  it('a forged cookie is rejected', async () => {
    const res = await request(app)
      .get('/api/admin/overview')
      .set('Cookie', 'portfolio_admin=forged.token.value');
    expect(res.status).toBe(401);
  });
});

describe('admin CRUD', () => {
  it('overview counts the seeded rows and the unread message', async () => {
    const res = await agent.get('/api/admin/overview');
    expect(res.status).toBe(200);
    expect(res.body.projects).toBe(3);
    expect(res.body.unreadMessages).toBe(1); // honeypot was not saved
  });

  it('creates, updates and deletes a project', async () => {
    const created = await agent.post('/api/admin/projects').send({
      slug: 'test-project',
      name: 'Test Project',
      image: '/projects/vera.jpg',
      imageAlt: { en: 'alt' },
      title: { en: 'A test' },
      problem: { en: 'Problem text' },
      features: { en: ['One feature'] },
      challenge: { en: 'Hard part' },
      limits: { en: '' },
      stack: ['React'],
      liveUrl: 'https://example.com',
      codeUrl: 'https://github.com/example/test',
      sort: 9,
    });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const updated = await agent.put(`/api/admin/projects/${id}`).send({
      slug: 'test-project',
      name: 'Renamed',
      image: '',
      imageAlt: { en: '' },
      title: { en: 'A test' },
      problem: { en: 'Problem text' },
      features: { en: [] },
      challenge: { en: 'Hard part' },
      limits: { en: '' },
      stack: [],
      liveUrl: '',
      codeUrl: '',
      sort: 9,
    });
    expect(updated.status).toBe(200);

    const content = await request(app).get('/api/content');
    expect(content.body.projects.some((p) => p.name === 'Renamed')).toBe(true);

    const removed = await agent.delete(`/api/admin/projects/${id}`);
    expect(removed.status).toBe(200);
    const again = await agent.delete(`/api/admin/projects/${id}`);
    expect(again.status).toBe(404);
  });

  it('rejects invalid project data and duplicate slugs', async () => {
    const invalid = await agent.post('/api/admin/projects').send({ name: 'No slug' });
    expect(invalid.status).toBe(400);

    const dupe = await agent.post('/api/admin/projects').send({
      slug: 'sayara',
      name: 'Copy',
      title: { en: 'x' },
      problem: { en: 'x' },
      challenge: { en: 'x' },
    });
    expect(dupe.status).toBe(409);
  });

  it('rejects javascript: URLs', async () => {
    const res = await agent.post('/api/admin/projects').send({
      slug: 'evil',
      name: 'Evil',
      title: { en: 'x' },
      problem: { en: 'x' },
      challenge: { en: 'x' },
      liveUrl: 'javascript:alert(1)',
    });
    expect(res.status).toBe(400);
  });

  it('CRUD works for experience, skills and certifications', async () => {
    const exp = await agent.post('/api/admin/experience').send({
      period: { en: '2027' },
      title: { en: 'Junior Developer' },
      place: 'Example Co',
      kind: 'job',
      detail: { en: 'Real job.' },
      sort: 0,
    });
    expect(exp.status).toBe(201);
    await agent.delete(`/api/admin/experience/${exp.body.id}`);

    const skill = await agent.post('/api/admin/skills').send({
      title: { en: 'Extra' },
      items: ['Docker'],
      proof: { en: '' },
      sort: 9,
    });
    expect(skill.status).toBe(201);
    await agent.delete(`/api/admin/skills/${skill.body.id}`);

    const cert = await agent.post('/api/admin/certifications').send({
      name: { en: 'Example Cert', fr: 'Certificat exemple', de: 'Beispielzertifikat' },
      issuer: 'Example',
      date: { en: 'Jan 2027' },
      imageUrl: '/certificates/responsive-web-design.jpg',
      sort: 9,
    });
    expect(cert.status).toBe(201);
    const certsAfter = await request(app).get('/api/content');
    const added = certsAfter.body.certifications.find((c) => c.id === cert.body.id);
    expect(added.name.fr).toBe('Certificat exemple');
    expect(added.imageUrl).toBe('/certificates/responsive-web-design.jpg');
    const badCert = await agent.post('/api/admin/certifications').send({
      name: { en: 'Bad' },
      issuer: 'Example',
      imageUrl: 'javascript:alert(1)',
    });
    expect(badCert.status).toBe(400);
    await agent.delete(`/api/admin/certifications/${cert.body.id}`);

    const badKind = await agent.post('/api/admin/experience').send({
      period: { en: 'x' },
      title: { en: 'x' },
      place: 'x',
      kind: 'boss',
      detail: { en: 'x' },
    });
    expect(badKind.status).toBe(400);
  });

  it('profile update round-trips, including the WhatsApp toggle', async () => {
    const content = await request(app).get('/api/content');
    const p = content.body.profile;
    const res = await agent.put('/api/admin/profile').send({
      name: p.name,
      headline: p.headline,
      tagline: p.tagline,
      about: p.about,
      availability: p.availability,
      email: p.email,
      phone: p.phone,
      whatsappEnabled: false,
      location: p.location,
      github: p.github,
      linkedin: p.linkedin,
    });
    expect(res.status).toBe(200);
    const after = await request(app).get('/api/content');
    expect(after.body.profile.whatsappEnabled).toBe(false);
    // restore for other tests / final state
    await agent.put('/api/admin/profile').send({
      name: p.name,
      headline: p.headline,
      tagline: p.tagline,
      about: p.about,
      availability: p.availability,
      email: p.email,
      phone: p.phone,
      whatsappEnabled: true,
      location: p.location,
      github: p.github,
      linkedin: p.linkedin,
    });
  });
});

describe('uploads', () => {
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const tinyPdf =
    'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test content').toString('base64');

  it('accepts a real PNG photo and serves it back', async () => {
    const res = await agent.post('/api/admin/profile/photo').send({ dataUri: tinyPng });
    expect(res.status).toBe(200);
    const photo = await request(app).get('/api/profile/photo');
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toContain('image/png');
    await agent.delete('/api/admin/profile/photo');
  });

  it('rejects a fake image (wrong signature) and a PDF as photo', async () => {
    const fake = 'data:image/png;base64,' + Buffer.from('not a png at all').toString('base64');
    expect((await agent.post('/api/admin/profile/photo').send({ dataUri: fake })).status).toBe(400);
    expect((await agent.post('/api/admin/profile/photo').send({ dataUri: tinyPdf })).status).toBe(
      400
    );
  });

  it('accepts a real PDF CV and serves it as download', async () => {
    const res = await agent.post('/api/admin/profile/cv-en').send({ dataUri: tinyPdf });
    expect(res.status).toBe(200);
    const cv = await request(app).get('/api/cv/en');
    expect(cv.status).toBe(200);
    expect(cv.headers['content-type']).toContain('application/pdf');
    await agent.delete('/api/admin/profile/cv-en');
    const fallback = await request(app).get('/api/cv/en');
    expect(fallback.status).toBe(302);
  });
});

describe('messages inbox', () => {
  it('lists, marks read and deletes messages', async () => {
    const list = await agent.get('/api/admin/messages');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    const id = list.body[0].id;
    expect(list.body[0].isRead).toBe(false);

    const read = await agent.patch(`/api/admin/messages/${id}/read`).send({ isRead: true });
    expect(read.status).toBe(200);
    const overview = await agent.get('/api/admin/overview');
    expect(overview.body.unreadMessages).toBe(0);

    const removed = await agent.delete(`/api/admin/messages/${id}`);
    expect(removed.status).toBe(200);
  });
});

describe('change password', () => {
  it('requires the current password and a long new one', async () => {
    const wrong = await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: 'nope', newPassword: 'a-very-long-new-password' });
    expect(wrong.status).toBe(401);

    const short = await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: ADMIN.password, newPassword: 'short' });
    expect(short.status).toBe(400);

    const ok = await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: ADMIN.password, newPassword: 'a-very-long-new-password' });
    expect(ok.status).toBe(200);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: 'a-very-long-new-password' });
    expect(relogin.status).toBe(200);
  });
});

describe('database config guards (v7)', () => {
  it('ignores a copied .env.example placeholder DATABASE_URL', () => {
    const { createDb } = require('../src/db.js');
    const prevUrl = process.env.DATABASE_URL;
    const prevMem = process.env.USE_INMEMORY_DB;
    delete process.env.USE_INMEMORY_DB;
    process.env.DATABASE_URL =
      'postgresql://user:password@host-pooler.region.aws.neon.tech/db?sslmode=require';
    try {
      expect(createDb()).toBeNull();
    } finally {
      if (prevUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevUrl;
      if (prevMem === undefined) delete process.env.USE_INMEMORY_DB;
      else process.env.USE_INMEMORY_DB = prevMem;
    }
  });
});

describe('admin auto-translation (mocked provider, no live API)', () => {
  const { protectTerms, restoreTerms, chunkText } = require('../src/translate.js');
  let tApp;
  let tAgent;
  let calls;

  function mockMyMemory(url) {
    calls.push(String(url));
    const u = new URL(String(url));
    const q = u.searchParams.get('q');
    const target = u.searchParams.get('langpair').split('|')[1];
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: `[${target}] ${q}` },
      }),
    });
  }

  beforeAll(async () => {
    calls = [];
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    const pool = new Pool();
    tApp = createApp({
      db: { query: (t, p) => pool.query(t, p) },
      jwtSecret: 'test-secret-not-for-production',
      adminEmail: ADMIN.email,
      adminPassword: ADMIN.password,
      isProduction: false,
      translateFetch: mockMyMemory,
      translateEmail: 'admin@example.com',
    });
    tAgent = request.agent(tApp);
    await tAgent.post('/api/auth/login').send(ADMIN);
  });

  it('requires sign-in', async () => {
    const res = await request(tApp)
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['fr'], fields: { title: 'Hello' } });
    expect(res.status).toBe(401);
  });

  it('translates fields to FR and DE, protecting glossary terms', async () => {
    const res = await tAgent.post('/api/admin/translate').send({
      source: 'en',
      targets: ['fr', 'de'],
      fields: {
        title: 'Sayara runs on Node.js in Tinghir',
        about: 'Adnane Mouloudi studied at OFPPT-ISTA.',
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('mymemory');
    expect(res.body.translations.fr.title).toBe('[fr] Sayara runs on Node.js in Tinghir');
    expect(res.body.translations.de.about).toContain('Adnane Mouloudi');
    expect(res.body.translations.de.about).toContain('OFPPT-ISTA');
    // Glossary terms never reached the provider; placeholders did.
    const sent = calls.join(' ');
    expect(decodeURIComponent(sent)).not.toContain('Sayara');
    expect(decodeURIComponent(sent)).toContain('XQZ');
    // The optional quota email is passed through.
    expect(sent).toContain('de=admin%40example.com');
  });

  it('chunks long text under the MyMemory query limit', async () => {
    calls = [];
    const long = 'A complete sentence about building web applications. '.repeat(30);
    const res = await tAgent.post('/api/admin/translate').send({
      source: 'en',
      targets: ['fr'],
      fields: { about: long },
    });
    expect(res.status).toBe(200);
    expect(calls.length).toBeGreaterThan(1);
    for (const url of calls) {
      expect(new URL(url).searchParams.get('q').length).toBeLessThanOrEqual(450);
    }
    expect(res.body.translations.fr.about).toContain('[fr]');
  });

  it('validates languages and field sizes', async () => {
    const badSource = await tAgent
      .post('/api/admin/translate')
      .send({ source: 'es', targets: ['fr'], fields: { a: 'x' } });
    expect(badSource.status).toBe(400);
    const sameTarget = await tAgent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['en'], fields: { a: 'x' } });
    expect(sameTarget.status).toBe(400);
    const tooLong = await tAgent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['fr'], fields: { a: 'x'.repeat(5001) } });
    expect(tooLong.status).toBe(400);
  });

  it('protect/restore and chunking units', () => {
    const { text, found } = protectTerms('Vera and INJAZ by Adnane Mouloudi');
    expect(text).not.toContain('Vera');
    expect(restoreTerms(text, found)).toBe('Vera and INJAZ by Adnane Mouloudi');
    const chunks = chunkText('word '.repeat(300), 450);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(450);
  });

  it('quota failure returns a clear 429 and no partial result', async () => {
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    const pool = new Pool();
    const quotaApp = createApp({
      db: { query: (t, p) => pool.query(t, p) },
      jwtSecret: 'test-secret-not-for-production',
      adminEmail: ADMIN.email,
      adminPassword: ADMIN.password,
      isProduction: false,
      translateFetch: async () => ({
        ok: false,
        status: 403,
        json: async () => ({
          responseStatus: 403,
          responseData: { translatedText: 'YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' },
        }),
      }),
    });
    const quotaAgent = request.agent(quotaApp);
    await quotaAgent.post('/api/auth/login').send(ADMIN);
    const res = await quotaAgent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['fr', 'de'], fields: { title: 'Hello' } });
    expect(res.status).toBe(429);
    expect(res.body.error).toContain('not changed');
    expect(res.body.translations).toBeUndefined();
  });

  it('uses DeepL server-side when TRANSLATE_PROVIDER=deepl', async () => {
    const seen = [];
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    const pool = new Pool();
    const deeplApp = createApp({
      db: { query: (t, p) => pool.query(t, p) },
      jwtSecret: 'test-secret-not-for-production',
      adminEmail: ADMIN.email,
      adminPassword: ADMIN.password,
      isProduction: false,
      deeplApiKey: 'test-key:fx',
      translateProvider: 'deepl',
      translateFetch: async (url, options) => {
        seen.push({ url: String(url), auth: options.headers.Authorization });
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            translations: [{ text: `[${body.target_lang}] ${body.text[0]}` }],
          }),
        };
      },
    });
    const deeplAgent = request.agent(deeplApp);
    await deeplAgent.post('/api/auth/login').send(ADMIN);
    const res = await deeplAgent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['de'], fields: { title: 'Hello from Tinghir' } });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('deepl');
    expect(res.body.fallback).toBe(false);
    expect(res.body.translations.de.title).toBe('[DE] Hello from Tinghir');
    expect(seen[0].url).toContain('api-free.deepl.com');
    expect(seen[0].auth).toBe('DeepL-Auth-Key test-key:fx');
    expect(JSON.stringify(res.body)).not.toContain('test-key');
  });
  async function fallbackAgent(overrides) {
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    const pool = new Pool();
    const app = createApp({
      db: { query: (t, p) => pool.query(t, p) },
      jwtSecret: 'test-secret-not-for-production',
      adminEmail: ADMIN.email,
      adminPassword: ADMIN.password,
      isProduction: false,
      ...overrides,
    });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send(ADMIN);
    return agent;
  }

  const deeplOk = (url, options) => {
    const body = JSON.parse(options.body);
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({
        translations: [{ text: `[deepl-${body.target_lang}] ${body.text[0]}` }],
      }),
    });
  };
  const myMemoryQuota = () =>
    Promise.resolve({
      ok: false,
      status: 403,
      json: async () => ({
        responseStatus: 403,
        responseData: { translatedText: 'YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' },
      }),
    });

  it('falls back to DeepL when MyMemory quota is hit', async () => {
    const agent = await fallbackAgent({
      deeplApiKey: 'test-key:fx',
      translateFetch: (url, options) =>
        String(url).includes('mymemory') ? myMemoryQuota() : deeplOk(url, options),
    });
    const res = await agent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['fr', 'de'], fields: { title: 'Hello' } });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('deepl');
    expect(res.body.fallback).toBe(true);
    expect(res.body.translations.fr.title).toBe('[deepl-FR] Hello');
    expect(JSON.stringify(res.body)).not.toContain('test-key');
  });

  it('falls back to MyMemory when DeepL primary fails', async () => {
    const agent = await fallbackAgent({
      deeplApiKey: 'test-key:fx',
      translateProvider: 'deepl',
      translateFetch: (url) =>
        String(url).includes('deepl')
          ? Promise.resolve({ ok: false, status: 456, json: async () => ({}) })
          : mockMyMemory(url),
    });
    const res = await agent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['de'], fields: { title: 'Hello' } });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('mymemory');
    expect(res.body.fallback).toBe(true);
    expect(res.body.translations.de.title).toBe('[de] Hello');
  });

  it('both providers failing returns one clear error, no partial result', async () => {
    const agent = await fallbackAgent({
      deeplApiKey: 'test-key:fx',
      translateFetch: (url) =>
        String(url).includes('mymemory')
          ? myMemoryQuota()
          : Promise.resolve({ ok: false, status: 456, json: async () => ({}) }),
    });
    const res = await agent
      .post('/api/admin/translate')
      .send({ source: 'en', targets: ['fr'], fields: { title: 'Hello' } });
    expect(res.status).toBe(429);
    expect(res.body.error).toContain('Both translation services failed');
    expect(res.body.error).toContain('not changed');
    expect(res.body.translations).toBeUndefined();
  });
});

describe('v13 accent preset and image uploads', () => {
  // Minimal files with real signatures (server checks magic bytes).
  const jpeg =
    'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  const fake = 'data:image/jpeg;base64,' + Buffer.from('not an image').toString('base64');

  it('profile accent defaults to navy-amber and saves a preset', async () => {
    const before = await request(app).get('/api/content');
    expect(before.body.profile.accent).toBe('navy-amber');
    const profile = { ...before.body.profile, accent: 'green-emerald' };
    const saved = await agent.put('/api/admin/profile').send(profile);
    expect(saved.status).toBe(200);
    const after = await request(app).get('/api/content');
    expect(after.body.profile.accent).toBe('green-emerald');
    // Restore default for later tests/readers.
    await agent.put('/api/admin/profile').send({ ...profile, accent: 'navy-amber' });
  });

  it('rejects a non-preset accent colour', async () => {
    const before = await request(app).get('/api/content');
    const res = await agent
      .put('/api/admin/profile')
      .send({ ...before.body.profile, accent: '#ff0000' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('accent');
  });

  it('project image upload overrides path, serves, then removal restores it', async () => {
    const before = await request(app).get('/api/content');
    const project = before.body.projects[0];
    expect(project.hasUploadedImage).toBe(false);
    expect(project.imagePath).toBe(project.image);

    const unauth = await request(app)
      .post(`/api/admin/projects/${project.id}/image`)
      .send({ dataUri: jpeg });
    expect(unauth.status).toBe(401);

    const bad = await agent.post(`/api/admin/projects/${project.id}/image`).send({ dataUri: fake });
    expect(bad.status).toBe(400);

    const up = await agent.post(`/api/admin/projects/${project.id}/image`).send({ dataUri: jpeg });
    expect(up.status).toBe(200);

    const during = await request(app).get('/api/content');
    const shown = during.body.projects.find((p) => p.id === project.id);
    expect(shown.image).toBe(`/api/projects/${project.id}/image`);
    expect(shown.imagePath).toBe(project.image);
    expect(shown.hasUploadedImage).toBe(true);
    expect(JSON.stringify(during.body)).not.toContain('base64');

    const served = await request(app).get(`/api/projects/${project.id}/image`);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toContain('image/jpeg');

    const removed = await agent.delete(`/api/admin/projects/${project.id}/image`);
    expect(removed.status).toBe(200);
    const after = await request(app).get('/api/content');
    const restored = after.body.projects.find((p) => p.id === project.id);
    expect(restored.image).toBe(project.image);
    expect(restored.hasUploadedImage).toBe(false);
    const gone = await request(app).get(`/api/projects/${project.id}/image`);
    expect(gone.status).toBe(404);
  });

  it('certificate image upload overrides URL and removal restores it', async () => {
    const before = await request(app).get('/api/content');
    const cert = before.body.certifications[0];
    const up = await agent
      .post(`/api/admin/certifications/${cert.id}/image`)
      .send({ dataUri: jpeg });
    expect(up.status).toBe(200);
    const during = await request(app).get('/api/content');
    const shown = during.body.certifications.find((c) => c.id === cert.id);
    expect(shown.imageUrl).toBe(`/api/certifications/${cert.id}/image`);
    expect(shown.imagePath).toBe(cert.imageUrl);
    expect(shown.hasUploadedImage).toBe(true);
    const served = await request(app).get(`/api/certifications/${cert.id}/image`);
    expect(served.status).toBe(200);
    await agent.delete(`/api/admin/certifications/${cert.id}/image`);
    const after = await request(app).get('/api/content');
    expect(after.body.certifications.find((c) => c.id === cert.id).imageUrl).toBe(cert.imageUrl);
  });

  it('image upload to a missing record is 404', async () => {
    const res = await agent.post('/api/admin/projects/99999/image').send({ dataUri: jpeg });
    expect(res.status).toBe(404);
  });
});
