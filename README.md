# Adnane Mouloudi — Portfolio

My personal portfolio, built as a small full-stack app rather than a
static page: the public site, an admin dashboard I use to edit the
content, and a contact form whose messages land in that dashboard.

**Live:** https://adnane-mld-portfolio.vercel.app

![Portfolio home page](docs/screenshot.png)

The site is in English, French and German, dark by default with a
light theme. It presents three projects — Sayara (car-rental SaaS),
Vera (e-commerce) and INJAZ (focus timer) — each with a screenshot, a
short case study and working live/code links, plus skills,
experience, education, languages and my certificates.

A note on the stack below: it is what this app is built with, not a
list of my skills. The Skills section of the site lists what I studied
at OFPPT-ISTA Tinghir (HTML, CSS, JavaScript, React, Node.js, Express,
PHP, Laravel, Python, MySQL, MongoDB) plus C++.

## Features

Public site

- Trilingual content (EN/FR/DE), dark/light theme, responsive layout
- Project case studies: problem, what I built, main challenge, limits
- Certifications gallery with the real certificate images and a lightbox
- Downloadable CV (English/French; German visitors get the English one)
- Contact form stored in the database, with an email notification
  copy (Resend) when configured; optional WhatsApp button
- If the API or database is down, the page renders bundled seed
  content instead of going blank

Admin dashboard (`/admin`)

- Sign-in with a JWT in an httpOnly cookie, verified server-side on
  every request; login is rate-limited
- CRUD for projects, experience, skills and certifications, with
  EN/FR/DE fields, search, reordering and image upload
- Profile editing, including the WhatsApp toggle and five curated
  colour presets (contrast-checked, no free colour picker)
- Skill logos resolve automatically from the skill name
- "Translate from English" fills the French/German fields through
  MyMemory, with DeepL as a fallback when a key is configured; nothing
  is saved until I review it and press Save
- Messages inbox with read/unread state; each new message also
  arrives by email when `RESEND_API_KEY` is set (reply-to is the
  visitor, so answering is one click)
- Photo and CV upload, validated by file signature and size on the
  server

## Tech stack

| Layer    | Technology                                           |
| -------- | ---------------------------------------------------- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4           |
| Backend  | Node.js, Express                                     |
| Database | PostgreSQL (Neon in production)                      |
| Auth     | JWT (httpOnly cookie), bcrypt password hashing       |
| Tests    | Vitest, Supertest, pg-mem                            |
| Hosting  | Vercel (static site + serverless API), Neon Postgres |

## Architecture

One Vercel project serves everything: the built frontend as static
files, and every `/api/*` request through a serverless function that
runs the same Express app used in local development.

```mermaid
flowchart LR
    visitor[Visitor] --> site[React site<br/>static build]
    visitor --> api[Express API<br/>/api serverless function]
    site -->|fetch /api/content| api
    api --> db[(PostgreSQL<br/>Neon)]
    admin[Admin dashboard<br/>/admin] -->|JWT cookie| api
```

Content lives in PostgreSQL and is edited from the dashboard.
`shared/content.json` is the seed: it fills an empty database on first
request and doubles as the frontend fallback when the API is
unreachable. Seeding runs inside a transaction with an advisory lock,
so concurrent cold starts cannot insert the content twice.

## Project structure

```
.
├── api/            Vercel serverless entry point (CommonJS)
├── backend/
│   ├── src/        Express app, database, seed, translation, validation
│   └── tests/      API tests (Vitest + Supertest + pg-mem)
├── docs/           README screenshot
├── public/         Images, certificates, CV PDFs, favicons
├── shared/         content.json — seed data and frontend fallback
├── src/
│   ├── components/ Public sections and the admin dashboard
│   └── lib/        API client, content handling, skill icons, uploads
├── tests/          Frontend tests
├── index.html
├── vercel.json     Install/build commands and /api rewrites
└── vite.config.ts  Dev server, proxies /api to the backend
```

## Local setup

Requirements: Node.js 20 or newer. A PostgreSQL database is optional
for a first look (see `USE_INMEMORY_DB` below).

Install both packages — frontend and backend have separate
`node_modules`:

```bash
npm install
npm --prefix backend install
```

Create `backend/.env` from `.env.example` and fill in your values
(see the table below). Then run the two servers in two terminals:

```bash
npm --prefix backend run dev   # API on http://localhost:4000
npm run dev                    # site on http://localhost:5173
```

The Vite dev server proxies `/api` to the backend, so cookies behave
the same as in production. Open http://localhost:5173 for the site and
http://localhost:5173/admin for the dashboard. The admin account is
created from `ADMIN_EMAIL` / `ADMIN_PASSWORD` on the first API
request; change the password after signing in.

No database handy? Set `USE_INMEMORY_DB=1` in `backend/.env` to run
against an in-memory Postgres. Data resets when the backend stops —
fine for trying the dashboard, not for real content.

On Windows, `START-PORTFOLIO-ADMIN.bat` starts both servers and opens
the admin page.

## Environment variables

Set in `backend/.env` locally, and in the Vercel project settings in
production. Never commit real values; `.env.example` holds
placeholders only.

| Variable             | Required | Purpose                                             |
| -------------------- | -------- | --------------------------------------------------- |
| `DATABASE_URL`       | yes      | PostgreSQL connection string (Neon pooled URL)      |
| `JWT_SECRET`         | yes      | Signs admin session tokens; use a long random value |
| `ADMIN_EMAIL`        | yes      | First admin account, created on first request       |
| `ADMIN_PASSWORD`     | yes      | Its initial password; change it after sign-in       |
| `NODE_ENV`           | prod     | `production` on Vercel (it sets this itself)        |
| `USE_INMEMORY_DB`    | local    | `1` runs without a database, data resets on stop    |
| `PORT`               | local    | Backend port, default 4000; never set on Vercel     |
| `TRANSLATE_EMAIL`    | optional | Higher free MyMemory quota for admin translation    |
| `DEEPL_API_KEY`      | optional | DeepL fallback for admin translation                |
| `TRANSLATE_PROVIDER` | optional | Set to `deepl` to make DeepL the primary provider   |
| `RESEND_API_KEY`     | optional | Email copy of contact messages via Resend           |
| `CONTACT_NOTIFY_EMAIL` | optional | Notification recipient; defaults to `ADMIN_EMAIL` |
| `RESEND_FROM`        | optional | Notification sender; defaults to `onboarding@resend.dev` |
| `SITE_URL`           | optional | Dashboard link in the notification email            |

Email notifications: create a free account at
[resend.com](https://resend.com) **with the inbox that should
receive the messages** (on the free tier, Resend only delivers to
the account owner's email until a custom domain is verified), then
API Keys → Create API Key, and put the key in `RESEND_API_KEY`
(Vercel env in production). The key is a secret — never commit it or
paste it in chat. Without it, contact messages are saved to the
dashboard only. If sending fails, the message is still saved and the
visitor still sees success; the failure is logged server-side.

## Scripts

| Command                         | What it does                      |
| ------------------------------- | --------------------------------- |
| `npm run dev`                   | Frontend dev server (port 5173)   |
| `npm run build`                 | Type-check and production build   |
| `npm run preview`               | Preview the production build      |
| `npm test`                      | Frontend tests (37)               |
| `npm run format`                | Format the code with Prettier     |
| `npm --prefix backend run dev`  | API dev server (port 4000, watch) |
| `npm --prefix backend test`     | Backend tests (50)                |
| `npm --prefix backend run seed` | Seed the database from the CLI    |

## Testing

87 tests in total: 37 frontend, 50 backend. Backend tests run the
real Express app against pg-mem, an in-memory PostgreSQL that executes
the same SQL as production — they cover auth, admin CRUD, messages,
uploads, translation fallback, seed de-duplication and the contact
email notification (mocked Resend fetch).

```bash
npm test
npm --prefix backend test
```

## Deployment

The site runs on Vercel with a Neon Postgres database (Frankfurt
region). To deploy your own copy:

1. Create a Neon project and copy the **pooled** connection string
   (the host contains `-pooler`).
2. Import this repository into Vercel. Keep the root directory as
   `./` and the framework preset as Vite — `vercel.json` already
   defines the install/build commands and the `/api` rewrites.
3. Add the environment variables from the table above.
4. Deploy. The first API request creates the tables, seeds the
   content and creates the admin account.

Two details in `vercel.json` are load-bearing:

- The install command uses `--include=dev` for both packages. With
  `NODE_ENV=production`, npm would otherwise skip the dev
  dependencies and the build would fail because `tsc` and `vite` are
  missing.
- `api/package.json` pins the `api/` folder to CommonJS. The root
  package is ESM (`"type": "module"`), and the serverless entry point
  uses `require()`; without the pin the function crashes on load.

## Security notes

- Passwords are hashed with bcrypt; sessions are JWTs in httpOnly,
  SameSite cookies, marked Secure in production.
- Every admin route checks the session on the server; the dashboard
  UI alone grants nothing.
- Login and the contact form are rate-limited; input is validated on
  both client and server.
- Uploads are checked by file signature and size, not by extension.
- Secrets live only in environment variables — none in the repo.

Known limits, by design: no password reset by email, and the contact
notification needs a Resend API key (without one, messages are read
in the dashboard only). Uploaded files are stored in
PostgreSQL as data URIs, which is fine at this size. Object storage is
the migration path if they grow.

## Author

Adnane Mouloudi — junior full-stack developer, Tinghir, Morocco.
[GitHub](https://github.com/MrAdnane) ·
[LinkedIn](https://www.linkedin.com/in/adnane-mouloudi)

© 2026 Adnane Mouloudi. Personal project; the code is shared for
reference.
