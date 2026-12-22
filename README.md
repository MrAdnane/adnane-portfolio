# Adnane Mouloudi — Full-Stack Portfolio

A complete portfolio web app, not just a front end: public site in
English, French and German, a real admin dashboard with sign-in, and
a contact form whose messages land in the dashboard inbox.

**Project stack:** React + Vite + TypeScript + Tailwind CSS on the
front, Node.js + Express API, PostgreSQL database, JWT auth with
bcrypt-hashed passwords, Vitest tests. That is this app's stack, not
a skills claim: the Skills section lists only what I studied at
OFPPT-ISTA Tinghir (HTML, CSS, JavaScript, React, Node.js, Express,
PHP, Laravel, Python, MySQL, MongoDB), plus C++ with Abu-Hadhoud. One Vercel project serves
both the site and the `/api` functions; the database is Neon Postgres.

## What it does

Public site:

- Hero with name, headline, availability, portrait, View Projects /
  Contact / Download CV (CV language follows the site language;
  German visitors get the English CV)
- Sayara, Vera and INJAZ with real screenshots, case studies
  (problem, what I built, main challenge, honest limits), working
  Live Demo and Code links
- Skills, Experience & training (training labelled as training),
  Education, Languages, a Certifications gallery with the real
  certificate images (click a card for the full document), honest About
- Contact form that saves the message to PostgreSQL
- WhatsApp button (can be switched off in the dashboard)
- Dark theme by default, light theme one tap away; EN / FR / DE
- If the API or database is ever down, the page renders from bundled
  seed content instead of going blank, and each section is wrapped in
  an error boundary so one broken record cannot crash the page

Admin dashboard at `/admin`:

- Sign in with email + password (JWT in an httpOnly cookie, checked
  on the server for every request, login rate-limited)
- Overview counts, including unread messages
- Create / edit / delete Projects, Experience, Skills and
  Certifications, each with English, French and German fields
- Skill logos are automatic: type a skill name (TypeScript, Docker,
  Vue.js…) and its brand logo appears in the editor preview and on
  the public site. Bundled skills are self-hosted; new names resolve
  through the simple-icons CDN by slug, with a generic mark and an
  editor note when no logo exists
- Profile editing: name, headline, tagline, about, availability,
  email, phone, WhatsApp toggle, GitHub, LinkedIn, location
- Site colours (v13): Admin → Profile → "Site colours" offers five
  curated accent presets — Navy + Amber (default), Deep Green +
  Emerald, Deep Teal + Cyan, Deep Violet + Lilac, Burgundy + Rose.
  Picking one previews instantly across the whole site (header,
  contact panel, footer, admin, logo brackets); Save stores it in
  the database for every visitor. Presets only, no free colour
  picker: every preset is contrast-checked (WCAG AA, dark + light)
  so text can never become unreadable. The choice is cached in the
  browser and applied before first paint, so there is no colour
  flash on reload. The favicon stays the amber `</>` mark.
- Project & certificate images (v13): in the Projects and
  Certifications editors you can upload an image file (JPG, PNG or
  WebP) instead of only typing a path/URL. The browser downscales
  it to at most 1600px and re-encodes it as JPEG before sending;
  the server re-checks the real file signature and a 1.5 MB cap.
  The uploaded image replaces the path/URL on the public site
  (carousel and lightbox included); removing it restores the
  path/URL. Uploads apply when you press Save, so new records work
  too. The path/URL field stays as an alternative.
- Upload profile photo and CV PDFs (English + French). Files are
  type-checked on the server (real file signature, not just the
  extension) and size-capped: photo 800 KB, CV 1.5 MB. They are
  stored in PostgreSQL as data URIs — simple and fine at this size;
  object storage (S3/Cloudinary) is the migration path if files grow
- Sidebar dashboard (collapses to a scrollable bar on mobile) with
  unread-messages badge, clickable overview stat cards, recent
  messages and quick actions
- Search/filter in every list, reorder records with ↑/↓ buttons,
  image thumbnails and previews, empty states, loading skeletons
- Toast feedback on save/delete/upload, unsaved-changes indicator
  with a discard confirmation before leaving a form, and inline
  validation messages (required fields, URLs, slug, email)
- Messages inbox: search, unread-only filter, read/unread, reply
  by email, delete
- Change password
- Auto-translation: write in one language, press "Translate from
  English" (per field group, or "Translate all fields" per record)
  and the other two languages are filled for you. It never saves by
  itself — filled fields are marked "auto — review", replacing
  existing text asks first, and you press Save when satisfied.
  Names and technologies (Sayara, Tinghir, Node.js, …) are protected
  from translation. Fallback chain: MyMemory (free, no key) is tried
  first — anonymous use has a small daily quota and quality is
  decent, not perfect, so always review, especially German. Setting
  `TRANSLATE_EMAIL` raises the free quota. If MyMemory fails or its
  quota is exhausted, DeepL automatically takes over when
  `DEEPL_API_KEY` is set; the admin shows which service translated
  and whether it was the backup. Set `TRANSLATE_PROVIDER=deepl` to
  flip the order (DeepL first, MyMemory backup). If both fail, your
  fields are left unchanged with a clear message.
  Getting a free DeepL key: create a free account at deepl.com
  (DeepL API Free plan, no card for the free tier in most regions),
  copy the Authentication Key from Account → API Keys (free keys end
  with `:fx`). Put it in `backend/.env` locally as
  `DEEPL_API_KEY=...` and in Vercel → Settings → Environment
  Variables in production. Never paste it in chat, never commit it,
  never put it in `.env.example`.

## Design (v2)

Deep navy ink (`#0A1628`) + warm amber identity, dark theme designed
first (light theme is a clean white/slate version of the same system,
not a beige wash). Header, contact panel and footer keep the navy
identity in both themes. Typography is self-hosted via Fontsource —
Space Grotesk for headings, Inter for body text, JetBrains Mono for
labels and numbers — so there is no Google Fonts runtime dependency.
All colours are semantic CSS variables in `src/index.css`, defined
once per theme; components (public site and admin) only use token
classes, so one `data-theme` flip repaints everything. Text, muted
text and accent text meet WCAG AA contrast in both themes. Motion is
subtle reveal-on-scroll and hover transitions, disabled for
`prefers-reduced-motion`. Projects are an editorial showcase (Sayara
featured, Vera/INJAZ alternating) with screenshots in browser frames,
not three equal cards.

## Architecture (how to explain it)

```
Browser ── React app (Vite build, static files)
   │
   ├── GET  /api/content ──────┐
   ├── POST /api/messages      │
   └── /admin ── /api/admin/*  │
                               ▼
                    Express app (backend/src/app.js)
                    - validation on every write
                    - JWT cookie auth for /api/admin/*
                    - rate limits on login + contact form
                               │
                               ▼
                    PostgreSQL (Neon)
                    profile, projects, skills, experience,
                    education, languages, certifications,
                    messages, admin_users
```

- `shared/content.json` is the single seed source: the database is
  seeded from it, and the frontend bundles it as fallback content.
  Seeding is idempotent and never overwrites dashboard edits.
- `backend/src/app.js` exports `createApp({ db })`. Locally,
  `backend/src/server.js` runs it on port 4000; on Vercel,
  `api/index.js` runs the same app as a serverless function. Tests
  inject an in-memory PostgreSQL (pg-mem), so the exact production
  SQL is tested without a database server.
- Translated fields are JSONB objects: `{ "en": "...", "fr": "...",
  "de": "..." }`. If French or German is left empty in the dashboard,
  the API fills it from English, so a record can never render blank.
- Passwords are bcrypt-hashed (cost 12). The session is a JWT in an
  httpOnly, SameSite=Lax cookie (Secure in production), valid 7 days.
- Uploads arrive as base64 data URIs in JSON; the server validates
  the declared type, the real file signature and the size before
  storing. Client-side checks are only for user experience.

## Run it locally

You need Node.js 20+. Unzip into a **fresh folder outside OneDrive**
(for example `C:\dev\adnane-portfolio-fullstack`), never over an old
copy.

Install both packages (frontend and backend each have a
`package.json` — both commands are required):

```powershell
npm install
npm --prefix backend install
```

### Option A — quick test, no database

Runs an in-memory PostgreSQL. Everything works (sign-in, dashboard,
messages), but data resets when the server stops.

Terminal 1 (backend):

```powershell
$env:USE_INMEMORY_DB="1"
$env:JWT_SECRET="any-long-random-text-for-local-testing"
$env:ADMIN_EMAIL="adn.mouloudi@gmail.com"
$env:ADMIN_PASSWORD="choose-a-test-password"
npm --prefix backend run dev
```

Terminal 2 (frontend):

```powershell
npm run dev
```

Open http://localhost:5173 — admin is at http://localhost:5173/admin
with the email/password you set above.

### Option B — real database (Neon)

1. Create a free project at neon.tech (choose a European region,
   e.g. Frankfurt). Copy the **pooled** connection string
   (the host contains `-pooler`).
2. Copy the example env file and fill in real values:

```powershell
Copy-Item backend\.env.example backend\.env
notepad backend\.env
```

   The file must be named exactly `.env`, not `.env.txt` (turn on
   "File name extensions" in Explorer if unsure). Real values go
   only in `backend/.env`; `.env.example` keeps placeholders.
   Generate `JWT_SECRET` with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

3. Seed the database (creates tables, inserts the correct content,
   creates your admin account; safe to run again):

```powershell
npm --prefix backend run seed
```

4. Start backend and frontend as in Option A (without the `$env:`
   lines — the backend reads `backend/.env` automatically).

## Tests and build

```powershell
npm test                      # frontend tests
npm --prefix backend test     # API tests (in-memory PostgreSQL)
npm run build                 # typecheck + production build
```

## Deploy to Vercel + Neon

1. Push this folder to a new GitHub repository (for example
   `adnane-portfolio`). Check first that `.env` and `backend/.env`
   are **not** in the commit — `.gitignore` already excludes them.
2. In Neon, create the project (European region) and copy the
   **pooled** connection string.
3. In Vercel: **Add New → Project**, import the repository.
   Framework preset: **Vite**. The included `vercel.json` already
   sets the install command (both packages), build command, output
   folder and the `/api` + SPA rewrites — do not override them.
4. In Vercel → Project → Settings → Environment Variables, add
   exactly these (Production):
   - `DATABASE_URL` — Neon pooled string
   - `JWT_SECRET` — long random secret (generate as above; never
     reuse a secret from another project)
   - `ADMIN_EMAIL` — your admin sign-in email
   - `ADMIN_PASSWORD` — a strong password you have not used elsewhere
   - `NODE_ENV` — `production`
   Optional, for admin auto-translation: `TRANSLATE_EMAIL` (higher
   free MyMemory quota), `DEEPL_API_KEY` (automatic DeepL backup
   when MyMemory fails; keep it secret, server-side only) and
   `TRANSLATE_PROVIDER=deepl` (DeepL first instead).
   Do **not** set `PORT` or `VITE_API_URL` — the serverless API does
   not use them. Changing variables later requires a redeploy.
5. Deploy. On the first API request the app creates the tables,
   seeds the correct content and creates your admin account
   automatically (no manual seed step needed in production).
6. Verify before sharing the link:
   - Home page loads with Sayara / Vera / INJAZ and real screenshots
   - `https://your-domain.vercel.app/api/health` answers `{"ok":true}`
   - Sign in at `/admin`, check Overview counts
     (3 projects, 4 experience, 10 certifications)
   - Send yourself a test message from the contact form and read it
     in Admin → Messages
   - Download CV in English and French
   - Change your admin password in Admin → Password
7. Then add the portfolio URL to both CVs and to LinkedIn, and
   replace the old Lovable link everywhere.

## Honest limits

- No email sending: contact messages are stored and read in the
  dashboard; there is no email notification and no password-reset
  email. If you forget the admin password, reset it by updating
  `ADMIN_PASSWORD` does **not** work (the account already exists) —
  delete the row in `admin_users` in the Neon SQL editor and restart
  / redeploy so it is recreated from the environment variables.
- Uploaded photo/CVs live in PostgreSQL as data URIs with size caps
  (800 KB / 1.5 MB). Right for a portfolio; move to object storage
  if files or traffic grow.
- Rate limiting is in-memory per instance — enough for a portfolio,
  not a substitute for a CDN/WAF at scale.
- Education and Languages are seeded content without dashboard CRUD
  (they rarely change); edit `shared/content.json` and reseed a fresh
  database, or update the rows in the Neon SQL editor.
- The public page falls back to bundled seed content if the API is
  down, so visitors always see the portfolio; the contact form and
  dashboard still need the API and say so honestly when it fails.
