# Formwork

A free, open form builder for Hack Club. It does what Fillout and Typeform do with no paywalls, and adds cont.d's review workflow, Hack Club sign-in, fully customizable layouts, and an AI designer that can make a form look like any repo, website or screenshot.

## What's in it

**Questions** (30 types): short answer, paragraph, email, phone, link, number (with units), multiple choice, checkboxes, dropdown (searchable), yes/no, ranking, matrix, agreements, opinion scale / NPS, rating (stars, hearts, thumbs, numbers), slider, date, time, color, file upload (multiple, type and size limits), signature, address, GitHub repo, time zone (filled in from the device), weekly availability, hidden fields, plus text, image, video and divider blocks. Picture choices, "Other" options, randomized order, side-by-side fields.

**Logic**: show or hide questions and pages on any earlier answer, Hack Club identity field or URL parameter (all/any rules, 13 operators); jumps between pages and straight to endings; calculated variables with a small, safe formula language (`if`, `round`, `sum`, `avg`, `concat`, `days_between`, `age`…); quiz scoring with points per option and answer keys; several endings chosen by rules, with redirects; `{{piping}}` of answers, variables, score and Hack Club fields into any text.

**Hack Club**: creators and respondents sign in with Hack Club Auth. Forms can require sign-in, verified people only, YSWS-eligible people only, or an allowlist. Questions can prefill (and lock) name, email, Slack ID, address, phone, birthday and verification status from the person's Hack Club account. Forms that need more scopes ask for them.

**Responses** (cont.d's workflow): statuses (new, in review, needs info, accepted, rejected, withdrawn); keyboard-driven inbox; decisions with notes, Slack DM or email to the person, and undo; per-question reviewer scoring with rubrics and weights; blind review that redacts names; internal comments and a timeline. Also partial responses (autosaved drafts), editing after sending, withdrawing, one response per person, a table view, a summary with charts, a funnel and drop-off analytics, and CSV/JSON export.

**Publishing**: draft and published versions, so live forms only change when you press Publish and old answers keep their questions. You can schedule opening and closing, cap responses, set a password and add a captcha (Turnstile). There's a custom link, QR code, prefill links and embeds (inline, popup, slider).

**Notifications**: Slack DMs to respondents, posts to a Slack channel, owner emails, respondent confirmation emails, and signed webhooks with a delivery log. Collaborators can be editors, reviewers or viewers.

**Design**: 5 layouts (classic card, one question at a time, split screen, minimal, chat). Backgrounds can be solid, gradient, image (blur, overlay), 8 patterns or 4 animated styles. You can set colors, Google or custom fonts, radii, borders, shadows, glass, input, choice and button styles, and window, retro window, terminal, browser, paper or sticker chrome. Progress styles, logo, cover image, page images and scoped custom CSS are all supported. There are 14 presets and a theme library.

**AI** (optional, Claude through Hack Club AI or the Anthropic API):
- **Design a theme:** from a description, a GitHub repo (it reads the CSS, components, fonts and wallpapers), a website, or screenshots. It copies the repo's images and fonts into the app.
- **Write a whole form:** from a description.

## Run it locally

```bash
pnpm install
cp .env.example .env   # nothing is required for local dev
DEV_LOGIN=1 pnpm dev
```

Open http://localhost:3000. With `DEV_LOGIN=1` you can sign in as made-up people at `/auth/dev`, and without `DATABASE_URL` it uses an embedded Postgres (PGlite) in `.data/`. Tests: `pnpm test`.

## Deploy on Hack Club Orchard

1. **Make a Hack Club Auth app** at auth.hackclub.com with redirect URI `https://<your-domain>/auth/callback`.
2. **Create the app in Orchard** from this repo (it has a Dockerfile). Port **3000**, reach **Public link**.
3. **Add a Postgres database** in the same project and bind it to the app as `DATABASE_URL` (Variables → Use a resource). Migrations run on start.
4. **Set variables** (see `.env.example`): `BASE_URL`, `NUXT_APP_SECRET` (secret, 32+ chars, e.g. `openssl rand -base64 32`), `HCA_CLIENT_ID`, `HCA_CLIENT_SECRET` (secret). The rest are optional: `ADMIN_IDS`, `ALLOWED_CREATORS`, `AI_API_KEY` (plus `AI_BASE_URL=https://ai.hackclub.com/proxy/v1` and `AI_MODEL=anthropic/claude-opus-5.5` for Hack Club AI), `SLACK_BOT_TOKEN`, `SMTP_URL`/`SMTP_FROM`, `TURNSTILE_*`, `S3_*`.
5. **Deploy.** The health check is `GET /api/health`.

Every external endpoint (Hack Club Auth, the Anthropic API, GitHub, Slack, Turnstile, Google Fonts, the Hack Club assets CDN) can be pointed elsewhere with a variable. `.env.example` lists them with their defaults.

Uploads are stored in Postgres by default, so Orchard's database backups cover them and no volume is needed. Set `S3_*` to use object storage instead. The app keeps no state on disk, so you can run several replicas. Rate limits are per replica.

## How it's built

Nuxt 4 (Vue 3), Drizzle ORM on Postgres, nuxt-auth-utils sessions, and the Anthropic SDK.

- `shared/`: the form engine (field registry, validation, logic, formula language, piping, quiz and review scoring, summaries) and the theme system. The browser and the server run exactly the same code, and the server re-validates everything.
- `server/`: API routes, Hack Club OAuth, storage, notifications, SSRF-safe fetching, and the AI designer.
- `app/components/form/`: the renderer, used by the public form, embeds, the builder canvas and theme previews.
