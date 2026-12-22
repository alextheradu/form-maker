# Formwork

A form builder for Hack Club: a drag-and-drop editor, logic, your own design, Hack Club sign-in and response reviewing, with nothing behind a paywall.

![The editor](public/editor.webp)

## What it does

**Editor.** Fields are dragged onto the page itself and edited in place. Drop one beside another to make columns. Pages, a cover, a review page and endings sit along the bottom. Undo, version history, keyboard shortcuts and a desktop/mobile preview are built in.

**Fields.** Short and long answer, rich text, password, email, phone, URL, social links, address, GitHub repo, number, currency; multiple choice, picture choice, checkboxes, dropdown, multiselect, yes/no, checkbox, switch, agreements, matrix; date, time, date and time, date range, weekly availability, time zone, scheduling; rating, slider, opinion scale, NPS, ranking; file upload, signature, voice recording, location, color, table, hidden; card payments, a picker for Airtable records and one for another form's responses. Collapsible sections, headings, text, banners, images, video, PDFs, HTML and dividers for everything around them.

**Logic.** Show or hide fields and pages, and branch between pages and endings on a map. Rules can read any earlier answer, a calculation, the quiz score, a URL parameter or the person's Hack Club account. Any text can include earlier answers.

**Design.** Plain, card, image beside, image behind, one question at a time, or chat. Backgrounds, fonts, colors, corners, frames and custom CSS. With your own AI key it can design a theme from a description, a GitHub repo, a website or screenshots, and write whole forms. Without a key, copy a ready-made prompt into Claude, ChatGPT or any agent and paste its reply. Or connect Claude, ChatGPT or any MCP client to `/mcp` and it writes and designs forms directly, as drafts, after signing in with your account. Either way the result is checked for readable text and stray CSS, and shown on a form before you use it.

**Hack Club.** Sign in with Hack Club Auth. Limit a form to verified or YSWS-eligible people, and fill in (and lock) names, emails, Slack IDs and addresses from their account.

**Results.** A table with filters and CSV/JSON export, unfinished responses, per-question charts and drop-off analytics. Forms can also be reviewed: accept, reject or ask for more, with Slack or email messages, blind review and notes. Pick which answers get rated and how much each counts, and everyone is ranked by the average across reviewers.

**Scheduling and payments.** A scheduling field offers times from your weekly hours, skips what a connected calendar (any private iCal address) marks busy, never books a slot past its capacity, and attaches an invite to emails. A payment field uses your own Stripe account, for a fixed price or a calculated total. The card is held while the form is filled in and charged only when the response is saved.

**PDFs.** Download any response as a PDF, or offer one on the ending page.

**Integrations.** Airtable (creates a record per response and updates it on edits), Slack through your own bot (channel posts, messages to respondents, channel invites), Discord, email and signed webhooks. Embeds inline, as a popup or as a side panel.

## Run it locally

```bash
pnpm install
cp .env.example .env   # nothing is required for local dev
DEV_LOGIN=1 pnpm dev
```

Open http://localhost:3000. With `DEV_LOGIN=1` you can sign in as made-up people at `/auth/dev`, and without `DATABASE_URL` it uses an embedded Postgres (PGlite) in `.data/`. Checks: `pnpm test` and `pnpm typecheck`.

## Deploy on Hack Club Orchard

1. **Make a Hack Club Auth app** at auth.hackclub.com with redirect URI `https://<your-domain>/auth/callback`.
2. **Create the app in Orchard** from this repo (it has a Dockerfile). Port **3000**, reach **Public link**.
3. **Add a Postgres database** in the same project and bind it to the app as `DATABASE_URL` (Variables → Use a resource). Migrations run on start.
4. **Set variables** (see `.env.example`): `BASE_URL`, `NUXT_APP_SECRET` (secret, 32+ chars, e.g. `openssl rand -base64 32`), `HCA_CLIENT_ID`, `HCA_CLIENT_SECRET` (secret). The rest are optional: `ADMIN_IDS`, `ALLOWED_CREATORS`, `AI_BASE_URL=https://ai.hackclub.com/proxy/v1` and `AI_MODEL=anthropic/claude-opus-5.5` for Hack Club AI (people add their own key when they sign up; `AI_API_KEY` is only for admins without one), `SMTP_URL`/`SMTP_FROM`, `TURNSTILE_*`, `S3_*`.
5. **Deploy.** The health check is `GET /api/health`.

Every external endpoint (Hack Club Auth, the AI API, GitHub, Slack, Airtable, Stripe, Turnstile, Google Fonts, the Hack Club assets CDN) can be pointed elsewhere with a variable. `.env.example` lists them with their defaults.

Uploads are stored in Postgres by default, so Orchard's database backups cover them and no volume is needed. Set `S3_*` to use object storage instead. The app keeps no state on disk, so you can run several replicas. Rate limits are per replica.

## How it's built

Nuxt 4, Nuxt UI, Drizzle on Postgres, and nuxt-auth-utils for sessions.

| | |
|---|---|
| `shared/forms/` | The form engine: fields and their validation, logic, formulas, scoring, row layout. The browser and server run the same code, and the server checks everything again. |
| `shared/theme/` | Theme schema, presets, the CSS variables they turn into, and the clean-up for AI-made themes. |
| `server/utils/{oauth,mcp}.ts` | Signing AI apps in, and what they can do. |
| `shared/ai/` | What an AI is told and the format it answers in, for the built-in AI and for pasted prompts. |
| `server/` | API, Hack Club sign-in, uploads, notifications, integrations, the AI designer. |
| `app/components/form/` | The form people fill in. The editor's canvas renders the same components. |
| `app/composables/useEditor.ts` | Editor state: selection, undo and every change to a draft. |
| `app/components/{editor,theme,settings,integrate,results}/` | One folder per part of the app. |

To add a field type: add it to `FIELD_TYPES` in `shared/forms/types.ts`, describe and validate it in `shared/forms/fields.ts`, give it an input in `app/components/form/input/`, and list it in `app/utils/palette.ts`.

Integration tokens are encrypted with a key derived from `NUXT_APP_SECRET`. If you change that secret, people sign in again and reconnect their integrations.
