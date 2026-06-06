# Ad Storyboard Copilot — Progress

> Quick-resume doc. If context is lost, read this + the design spec at
> `docs/superpowers/specs/2026-06-05-ad-storyboard-copilot-design.md`, then continue.

## End goal
A web-based **creative copilot** that turns a high-level ad idea (or a dropped reference ad / product) into a **briefable, annotated storyboard** (or a static-ad comp) for Meesho's video editors — minimizing human input (lazy-by-default: AI proposes, human reacts).

## Stack
Full-stack **TypeScript / Next.js** (App Router) · Tailwind · Vitest · zod · provider-abstracted AI (OpenAI/Gemini for text+vision, image models behind a swappable interface).

## Hard constraints (see spec §4)
- **Lazy-by-default**: every stage auto-drafts; user's only required action is "Continue."
- **Consistency via a per-project Reference Set** injected into every frame.
- **Brand-aware, not brand-compliant** (layout annotations, not pixel-perfect execution).
- **Model-swappable** behind a thin interface.
- **Batch-ready** architecture (single-flow now).
- Assistant does **NOT** commit (user handles git commits).

## Milestones
- **M1 — Walking skeleton** *(DONE — verified end-to-end on FakeProvider + Postgres)*: one-line idea → video storyboard, story ad, English, draft frames, end-to-end through all 6 stages (Intake → Concept → Script → Reference → Storyboard → Export). Runs fully on a FakeProvider (no API keys needed). Clickable web UI + REST API + Postgres persistence all working.
- **M2 — Async + quality** *(DONE)*: Postgres-backed job queue + in-process worker (no Redis); stage actions enqueue jobs and the UI polls live progress; draft→hi-fi fidelity tiers (hi-fi = `gemini-3.1-flash-image`); per-panel regenerate / edit-in-place / lock-hi-fi. Verified async over HTTP (fake) + worker-runs-real (live).
- **M3 — Product + static** *(DONE)*: multipart product-photo upload on the New page (+ ad-type selector auto/video/static) → stored under `public/uploads`, carried as `ProductRef`s into the Reference Set, threaded into panel generation (`referenceImageRefs` now includes products). Static mode collapses the pipeline to 1-3 standalone **hi-fi** compositions (headline/offer/CTA copy), skips character generation. Verified end-to-end with a static product ad (3 variations, hi-fi, product referenced). NOTE: real SKU fidelity needs a real product photo (a cartoon stand-in gets ignored in favor of text). Also fixed the awkward auto-title (now uses the first line, not raw first-8-words).
- **M4 — Reference-ad + language** *(DONE)*: added a **vision** capability (OpenAI image input via shared `src/lib/ai/images.ts`; `GenerateTextInput.images` threaded through `generateObject`). Upload a "reference ad to riff on" → intake **dissects** it (hook/structure/style) and adapts to Meesho; the reference image also seeds the style stage. Language selector (Hinglish/Hindi/English) forces `brief.languages` → `languageInstruction()` makes scripts + on-screen text come out in proper Devanagari Hindi (etc.). Verified: a festive saree reference ad → adapted throughline + concepts + Hindi script.
- M5 — Export polish (PDF/deck download).

## Architecture
```
src/lib/domain/    — artifact types + zod schemas (Brief, Concept, Script, ReferenceSet, Storyboard, Panel, Project)
src/lib/ai/        — AiProvider interface; FakeProvider; real adapters: openai.ts (text/JSON), gemini.ts (image), real.ts; structured.ts (zod-validated JSON gen); index.ts (getProvider by AI_PROVIDER)
src/lib/pipeline/  — engine.ts (runStage/advance/regenerate/lock/edit), stages.ts (6 stage runners), schemas.ts (LLM gen schemas), prompts.ts, progress.ts
src/lib/jobs/      — JobStore (memory + postgres), worker.ts (in-process loop), handler.ts (drives engine), index.ts (getJobStore/startWorker)
src/lib/db/        — Drizzle schema (projects, jobs) + client
src/lib/repo/      — ProjectRepository interface + InMemory + Postgres impls
src/app/           — pages (list, intake, [id] workspace, export) + API routes (projects, projects/[id], .../stage, jobs/[id])
```

## Status log
- 2026-06-05: Design approved. Spec written. Git initialized (no commits).
- 2026-06-05: M1 DONE. Scaffolded Next.js 16 + TS + Tailwind. Built domain schemas, swappable AI seam + FakeProvider, structured-output helper, 6-stage pipeline engine + per-panel regen, Postgres+Drizzle behind ProjectRepository, REST API, and the full web UI (projects list, intake, stage workspace with review/nudge loop, export view). 17 unit tests green; typecheck clean; full flow verified through the live API with a row persisted in Postgres (`ad_storyboard_dev`).
- 2026-06-05: REAL provider wired & verified. OpenAI `gpt-4.1` (text/JSON) + Gemini `gemini-2.5-flash-image` ("Nano Banana") for images, behind `AiProvider`. Generated images saved to `public/generated/` (gitignored), served by Next. Hardened `generateObject` to inject the zod-derived JSON Schema into the prompt + error-aware retry (real models don't match a schema from prose alone — this was a real bug the FakeProvider hid). Verified a full real run: 3 concepts, 6 beats, 3 character sheets, 6 on-brand + character-consistent storyboard panels.
- 2026-06-05: M2 DONE. Postgres-backed job queue (`jobs` table) + in-process worker; stage endpoint now ENQUEUES (returns `{jobId}`, 202) and the Workspace polls `/api/jobs/[id]` for live progress instead of blocking. Added draft→hi-fi tiers (hi-fi switches to `gemini-3.1-flash-image`; probed OK — note it returns JPEG, adapter now honors mime/extension) and per-panel regenerate/edit-in-place/lock-hi-fi. 24 unit tests green; typecheck clean; async verified over HTTP (fake) and worker-runs-real verified live. **AI_PROVIDER currently = real.**

## How to run
- `npm run dev` → http://localhost:3000  (AI_PROVIDER=fake by default — no API calls)
- `npm run test:run` → unit tests · `npm run typecheck` → types · `npm run db:push` → sync schema to Postgres

## Recent (2026-06-05, post-feedback)
- **UI revamp.** Root cause of "looks bad": the scaffold's `prefers-color-scheme: dark` stylesheet fought light-styled components → unreadable. Switched to a controlled light theme + on-brand **Meesho purple** (`--color-brand-*` tokens), added a `TopBar` (brand + breadcrumb), a connected stepper, polished cards, a real progress bar, and inline error banners (no more `alert()`). `npm run build` passes.
- **Coherence fix (the big one).** Problem: a user-provided concrete idea (e.g. "Husband Guessing Game") was THROWN AWAY by the Concept stage, which invented unrelated angles → frames depicted the wrong story. Fix: (1) a `throughline` on the Brief, faithful to the user's input, carried verbatim into concept/script/reference/storyboard prompts AND into each panel's image prompt; (2) Concept #1 is now a FAITHFUL execution of the user's idea (auto-selected), #2/#3 are variations. Verified by regenerating the Husband Guessing Game: concept #1 = "The Husband Guessing Game", script = wife-shows→husband-guesses→reveal, frames depict it with consistent husband+wife. (project `b891e8b7-...`)
- **Resilience + clearer errors.** A single flaky image was aborting the whole storyboard. `geminiGenerateImage` now retries 3× and reports `finishReason`/`blockReason`; storyboard/reference tolerate partial image failure (keep panels, only error if ALL fail). Script beat cap tightened to 4–8.
- **Dev note:** the in-process job worker is a singleton started at boot; after editing pipeline/worker code, **restart `npm run dev`** (hot reload won't restart the running loop).

## Recent (2026-06-05, M3)
- Product/SKU ads: upload photos at intake (multipart), stored in `public/uploads` (gitignored), surfaced in the Reference view, and fed into Gemini as references on every panel. `Project.products` + `referenceSet.products` carry them.
- Static-ad mode: `adType=static` (forced via selector or inferred at intake) → script = 1-3 composition variations (`STATIC_SCRIPT_SYSTEM`), no characters, panels rendered at **hi-fi**. Produces real-looking single-frame ads (hero product + headline + offer + CTA).
- Title fix: `deriveTitle` uses the first line of input.

## Recent (design system — implemented end to end)
A proper design system (authored externally, files in `files/design-system.html` + `files/globals.css`) was implemented across the whole app.
- **Tokens** (`src/app/globals.css`, Tailwind v4 `@theme`): warm faint-violet **neutrals** (`app`/`surface`/`inset`/`subtle`/`muted`, `line`/`line-strong`, `ink`/`ink-soft`/`ink-mute`/`ink-faint`), a disciplined **violet accent** (`accent-50..900`, `accent-600` = `#6d49d8` PRIMARY) used ONLY for AI/primary-action/selected/live, semantic colors, ink-tinted shadows, a type scale (`text-overline..display`), `ring-selected` + `ring-focus` composites. `brand-*` kept as aliases of `accent-*` so legacy classes still resolve.
- **Chat (matches the design intent):** the **user** gets the accent bubble (height-capped so a long paste can't dominate); the **assistant** speaks in prose with a violet shield **avatar + "Copilot" label** (no bubble); a single **working pill** replaces the spinner.
- **Migrated:** TopBar, ViewToggle, home, `/chat` entry, the **ChatWorkspace** (chat + canvas node cards: mono shot badges, `ring-selected`, ghost/primary buttons, empty/working states), export page. Classic `/projects/new` + the stepper render consistently via the `brand→accent` alias + `zinc` (near-identical neutrals).
- **GOTCHA:** editing `globals.css` requires a clean `.next` rebuild (`rm -rf .next` + restart) for the new theme tokens to fully apply — stale CSS makes `accent-*` classes render transparent. Verified every screen via headless-Chrome screenshots after a clean restart; all 6 pages 200, 27 tests green, typecheck clean.

## Recent (UI/UX polish + visual redesign)
Reviewed every screen via headless-Chrome screenshots (`/Applications/Google Chrome.app/.../Google Chrome --headless --screenshot`, then crop with sharp).
- **Interaction:** removed ALL native `window.prompt()` — node/panel ↻ regenerate are one-click (directed regen via chat); panel "✎ Edit" prefills + focuses the chat composer (`In frame N, change …`); buttons clearly labeled (↻ Redo / ✎ Edit / 🔒 Lock); trimmed verbose headers; stepper regenerate one-click too.
- **Visual (client-facing):** the brand was a harsh magenta `#8b1fc9` used as a FLOOD (huge solid-purple user bubbles dominated the chat). Reworked: calmer **violet** ramp (`brand-600 = #7c3aed`, added 300/400 mid-tones) used as an ACCENT only. Chat redesigned — user msgs = calm `zinc-100` bubbles (not purple), assistant = gradient **AI-orb avatar** + white bordered bubble, status = subtle italic + pulsing dot. Gradient brand logo/avatar. Result: calm, readable, premium; violet reserved for CTAs/selected/avatars.
- All 6 pages render 200; typecheck + 27 tests green.

## Recent (node-regen-fork epic — in progress)
Spec: `docs/superpowers/specs/2026-06-06-node-regen-fork-design.md`. Three pieces: (1) inspiration-in-chat, (2) per-node regen w/ coherence, (3) fork-from-node (= new seeded project, not a version).
- **Piece 1 — inspiration in chat: DONE.** `POST /api/chat` accepts multipart FormData (`products[]` + `references[]` files → `saveUploadedFile`), the `/chat` entry has product/inspiration attach UI, and the planner acknowledges the asset + asks tailored Qs (hero-vs-story for a product). Validated: product uploaded → saved → on project → planner says "I'll feature your product" → builds. (Mid-conversation composer uploads deferred.)
- **Piece 2 — per-node regen w/ coherence: DONE.** `regenerateConcept` / `regenerateBeat` / `regenerateCharacter` in `stages.ts` re-run ONE node conditioned on its locked neighbors (the others + upstream + "match the rest"). Wired via `/stage` actions (`regenerate-concept|beat|character`) + job handler + chat intents (`regenerate_concept|beat|character`, with beats/cast added to the intent state) + canvas ↻ buttons on concepts/beats/cast. Validated: all 3 replace in place with counts unchanged (no odd-one-out); real NL "redo beat 2 dramatic" rewrote only beat 2, coherent with neighbors.
- **Piece 3 — fork-from-node: DONE.** `forkProject(source, atStage)` in `engine.ts` creates a NEW project (`parentId` link) with artifacts ≤ atStage copied, later stages cleared, `currentStage = atStage`, a seed assistant message. `POST /api/projects/[id]/fork {atStage}` + canvas **⑂ Fork from here** on each node (Brief→intake, Concepts→concept, Script→script, Cast→reference). Validated: fork at reference copies brief/concepts/script/cast, clears storyboard, original untouched. **Epic complete** — the canonical flow works: like through the cast → ⑂ fork → ↻ recast one character (coherent) → draw a fresh storyboard, original intact.

## Recent (conversational chat workspace)
- **ChatGPT-style creation** built as a NEW front-end over the SAME engine (spec: `docs/superpowers/specs/2026-06-06-conversational-storyboard-design.md`). Chat panel (left) drives; canvas (right) shows brief/concepts/script/cast/frames with per-panel controls. Now the default project workspace (`/projects/[id]` → `ChatWorkspace`).
- **Conversation engine** (`src/lib/chat/`): planner (intake → 0–2 questions, biased HARD toward "just build" — tuned after it over-asked) + intent classifier (free text → engine action) + orchestrator (runs cheap text stages INLINE, enqueues image stages as jobs incl. new `draw-storyboard` handler action). Flow: reflect → build text → one "draw the storyboard?" checkpoint → react-and-refine.
- **API:** `POST /api/chat` (new chat) + `POST /api/projects/[id]/chat` (continue). Entry at `/chat`; home CTAs point there. Classic upload form still at `/projects/new`.
- Verified end-to-end on fake AND real (a rich input builds without interrogation). 27 unit tests green; build clean.
- **Both UIs kept** — chat (default) AND the original stepper, switchable per project via a **Chat ⇄ Stepper toggle** in the top bar (`/projects/[id]?view=stepper`; `ViewToggle` component). Both read the same project from the DB, so you can switch mid-build. DEBT: canvas duplicates some view markup; no token streaming (replies post when ready, ~15s with a spinner); product/reference uploads only via the classic form for now.
- **End-to-end audit (fake + real):** all 6 pages 200; chat → draw → refine → export all green; real NL routing confirmed ("make panel 1 darker" → regen job). Fixed in audit: (1) grid export choked on `;utf8` data-URL frames — `resolveImageBytes` now parses any data-URL and `buildGrid` tolerates a failed frame; (2) classic-form projects now show a "Build the storyboard →" button in the chat canvas.

## Recent (consistency + brand + evals + M5 export)
- **Consistency overhaul:** per-panel character scoping (≤3 featured/frame — Gemini's ~4-char ceiling), exact-wardrobe identity injection, frame **chaining** (prev frame as a ref), no-montage rule. Eval finding: character consistency is **cast-dependent** — 1 hero ≈ 5/5, 2 distinct ≈ 4/5, similar pairs / crowds ≈ 2–3/5 (model ceiling, not a tool bug; LoRA is the only thing that beats it, too heavy for on-the-fly).
- **Reliability:** 90s request timeouts on OpenAI + Gemini fetches (a hung request was freezing whole runs — now aborts + retries); `generateObject` retries on text errors too.
- **Multi-brand:** brand context is per-project now (`Project.brand`, prepended to every prompt via `sys()` in stages; defaults to Meesho `DEFAULT_BRAND_CONTEXT`). Verified end-to-end with **Tanishq** — on-brand premium output.
- **Eval harness** (`scripts/eval.ts` → `npx tsx scripts/eval.ts`): batch briefs → vision-judge character/style/coherence 1–5 + cost (~$0.50/ad). Reports in `docs/eval/`. Needs `tsx` (installed).
- **M5 export:** downloadable **PDF deck** (`/api/projects/[id]/export/pdf`, pdfkit + Noto Devanagari in `assets/fonts/`) + **contact-sheet grid PNG** (`/api/projects/[id]/export/grid`, sharp; cells sized to the frames' aspect, no crop). Buttons on the Export page. NOTE: `serverExternalPackages: ["pdfkit","sharp"]` in `next.config.ts` is required (pdfkit/sharp must load from node_modules).

## KNOWN ISSUES (next)
- *(FIXED)* **Panels failing to generate** (up to ~half a board) + slow. Root cause: `gemini-2.5-flash-image` intermittently returns TEXT instead of an image when reference images are attached (`finishReason=IMAGE_OTHER`/`STOP`); the old retry resent the *identical* request 4× (useless), the partial-success path silently dropped frames, and chaining forced slow sequential gen. Fix — `gemini.ts`: backoff + an explicit "output an image" directive + **drop references on the final attempt** (a plain generation reliably returns an image) + `console.warn` logging. `stages.ts`: frames now render in **parallel** (dropped frame-to-frame chaining — it forced sequential gen and added an extra ref that worsened IMAGE_OTHER). Validated: repaired two 3/6 boards to **6/6**, rescued frames still consistent (text identity-description carries it).
- *(FIXED)* 9:16 aspect: now enforced via `generationConfig.imageConfig.aspectRatio` in `gemini.ts` (Gemini ignored it in the text prompt). Was square 1024×1024 → now true 768×1344 for 9:16, verified by regen. Existing projects keep old square frames; new generations are correct.

## Recent (photoreal)
- Feedback: outputs looked cartoon/illustrated vs a competitor tool's photorealistic frames. Root cause: style prompts steered to "comic/illustration." Fix: `Project.renderStyle` (default **photoreal**) + a Photoreal/Illustrated toggle on the New page. `styleDirective()` is appended to EVERY image prompt (style board, character sheets, panels) forcing real human actors / cinematic photography / no cartoon. Verified: a fridge-organizer ad now renders photorealistic, character-consistent frames matching the competitor's quality.

## Recent (M4)
- Vision: `src/lib/ai/images.ts` (resolveImageBytes/resolveToDataUrl) shared by Gemini (image refs) and OpenAI (vision). `GenerateTextInput.images` → OpenAI `image_url` content parts (local paths → data URLs).
- Reference-ad entry point: `Project.referenceImages`, uploaded via the New page ("Reference ad to riff on"), dissected at intake (vision) and used to seed the style stage.
- Language: New-page selector → `language` form field → forces `brief.languages`; `languageInstruction(brief)` in script/storyboard prompts emits Hinglish / Hindi (Devanagari) / English.
- Clickable images: `src/components/ZoomableImage.tsx` lightbox on every generated image (workspace + export).

## Cost / toggle
`AI_PROVIDER=real` spends ~$0.30–0.50 per full storyboard (≈6–10 Gemini images). Set `AI_PROVIDER=fake` in `.env` for free, instant dev (gray placeholder frames). Restart `npm run dev` after changing it.

## Next action (M3)
- **Product ads** — upload real SKU photos at intake; store as `ProductRef`s in the Reference Set; inject them into panel generation so the actual product renders faithfully.
- **Static-ad mode** — when `adType=static`, collapse the pipeline to a single composition (1–few layout variations) at hi-fi; script becomes copy set (headline/offer/CTA).
- Nice-to-haves: per-panel "lock all & render hi-fi" bulk action; show job errors inline instead of `alert()`.
