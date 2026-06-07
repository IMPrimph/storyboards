# Ad Storyboard Copilot

A web-based **creative copilot** that turns a high-level ad idea (or a dropped
reference ad / product photo) into a **briefable, annotated storyboard** (or a
static-ad comp). AI proposes at every stage; your only required action is
"Continue."

Built with **Next.js 16** (App Router) · TypeScript · Tailwind · Drizzle ORM
(Postgres) · a swappable AI seam (OpenAI for text, Gemini for images).

---

## Prerequisites

- **Node.js 20+** (developed on Node 22) and npm 10+
- A **Postgres** database — any will do. A free [Neon](https://neon.tech)
  project is the easiest; its connection string already includes `?sslmode=require`.
- *(Optional, for real AI output)* an **OpenAI** API key and a **Gemini**
  (Google AI Studio) API key.

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
#    then edit .env — at minimum set DATABASE_URL (see .env.example for the rest)

# 3. Create the database tables (syncs the Drizzle schema to your DB)
npm run db:push

# 4. Run the app
npm run dev
```

Open **http://localhost:3000**.

> **No keys? It still runs.** With `AI_PROVIDER=fake` (the default) the app uses
> a deterministic stub — every stage produces placeholder output, no API calls,
> no keys required. Perfect for a first look or a demo. Set `AI_PROVIDER=real`
> plus a `GEMINI_API_KEY` to get real generated copy and images (one key covers
> both).

## Configuration

All configuration is via environment variables in `.env`. See
[`.env.example`](./.env.example) for the full annotated list. Summary:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Recommended | in-memory fallback | Postgres connection (projects + job queue). Without it, data is lost on restart. |
| `AI_PROVIDER` | No | `fake` | `real` to call Gemini (text + images), anything else for the offline stub. |
| `GEMINI_API_KEY` | If `real` | — | A single key powers **both** text/JSON and image generation. |
| `GEMINI_TEXT_MODEL` | No | `gemini-2.5-flash` | Override the text model (`gemini-2.5-pro` for higher-quality copy). |
| `GEMINI_IMAGE_MODEL` | No | `gemini-2.5-flash-image` | Draft-tier image model. |
| `GEMINI_IMAGE_MODEL_HIFI` | No | `gemini-3.1-flash-image` | Hi-fi-tier image model. |

> Text generation runs through Gemini too, so one `GEMINI_API_KEY` is all `real` mode needs. The OpenAI adapter (`src/lib/ai/openai.ts`) is kept as a dormant, drop-in alternative.

## Database

The schema lives in [`src/lib/db/schema.ts`](./src/lib/db/schema.ts) (two
tables: `projects` and `jobs`). To apply it to a fresh database:

```bash
npm run db:push      # push the current schema straight to DATABASE_URL
```

This project uses Drizzle's `push` workflow (schema-as-source-of-truth), so
there are no migration files to run — `db:push` brings any database in line with
the schema. Re-run it after changing `schema.ts`.

Generated images are written to `public/generated/` and uploads to
`public/uploads/` — both are gitignored and recreated at runtime.

## Useful scripts

```bash
npm run dev        # start the dev server (http://localhost:3000)
npm run build      # production build
npm run start      # serve the production build
npm run db:push    # sync the Drizzle schema to the database
npm run test:run   # run the unit tests once (Vitest)
npm run typecheck  # TypeScript type-check, no emit
npm run lint       # ESLint
```

## Project layout

```
src/lib/domain/    artifact types + zod schemas (Brief, Concept, Script, …)
src/lib/ai/        AiProvider interface; FakeProvider + real OpenAI/Gemini adapters
src/lib/pipeline/  the 6-stage engine (Intake → Concept → Script → Reference → Storyboard → Export)
src/lib/jobs/      Postgres-backed job queue + in-process worker (no Redis)
src/lib/db/        Drizzle schema + client
src/lib/repo/      ProjectRepository (Postgres + in-memory implementations)
src/app/           pages + REST API routes
```

See [`PROGRESS.md`](./PROGRESS.md) for the detailed build log and milestone notes.

## Troubleshooting

- **`DATABASE_URL is not set`** — copy `.env.example` to `.env` and fill in
  `DATABASE_URL`, then restart.
- **SSL / connection errors with Postgres** — make sure the URL ends with
  `?sslmode=require` (required by Neon and most hosted Postgres).
- **Edited the pipeline/worker but nothing changed** — the in-process job
  worker is a singleton started at boot; restart `npm run dev` (hot reload
  won't restart the running loop).
