// Contact-message email notification (Resend), with a mocked fetch:
// the message must always land in the dashboard inbox, the email is a
// best-effort copy, and a Resend failure never fails the visitor.
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { newDb } from 'pg-mem';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app.js');
const { sendContactNotification, escapeHtml } = require('../src/notify.js');

const ADMIN = { email: 'admin@example.com', password: 'test-password-123' };
const VISITOR = {
  name: 'Sara Recruiter',
  email: 'sara@company.example',
  message: 'Hello Adnane, we liked your Sayara project. Are you available for a call?',
};

function makeApp(notifyOptions = {}) {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  const db = { query: (t, p) => pool.query(t, p) };
  const app = createApp({
    db,
    jwtSecret: 'test-secret-not-for-production',
    adminEmail: ADMIN.email,
    adminPassword: ADMIN.password,
    isProduction: false,
    ...notifyOptions,
  });
  return { app, db };
}

async function savedMessages(db) {
  // First request creates the tables; call after a submission.
  const { rows } = await db.query('SELECT name, email, message FROM messages ORDER BY id');
  return rows;
}

describe('contact email notification', () => {
  it('sends via Resend when the API key is set, and still saves the message', async () => {
    const calls = [];
    const { app, db } = makeApp({
      resendApiKey: 're_test_key',
      notifyFetch: async (url, options) => {
        calls.push({ url, options });
        return { ok: true, status: 200 };
      },
    });

    const res = await request(app).post('/api/messages').send(VISITOR);
    expect(res.status).toBe(201);
    expect(await savedMessages(db)).toHaveLength(1);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.resend.com/emails');
    expect(calls[0].options.method).toBe('POST');
    expect(calls[0].options.headers.Authorization).toBe('Bearer re_test_key');
    const body = JSON.parse(calls[0].options.body);
    // Recipient defaults to the admin email; sender defaults to the
    // Resend free-tier address; reply goes straight to the visitor.
    expect(body.to).toEqual([ADMIN.email]);
    expect(body.from).toContain('onboarding@resend.dev');
    expect(body.reply_to).toBe(VISITOR.email);
    expect(body.subject).toContain(VISITOR.name);
    expect(body.text).toContain(VISITOR.message);
    expect(body.text).toContain('https://adnane-mld-portfolio.vercel.app/admin');
    expect(body.html).toContain(VISITOR.message);
    expect(body.html).toContain('https://adnane-mld-portfolio.vercel.app/admin');
  });

  it('honours CONTACT_NOTIFY_EMAIL and RESEND_FROM overrides', async () => {
    const calls = [];
    const { app } = makeApp({
      resendApiKey: 're_test_key',
      contactNotifyEmail: 'inbox@example.com',
      resendFrom: 'Adnane <hello@example.com>',
      siteUrl: 'https://example.com/',
      notifyFetch: async (url, options) => {
        calls.push({ url, options });
        return { ok: true, status: 200 };
      },
    });

    const res = await request(app).post('/api/messages').send(VISITOR);
    expect(res.status).toBe(201);
    const body = JSON.parse(calls[0].options.body);
    expect(body.to).toEqual(['inbox@example.com']);
    expect(body.from).toBe('Adnane <hello@example.com>');
    expect(body.text).toContain('https://example.com/admin');
  });

  it('skips sending when no API key is configured', async () => {
    let called = false;
    const { app, db } = makeApp({
      resendApiKey: '',
      notifyFetch: async () => {
        called = true;
        return { ok: true, status: 200 };
      },
    });

    const res = await request(app).post('/api/messages').send(VISITOR);
    expect(res.status).toBe(201);
    expect(called).toBe(false);
    expect(await savedMessages(db)).toHaveLength(1);
  });

  it('a Resend failure does not break the submission', async () => {
    const { app, db } = makeApp({
      resendApiKey: 're_test_key',
      notifyFetch: async () => ({ ok: false, status: 500 }),
    });

    const res = await request(app).post('/api/messages').send(VISITOR);
    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(await savedMessages(db)).toHaveLength(1);
  });

  it('a network error does not break the submission', async () => {
    const { app, db } = makeApp({
      resendApiKey: 're_test_key',
      notifyFetch: async () => {
        throw new Error('network down');
      },
    });

    const res = await request(app).post('/api/messages').send(VISITOR);
    expect(res.status).toBe(201);
    expect(await savedMessages(db)).toHaveLength(1);
  });

  it('escapes visitor input in the HTML email', async () => {
    const calls = [];
    const result = await sendContactNotification(
      {
        name: '<script>alert(1)</script>',
        email: 'evil@example.com',
        message: 'Hi <b>there</b> & "friends"',
      },
      {
        apiKey: 're_test_key',
        to: 'admin@example.com',
        fetchImpl: async (url, options) => {
          calls.push({ url, options });
          return { ok: true, status: 200 };
        },
      }
    );
    expect(result).toEqual({ sent: true });
    const body = JSON.parse(calls[0].options.body);
    expect(body.html).not.toContain('<script>');
    expect(body.html).toContain('&lt;script&gt;');
    expect(body.html).toContain('&lt;b&gt;there&lt;/b&gt; &amp; &quot;friends&quot;');
    expect(escapeHtml(`a & <b> "c" 'd'`)).toBe('a &amp; &lt;b&gt; &quot;c&quot; &#39;d&#39;');
  });

  it('reports skipped without key or recipient, without calling fetch', async () => {
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return { ok: true, status: 200 };
    };
    expect(await sendContactNotification(VISITOR, { apiKey: '', to: 'a@b.c', fetchImpl })).toEqual({
      sent: false,
      skipped: true,
    });
    expect(await sendContactNotification(VISITOR, { apiKey: 're_x', to: '', fetchImpl })).toEqual({
      sent: false,
      skipped: true,
    });
    expect(called).toBe(false);
  });
});
