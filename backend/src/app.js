// Express API for the portfolio.
//
// Public:  GET /api/content, POST /api/messages, CV + photo download.
// Admin:   everything under /api/admin plus /api/auth — protected by a
//          JWT in an httpOnly cookie, checked on the server for every
//          request (the frontend hiding a button is not security).
//
// createApp() takes its database as an argument, which is what makes
// the API testable: tests pass an in-memory PostgreSQL (pg-mem),
// production passes the real Neon pool. Same SQL either way.

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initDatabase } = require('./seed');
const v = require('./validate');
const { LANGS: TRANSLATE_LANGS, TranslateError, translateFields } = require('./translate');
const { sendContactNotification } = require('./notify');

const COOKIE = 'portfolio_admin';
const PHOTO_MAX = 800 * 1024; // 800 KB stored photo cap
const CV_MAX = 1500 * 1024; // 1.5 MB stored CV cap
const IMAGE_MAX = 1500 * 1024; // 1.5 MB stored project/certificate image cap

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// Simple in-memory rate limiter (per IP). Enough for a portfolio;
// a multi-instance deployment would move this to the database/Redis.
function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) {
      return res.status(429).json({ error: message });
    }
    list.push(now);
    hits.set(key, list);
    next();
  };
}

function createApp(options = {}) {
  const db = options.db || null;
  const jwtSecret = options.jwtSecret || process.env.JWT_SECRET || '';
  const adminEmail = options.adminEmail ?? process.env.ADMIN_EMAIL;
  const adminPassword = options.adminPassword ?? process.env.ADMIN_PASSWORD;
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  // Translation provider config (server-side only; tests inject a mock fetch).
  const translateOptions = {
    fetchImpl: options.translateFetch,
    deeplApiKey: options.deeplApiKey ?? process.env.DEEPL_API_KEY ?? '',
    translateProvider: options.translateProvider ?? process.env.TRANSLATE_PROVIDER ?? '',
    // Falls back to the admin email: MyMemory gives a higher free
    // daily quota when a valid email is sent with the request.
    translateEmail: options.translateEmail ?? process.env.TRANSLATE_EMAIL ?? adminEmail ?? '',
  };
  // Contact-message email notification (Resend). Optional: without
  // RESEND_API_KEY messages are saved to the dashboard only, as
  // before. The recipient defaults to the admin email.
  const notifyOptions = {
    fetchImpl: options.notifyFetch,
    apiKey: options.resendApiKey ?? process.env.RESEND_API_KEY ?? '',
    to: options.contactNotifyEmail ?? process.env.CONTACT_NOTIFY_EMAIL ?? adminEmail ?? '',
    from: options.resendFrom ?? process.env.RESEND_FROM ?? '',
    siteUrl: options.siteUrl ?? process.env.SITE_URL ?? '',
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Basic security headers on every API response.
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Lazily create tables + seed content + admin on first request.
  // This is what makes the Vercel deploy work without a manual step,
  // and it is idempotent, so later requests skip it.
  let initPromise = null;
  function ensureInit() {
    if (!db) return Promise.resolve();
    if (!initPromise) {
      initPromise = initDatabase(db, { adminEmail, adminPassword }).catch((err) => {
        initPromise = null; // allow a retry on the next request
        throw err;
      });
    }
    return initPromise;
  }

  app.use('/api', async (req, res, next) => {
    if (!db) {
      return res.status(503).json({
        error: 'Database is not configured yet. Set DATABASE_URL (see README).',
      });
    }
    try {
      await ensureInit();
      next();
    } catch (err) {
      console.error('Database init failed:', err.message);
      res.status(503).json({ error: 'Database is unavailable. Please try again later.' });
    }
  });

  const wrap = (fn) => (req, res) =>
    fn(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: 'Something went wrong on the server.' });
    });

  // ---------- public content ----------

  async function readContent() {
    const [profile, projects, skills, experience, education, languages, certifications] =
      await Promise.all([
        db.query('SELECT * FROM profile WHERE id = 1'),
        db.query('SELECT * FROM projects ORDER BY sort, id'),
        db.query('SELECT * FROM skills ORDER BY sort, id'),
        db.query('SELECT * FROM experience ORDER BY sort, id'),
        db.query('SELECT * FROM education ORDER BY sort, id'),
        db.query('SELECT * FROM languages ORDER BY sort, id'),
        db.query('SELECT * FROM certifications ORDER BY sort, id'),
      ]);
    const p = profile.rows[0];
    return {
      profile: p
        ? {
            name: p.name,
            headline: p.headline,
            tagline: p.tagline,
            about: p.about,
            availability: p.availability,
            email: p.email,
            phone: p.phone,
            whatsappEnabled: p.whatsapp_enabled,
            location: p.location,
            github: p.github,
            linkedin: p.linkedin,
            // Uploaded photo is served by the API; otherwise the bundled file.
            photoUrl: p.photo_data ? '/api/profile/photo' : '/portrait.jpg',
            accent: p.accent || 'navy-amber',
            hasCvEn: Boolean(p.cv_en_data),
            hasCvFr: Boolean(p.cv_fr_data),
          }
        : null,
      projects: projects.rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        // Uploaded image wins over the stored path/URL.
        image: r.image_data ? `/api/projects/${r.id}/image` : r.image,
        imagePath: r.image,
        hasUploadedImage: Boolean(r.image_data),
        imageAlt: r.image_alt,
        title: r.title,
        problem: r.problem,
        features: r.features,
        challenge: r.challenge,
        limits: r.limits,
        stack: r.stack,
        liveUrl: r.live_url,
        codeUrl: r.code_url,
        sort: r.sort,
      })),
      skills: skills.rows.map((r) => ({
        id: r.id,
        title: r.title,
        items: r.items,
        proof: r.proof,
        sort: r.sort,
      })),
      experience: experience.rows.map((r) => ({
        id: r.id,
        period: r.period,
        title: r.title,
        place: r.place,
        kind: r.kind,
        detail: r.detail,
        sort: r.sort,
      })),
      education: education.rows.map((r) => ({
        id: r.id,
        period: r.period,
        title: r.title,
        place: r.place,
        detail: r.detail,
        sort: r.sort,
      })),
      languages: languages.rows.map((r) => ({
        id: r.id,
        name: r.name,
        level: r.level,
        sort: r.sort,
      })),
      certifications: certifications.rows.map((r) => ({
        id: r.id,
        name: r.title,
        issuer: r.issuer,
        date: r.issued || {},
        imageUrl: r.image_data ? `/api/certifications/${r.id}/image` : r.image_url || undefined,
        imagePath: r.image_url || '',
        hasUploadedImage: Boolean(r.image_data),
        sort: r.sort,
      })),
    };
  }

  app.get(
    '/api/health',
    wrap(async (req, res) => {
      await db.query('SELECT 1');
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/content',
    wrap(async (req, res) => {
      res.json(await readContent());
    })
  );

  app.get(
    '/api/profile/photo',
    wrap(async (req, res) => {
      const { rows } = await db.query('SELECT photo_data FROM profile WHERE id = 1');
      const data = rows[0] && rows[0].photo_data;
      if (!data) return res.status(404).json({ error: 'No uploaded photo.' });
      const match = data.match(/^data:([^;]+);base64,(.+)$/);
      res.setHeader('Content-Type', match[1]);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(Buffer.from(match[2], 'base64'));
    })
  );

  // Uploaded project/certificate images, served from the database.
  function serveUploadedImage(table) {
    return wrap(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
      const { rows } = await db.query(`SELECT image_data FROM ${table} WHERE id = $1`, [id]);
      const data = rows[0] && rows[0].image_data;
      if (!data) return res.status(404).json({ error: 'No uploaded image.' });
      const match = data.match(/^data:([^;]+);base64,(.+)$/);
      res.setHeader('Content-Type', match[1]);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(Buffer.from(match[2], 'base64'));
    });
  }
  app.get('/api/projects/:id/image', serveUploadedImage('projects'));
  app.get('/api/certifications/:id/image', serveUploadedImage('certifications'));

  // CV download: uploaded PDF from the dashboard wins; otherwise the
  // PDF bundled with the site. German visitors get the English CV.
  app.get(
    '/api/cv/:lang',
    wrap(async (req, res) => {
      const lang = req.params.lang === 'fr' ? 'fr' : 'en';
      const column = lang === 'fr' ? 'cv_fr_data' : 'cv_en_data';
      const { rows } = await db.query(`SELECT ${column} AS data FROM profile WHERE id = 1`);
      const data = rows[0] && rows[0].data;
      if (!data) {
        return res.redirect(
          302,
          lang === 'fr' ? '/cv/CV_Adnane_Mouloudi_FR.pdf' : '/cv/CV_Adnane_Mouloudi_EN.pdf'
        );
      }
      const base64 = data.split(',')[1];
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="CV_Adnane_Mouloudi_${lang.toUpperCase()}.pdf"`
      );
      res.send(Buffer.from(base64, 'base64'));
    })
  );

  // ---------- contact messages (public write, admin read) ----------

  app.post(
    '/api/messages',
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 20,
      message: 'Too many messages. Please try again later.',
    }),
    wrap(async (req, res) => {
      const body = req.body || {};
      // Honeypot: a hidden field humans never fill. Bots do.
      if (body.website) return res.status(201).json({ ok: true });
      const errors = [];
      const name = v.text(body.name, 'name', errors, { max: 120 });
      const email = v.email(body.email, 'email', errors);
      const message = v.text(body.message, 'message', errors, { max: 4000 });
      if (message !== null && message.length < 10) {
        errors.push('message must be at least 10 characters');
      }
      if (errors.length) return res.status(400).json({ error: errors.join('. ') });
      await db.query('INSERT INTO messages (name, email, message) VALUES ($1,$2,$3)', [
        name,
        email,
        message,
      ]);
      // Heads-up email copy (best-effort). The message is already
      // saved, so a Resend outage must never fail the visitor's
      // submission — log it and still answer success. Awaited rather
      // than fire-and-forget because a serverless function may be
      // frozen as soon as the response is sent.
      try {
        await sendContactNotification({ name, email, message }, notifyOptions);
      } catch (err) {
        console.error('Contact email notification failed:', err.message);
      }
      res.status(201).json({ ok: true });
    })
  );

  // ---------- auth ----------

  function setAuthCookie(res, token) {
    const parts = [
      `${COOKIE}=${encodeURIComponent(token)}`,
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      `Max-Age=${7 * 24 * 60 * 60}`,
    ];
    if (isProduction) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function requireAdmin(req, res, next) {
    if (!jwtSecret) {
      return res.status(503).json({ error: 'JWT_SECRET is not configured on the server.' });
    }
    const token = parseCookies(req)[COOKIE];
    if (!token) return res.status(401).json({ error: 'Not signed in.' });
    try {
      req.admin = jwt.verify(token, jwtSecret);
      next();
    } catch {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
  }

  app.post(
    '/api/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      message: 'Too many sign-in attempts. Wait 15 minutes.',
    }),
    wrap(async (req, res) => {
      if (!jwtSecret) {
        return res.status(503).json({ error: 'JWT_SECRET is not configured on the server.' });
      }
      const errors = [];
      const email = v.email((req.body || {}).email, 'email', errors);
      const password = v.text((req.body || {}).password, 'password', errors, { max: 200 });
      if (errors.length) return res.status(400).json({ error: errors.join('. ') });
      const { rows } = await db.query(
        'SELECT id, email, password_hash FROM admin_users WHERE email = $1',
        [email]
      );
      const user = rows[0];
      // Same answer for unknown email and wrong password.
      const ok = user && (await bcrypt.compare(password, user.password_hash));
      if (!ok) return res.status(401).json({ error: 'Wrong email or password.' });
      const token = jwt.sign({ sub: user.id, email: user.email }, jwtSecret, { expiresIn: '7d' });
      setAuthCookie(res, token);
      res.json({ ok: true, email: user.email });
    })
  );

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAdmin, (req, res) => {
    res.json({ email: req.admin.email });
  });

  app.post(
    '/api/auth/change-password',
    requireAdmin,
    wrap(async (req, res) => {
      const errors = [];
      const current = v.text((req.body || {}).currentPassword, 'currentPassword', errors, {
        max: 200,
      });
      const next = v.text((req.body || {}).newPassword, 'newPassword', errors, { max: 200 });
      if (next !== null && next.length < 10) {
        errors.push('newPassword must be at least 10 characters');
      }
      if (errors.length) return res.status(400).json({ error: errors.join('. ') });
      const { rows } = await db.query('SELECT password_hash FROM admin_users WHERE id = $1', [
        req.admin.sub,
      ]);
      if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) {
        return res.status(401).json({ error: 'Current password is wrong.' });
      }
      const hash = await bcrypt.hash(next, 12);
      await db.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [
        hash,
        req.admin.sub,
      ]);
      res.json({ ok: true });
    })
  );

  // ---------- admin ----------

  app.get(
    '/api/admin/overview',
    requireAdmin,
    wrap(async (req, res) => {
      const counts = {};
      for (const table of ['projects', 'experience', 'skills', 'certifications', 'messages']) {
        const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
        counts[table] = rows[0].n;
      }
      const { rows } = await db.query(
        'SELECT COUNT(*)::int AS n FROM messages WHERE is_read = false'
      );
      counts.unreadMessages = rows[0].n;
      res.json(counts);
    })
  );

  // One generic CRUD builder for the four editable collections.
  // Each entity declares how to validate its body and map it to columns.
  const entities = {
    projects: {
      table: 'projects',
      validate(body, errors) {
        return {
          slug: v.text(body.slug, 'slug', errors, { max: 80 }),
          name: v.text(body.name, 'name', errors, { max: 120 }),
          image: v.url(body.image, 'image', errors, { required: false }),
          image_alt: v.i18nText(body.imageAlt, 'imageAlt', errors, { required: false, max: 300 }),
          title: v.i18nText(body.title, 'title', errors, { max: 300 }),
          problem: v.i18nText(body.problem, 'problem', errors),
          features: v.i18nList(body.features, 'features', errors),
          challenge: v.i18nText(body.challenge, 'challenge', errors),
          limits: v.i18nText(body.limits, 'limits', errors, { required: false }),
          stack: v.stringList(body.stack, 'stack', errors),
          live_url: v.url(body.liveUrl, 'liveUrl', errors, { required: false }),
          code_url: v.url(body.codeUrl, 'codeUrl', errors, { required: false }),
          sort: v.sortOrder(body.sort, errors),
        };
      },
    },
    experience: {
      table: 'experience',
      validate(body, errors) {
        const kind = v.text(body.kind, 'kind', errors, { max: 30 });
        if (kind !== null && !['training', 'internship', 'job'].includes(kind)) {
          errors.push('kind must be training, internship or job');
        }
        return {
          period: v.i18nText(body.period, 'period', errors, { max: 120 }),
          title: v.i18nText(body.title, 'title', errors, { max: 300 }),
          place: v.text(body.place, 'place', errors, { max: 200 }),
          kind,
          detail: v.i18nText(body.detail, 'detail', errors),
          sort: v.sortOrder(body.sort, errors),
        };
      },
    },
    skills: {
      table: 'skills',
      validate(body, errors) {
        return {
          title: v.i18nText(body.title, 'title', errors, { max: 120 }),
          items: v.stringList(body.items, 'items', errors),
          proof: v.i18nText(body.proof, 'proof', errors, { required: false, max: 300 }),
          sort: v.sortOrder(body.sort, errors),
        };
      },
    },
    certifications: {
      table: 'certifications',
      validate(body, errors) {
        return {
          title: v.i18nText(body.name, 'name', errors, { max: 300 }),
          issuer: v.text(body.issuer, 'issuer', errors, { max: 200 }),
          issued: v.i18nText(body.date, 'date', errors, { required: false, max: 120 }),
          image_url: v.url(body.imageUrl, 'imageUrl', errors, { required: false }),
          sort: v.sortOrder(body.sort, errors),
        };
      },
    },
  };

  const JSON_COLUMNS = new Set([
    'image_alt',
    'title',
    'problem',
    'features',
    'challenge',
    'limits',
    'stack',
    'period',
    'detail',
    'items',
    'proof',
    'issued',
  ]);

  for (const [name, entity] of Object.entries(entities)) {
    app.get(
      `/api/admin/${name}`,
      requireAdmin,
      wrap(async (req, res) => {
        const content = await readContent();
        res.json(content[name]);
      })
    );

    app.post(
      `/api/admin/${name}`,
      requireAdmin,
      wrap(async (req, res) => {
        const errors = [];
        const data = entity.validate(req.body || {}, errors);
        if (errors.length) return res.status(400).json({ error: errors.join('. ') });
        const columns = Object.keys(data);
        const values = columns.map((c) =>
          JSON_COLUMNS.has(c) ? JSON.stringify(data[c]) : data[c]
        );
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        try {
          const { rows } = await db.query(
            `INSERT INTO ${entity.table} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING id`,
            values
          );
          res.status(201).json({ ok: true, id: rows[0].id });
        } catch (err) {
          if (/unique|duplicate/i.test(err.message)) {
            return res.status(409).json({ error: 'That slug already exists. Choose another one.' });
          }
          throw err;
        }
      })
    );

    app.put(
      `/api/admin/${name}/:id`,
      requireAdmin,
      wrap(async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
        const errors = [];
        const data = entity.validate(req.body || {}, errors);
        if (errors.length) return res.status(400).json({ error: errors.join('. ') });
        const columns = Object.keys(data);
        const values = columns.map((c) =>
          JSON_COLUMNS.has(c) ? JSON.stringify(data[c]) : data[c]
        );
        const sets = columns.map((c, i) => `${c} = $${i + 1}`).join(', ');
        try {
          const { rows } = await db.query(
            `UPDATE ${entity.table} SET ${sets} WHERE id = $${columns.length + 1} RETURNING id`,
            [...values, id]
          );
          if (!rows[0]) return res.status(404).json({ error: 'Record not found.' });
          res.json({ ok: true, id });
        } catch (err) {
          if (/unique|duplicate/i.test(err.message)) {
            return res.status(409).json({ error: 'That slug already exists. Choose another one.' });
          }
          throw err;
        }
      })
    );

    app.delete(
      `/api/admin/${name}/:id`,
      requireAdmin,
      wrap(async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
        const { rows } = await db.query(`DELETE FROM ${entity.table} WHERE id = $1 RETURNING id`, [
          id,
        ]);
        if (!rows[0]) return res.status(404).json({ error: 'Record not found.' });
        res.json({ ok: true });
      })
    );
  }

  app.put(
    '/api/admin/profile',
    requireAdmin,
    wrap(async (req, res) => {
      const body = req.body || {};
      const errors = [];
      const data = {
        name: v.text(body.name, 'name', errors, { max: 120 }),
        headline: v.i18nText(body.headline, 'headline', errors, { max: 200 }),
        tagline: v.i18nText(body.tagline, 'tagline', errors, { max: 1000 }),
        about: v.i18nText(body.about, 'about', errors),
        availability: v.i18nText(body.availability, 'availability', errors, { max: 300 }),
        email: v.email(body.email, 'email', errors),
        phone: v.text(body.phone, 'phone', errors, { required: false, max: 40 }),
        whatsapp_enabled: body.whatsappEnabled === true,
        location: v.i18nText(body.location, 'location', errors, { max: 120 }),
        github: v.url(body.github, 'github', errors, { required: false }),
        linkedin: v.url(body.linkedin, 'linkedin', errors, { required: false }),
        accent: v.accentPreset(body.accent, 'accent', errors),
      };
      if (errors.length) return res.status(400).json({ error: errors.join('. ') });
      await db.query(
        `UPDATE profile SET name=$1, headline=$2, tagline=$3, about=$4,
         availability=$5, email=$6, phone=$7, whatsapp_enabled=$8,
         location=$9, github=$10, linkedin=$11, accent=$12, updated_at=now()
       WHERE id = 1`,
        [
          data.name,
          JSON.stringify(data.headline),
          JSON.stringify(data.tagline),
          JSON.stringify(data.about),
          JSON.stringify(data.availability),
          data.email,
          data.phone,
          data.whatsapp_enabled,
          JSON.stringify(data.location),
          data.github,
          data.linkedin,
          data.accent,
        ]
      );
      res.json({ ok: true });
    })
  );

  // Uploads arrive as base64 data URIs in JSON (the frontend reads the
  // file, checks its size, and sends it). The server re-validates the
  // real file type and size before storing — client checks are UX only.
  function uploadRoute(path, column, kinds, maxBytes, label) {
    app.post(
      path,
      requireAdmin,
      wrap(async (req, res) => {
        const errors = [];
        const file = v.dataUriFile((req.body || {}).dataUri, label, errors, { kinds, maxBytes });
        if (errors.length) return res.status(400).json({ error: errors.join('. ') });
        await db.query(`UPDATE profile SET ${column} = $1, updated_at = now() WHERE id = 1`, [
          file.dataUri,
        ]);
        res.json({ ok: true });
      })
    );
    app.delete(
      path,
      requireAdmin,
      wrap(async (req, res) => {
        await db.query(`UPDATE profile SET ${column} = NULL, updated_at = now() WHERE id = 1`);
        res.json({ ok: true });
      })
    );
  }

  uploadRoute(
    '/api/admin/profile/photo',
    'photo_data',
    ['image/jpeg', 'image/png', 'image/webp'],
    PHOTO_MAX,
    'photo'
  );
  uploadRoute(
    '/api/admin/profile/cv-en',
    'cv_en_data',
    ['application/pdf'],
    CV_MAX,
    'CV (English)'
  );
  uploadRoute('/api/admin/profile/cv-fr', 'cv_fr_data', ['application/pdf'], CV_MAX, 'CV (French)');

  // Project/certificate image upload: same signature+size validation
  // as the profile photo. The frontend downscales before sending.
  function entityImageRoute(name, table, label) {
    app.post(
      `/api/admin/${name}/:id/image`,
      requireAdmin,
      wrap(async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
        const errors = [];
        const file = v.dataUriFile((req.body || {}).dataUri, label, errors, {
          kinds: ['image/jpeg', 'image/png', 'image/webp'],
          maxBytes: IMAGE_MAX,
        });
        if (errors.length) return res.status(400).json({ error: errors.join('. ') });
        const { rows } = await db.query(
          `UPDATE ${table} SET image_data = $1 WHERE id = $2 RETURNING id`,
          [file.dataUri, id]
        );
        if (!rows[0]) return res.status(404).json({ error: 'Record not found.' });
        res.json({ ok: true });
      })
    );
    app.delete(
      `/api/admin/${name}/:id/image`,
      requireAdmin,
      wrap(async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
        const { rows } = await db.query(
          `UPDATE ${table} SET image_data = NULL WHERE id = $1 RETURNING id`,
          [id]
        );
        if (!rows[0]) return res.status(404).json({ error: 'Record not found.' });
        res.json({ ok: true });
      })
    );
  }
  entityImageRoute('projects', 'projects', 'project image');
  entityImageRoute('certifications', 'certifications', 'certificate image');

  app.get(
    '/api/admin/messages',
    requireAdmin,
    wrap(async (req, res) => {
      const { rows } = await db.query(
        'SELECT id, name, email, message, is_read, created_at FROM messages ORDER BY created_at DESC, id DESC LIMIT 200'
      );
      res.json(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          message: r.message,
          isRead: r.is_read,
          createdAt: r.created_at,
        }))
      );
    })
  );

  app.patch(
    '/api/admin/messages/:id/read',
    requireAdmin,
    wrap(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
      const isRead = (req.body || {}).isRead !== false;
      const { rows } = await db.query(
        'UPDATE messages SET is_read = $1 WHERE id = $2 RETURNING id',
        [isRead, id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Message not found.' });
      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/messages/:id',
    requireAdmin,
    wrap(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
      const { rows } = await db.query('DELETE FROM messages WHERE id = $1 RETURNING id', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Message not found.' });
      res.json({ ok: true });
    })
  );

  // Auto-translate admin fields. Returns translations only — it never
  // saves anything; the admin reviews the filled fields, then Saves.
  app.post(
    '/api/admin/translate',
    requireAdmin,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 60,
      message: 'Too many translation requests. Wait a while and try again.',
    }),
    wrap(async (req, res) => {
      const body = req.body || {};
      const source = body.source;
      const targets = Array.isArray(body.targets) ? [...new Set(body.targets)] : [];
      const fields = body.fields;
      if (!TRANSLATE_LANGS.includes(source)) {
        return res.status(400).json({ error: 'source must be en, fr or de.' });
      }
      if (!targets.length || targets.some((t) => !TRANSLATE_LANGS.includes(t) || t === source)) {
        return res.status(400).json({ error: 'targets must be the other languages (en, fr, de).' });
      }
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
        return res.status(400).json({ error: 'fields must be an object of texts to translate.' });
      }
      const entries = Object.entries(fields);
      if (!entries.length || entries.length > 60) {
        return res.status(400).json({ error: 'Translate between 1 and 60 fields at a time.' });
      }
      let total = 0;
      for (const [key, text] of entries) {
        if (typeof text !== 'string' || text.length > 5000) {
          return res
            .status(400)
            .json({ error: `Field "${key}" must be text of at most 5000 characters.` });
        }
        total += text.length;
      }
      if (total > 20000) {
        return res
          .status(400)
          .json({ error: 'Too much text at once (20000 characters max). Translate fewer fields.' });
      }
      try {
        const result = await translateFields(fields, source, targets, translateOptions);
        res.json(result);
      } catch (err) {
        if (err instanceof TranslateError) {
          return res.status(err.status).json({ error: err.message });
        }
        throw err;
      }
    })
  );

  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));

  // JSON parse errors and anything else Express throws.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Upload is too large.' });
    }
    if (err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}

module.exports = { createApp };
