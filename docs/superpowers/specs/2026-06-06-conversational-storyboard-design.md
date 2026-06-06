# Conversational Storyboard (Chat + Canvas) — Design Spec

**Date:** 2026-06-06
**Status:** Approved design (pre-implementation)
**Context:** A ChatGPT-style conversational interface for storyboard creation, as the primary workspace — a new *presentation layer* over the existing pipeline, NOT a re-architecture.

---

## 1. Goal

Let a user create a storyboard by *talking* — drop an idea, get (at most) a couple of natural follow-ups, then watch it build, and refine in plain language. The current stepper (click "Continue" per stage) stays available, but the chat becomes the driver.

## 2. Principles (the product is the conversation, not the UI)

- **Infer-first, ask-rarely, always-escapable.** Aggressive inference (lazy-by-default) is kept. Ask only when a decision is *both* unresolved *and* high-impact. Hard cap of 2 questions before the first generation; **zero** after the first storyboard exists.
- **Respect "just build it."** Explicit signals ("go" / "you decide" / "don't ask") and a rich/specific opening → skip straight to generating. A standing "✨ Just build it" affordance is always present.
- **Not a text-only chatbot.** Output is visual (concepts, script, frames) → artifacts render on a persistent **canvas**, not buried in a scrolling thread.
- **Must ask fewer, smarter questions than the stepper** — otherwise it's a regression.
- **Never internal jargon.** Questions are at the user's level (format, feeling, language, product), never "shot types / reference sets".

## 3. Interaction model & architecture (§1)

One workspace = **chat panel (left) + live storyboard canvas (right)**.

```
┌──────────────┬────────────────────────────────┐
│  💬 CHAT      │   LIVE STORYBOARD CANVAS        │
│ (the driver) │   existing artifact components  │
│  you talk →  │   Brief · Concepts · Script ·   │
│  it builds → │   Reference · Frames            │
│              │   + per-panel regen/edit/lock   │
└──────────────┴────────────────────────────────┘
```

- **Canvas** reuses the existing render components (`BriefView`, `ConceptView`, `ScriptView`, `ReferenceView`, `StoryboardView`) + per-panel controls. The stage rail stays as a progress indicator. A "Continue" button stays for click-first users.
- **Chat** is the new driver: user types → orchestrator interprets → calls the **same engine** (`runStage`, `advanceStage`, `regeneratePanel`, `editPanel`, `lockPanel`, select-concept) → canvas updates → assistant replies.
- **Both interaction styles coexist in ONE UI** (no dual maintenance): chat-first users talk; click-first users use canvas controls + Continue.
- **Under the hood:** same Postgres project + async job queue. Add a stored `messages` thread per project.

## 4. Conversation engine (§2)

Three behaviors:

1. **Intake planner** — one structured LLM pass on the opening message. Returns: an inferred partial brief + either *"ready, generate"* or an ordered list of **0–2 follow-ups** from a fixed menu: **{format (video/static), length+language, north-star (feeling/action), product photo, direction (which angle)}**. A question survives only if *unresolved AND high-impact for this input*. Always **reflects understanding first** ("Got it — a Hinglish Diwali cook-off") before asking.
2. **Auto-run with a single cost checkpoint.** Once ready, auto-run the **free text stages** (brief → concepts → script) onto the canvas — no clicking. Then **one** skippable pause before the **paid/slow image stages**: *"Draw the storyboard? (or tweak the script first)."* This is both a money checkpoint (~$0.50 / ~2-min image gen) and a creative one. "Just build it" skips even this.
3. **Always escapable.** Every question carries a "you pick"; explicit go-signals fast-forward; after the first storyboard, **no more questions** — pure react-and-refine.

**Example (rich input → no interrogation):**
> You: *funny Diwali sale ad, saas vs bahu cook-off, Hinglish*
> AI: *Love it — a Hinglish saas-vs-bahu Diwali cook-off. Building the angle + script…* → canvas fills brief/concepts(#1)/script → AI: *Here's the script. Draw the storyboard?* → You: *go* → frames → AI: *Done. Change anything?* → You: *panel 4 funnier* → AI: *✓ redrew panel 4.*

**Example (vague → one optional question):**
> You: *make me a Diwali ad* → AI: *Sure — a big sale, a product, or an emotional family moment? (or "you pick" → I'll run with a sale angle.)* → You: *sale* → AI: *Building…*

## 5. Natural-language routing (§3)

A single **intent-classifier LLM call** takes *(message + current state: stage, concept titles+ids, panel indexes+ids, pending question, last few turns)* → a structured action mapped onto existing engine functions:

| Utterance | Action |
|---|---|
| "use the second / the funnier angle" | `select_concept(id)` |
| "make the script punchier" | `nudge_stage(script, …)` |
| "panel 3 darker", "the reveal frame, more dramatic" | `regenerate_panel(idx→id, …)` |
| "fix her dupatta in frame 4" | `edit_panel(id, …)` |
| "lock panel 5" | `lock_panel(id)` |
| "go / draw it / looks good" | `continue` |
| "make it Hindi / 20s / static" | `change_brief(field) → re-run affected stages` |
| "why this angle?" | `chat` (reply only, no engine call) |

Rules:
1. **Reference resolution** — human references ("the second", "last frame", "the reveal") → concrete ids from the provided state.
2. **Ambiguous → clarify, never guess** — "change it" → reply "which part — script or a frame?" (`chat`, not a wrong action).
3. **General chat works** — it can answer/suggest, not just execute.
4. **Confirm only the expensive stuff** — per-panel edits just happen; "make it static" / "redo the whole thing" (nukes/redraws all frames) gets a one-line confirm. Never a silent expensive surprise.

## 6. Orchestrator loop

```
message →
  pending intake question?  → planner handles the answer (maybe more Qs, or proceed)
  else                      → intent-classifier → dispatch to engine action
  → canvas updates (async via existing job queue, with progress)
  → assistant posts its reply in the thread
```

Thin layer: one planner call + one intent call + a dispatcher onto **existing** engine functions. No engine changes.

## 7. Data model

Add a `messages` thread to the Project:
```
Message = { id, role: "user" | "assistant", text, createdAt, kind?: "text" | "question" | "status", meta?: {...} }
Project.messages: Message[]   // default []
```
- The planner's pending question (if any) is tracked (e.g. `Project.pendingQuestion?`), so a refresh resumes mid-intake.
- Assistant "status" messages narrate generation ("Drawing panel 3/6…") and can update in place from job progress.

## 8. Build order (reuse-heavy)

1. **Data:** `Project.messages` + `pendingQuestion`; persist.
2. **Conversation lib** (`src/lib/chat/`): planner (intake → 0–2 questions / ready) + intent-classifier (message+state → action) — structured LLM calls behind the existing provider.
3. **Orchestrator** (`src/lib/chat/orchestrator.ts`): message → planner/intent → engine dispatch → reply. Reuses `runStage`/`advanceStage`/`regeneratePanel`/etc.
4. **API:** `POST /api/projects/[id]/chat` (send message → returns assistant reply + any enqueued jobId); chat history via the project.
5. **UI:** chat panel + relayout the workspace to chat-left / canvas-right, reusing the artifact components and per-panel controls. New-ad page can open straight into the chat.

## 9. Out of scope (v1 of this feature)

- Multi-action-per-message (one primary action per turn for now).
- Voice input. Streaming token-by-token assistant text (replies post when ready; generation progress already streams via jobs).
- Replacing/removing the stepper internals — the canvas reuses them.

## 10. Open questions / risks

- **Planner quality** is the make-or-break — needs prompt tuning + a couple of real test transcripts to verify it doesn't over-ask.
- **Intent misclassification** on edits — mitigated by clarify-on-ambiguity + confirm-on-expensive.
- Concurrency: a message arriving mid-generation — queue it / disable input while a stage runs (simplest for v1).
