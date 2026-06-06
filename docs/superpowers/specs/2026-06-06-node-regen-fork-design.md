# Node Regen + Fork + Inspiration-in-Chat — Design Spec

**Date:** 2026-06-06
**Status:** Approved design (pre-implementation)
**Context:** Treat each pipeline artifact as a regenerable node, let users fork a new story from any node, and bring product/inspiration uploads into the chat. Builds on the existing pipeline (brief → concepts → script/beats → reference set/characters → storyboard/frames) — no re-architecture.

## Principle
Our pipeline is already a node chain. We add two capabilities — **regenerate any single node coherently** and **fork a new story from a node** — plus **uploads in the chat**. Everything reuses existing stage runners and the chat+canvas UI (no node-graph canvas in scope).

## Piece 1 — Inspiration in the chat (build first)
- Attach-image affordance on the chat entry (`/chat`) and composer. Attached images default to **product to feature**; a per-image tag flips one to **inspiration ad**.
- `POST /api/chat` accepts multipart FormData (`text`, `products[]`, `references[]`), saving files via the existing `saveUploadedFile`, setting `Project.products` / `Project.referenceImages` (same shapes the classic form + pipeline already use).
- The **planner** acknowledges the asset in its reflection and asks a tailored question only when genuinely useful (product → "hero shot or woven into a story?"; reference → proceeds, matching its energy). It already receives `hasProduct` / `hasReference`.
- Output already works: intake/reference/storyboard stages consume products + reference images.

## Piece 2 — Per-node regenerate, coherent with neighbors
New engine functions, each re-running ONLY that node conditioned on its **locked neighbors** (kills the "odd-man-out" problem):
- `regenerateBeat(project, index, instruction)` — brief + throughline + concept + the beats before/after → "rewrite only this beat to bridge them, same story/tone/cast."
- `regenerateCharacter(project, id, instruction)` — the other characters' identity descriptions + style → "same world, era, ethnicity, lighting."
- `regenerateConcept(project, id, instruction)` — brief + the other variations → "a different angle on the same brief."
- *(frame regen already exists: `regeneratePanel`.)*

Exposed via the `/stage` endpoint (new actions) + chat intent (`regenerate_beat`, `regenerate_character`, `regenerate_concept`) + canvas **↻ buttons** on each node.

## Piece 3 — Fork from a node (= a new seeded story, NOT a version)
- `POST /api/projects/[id]/fork { atStage }` → `forkProject(source, atStage)`: a **new Project row** with artifacts for stages ≤ atStage copied, later stages cleared, `currentStage = atStage`, `parentId = source.id`, title `"<source> (fork from <stage>)"`, a seed assistant message. It is an independent project (appears in the list / has its own chat).
- Canvas **⑂ "Fork from here"** on each node. Opens the new project; user continues (regen a node → draw the storyboard). Original untouched.
- Composition (the canonical flow): like everything through the cast → ⑂ fork at the reference/characters node → ↻ regenerate the one character → draw the new storyboard.

## Data model touches
- Piece 1: none new (reuse `products` / `referenceImages`).
- Piece 3: `Project.parentId?: string` (provenance link).

## Build order
1 → 2 → 3, each its own build with a test, PROGRESS kept current.

## Out of scope
- Visual node-graph canvas (possible later piece 4).
- In-project version trees (forks are independent projects).
- Mid-conversation re-running when a product is added late (entry-time uploads first).
