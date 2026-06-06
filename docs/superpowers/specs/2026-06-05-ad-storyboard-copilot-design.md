# Ad Storyboard Copilot — Design Spec

**Date:** 2026-06-05
**Status:** Approved design (pre-implementation)
**Context:** Built for a contact on Meesho's marketing/creative team. In-house tool. Builder is a backend engineer; chose full-stack TypeScript (Next.js).

---

## 1. Problem & Goal

Meesho's creative team turns high-level ad ideas into video (and static) ads. Today the manual path is:

> idea → manually generate scene-level reference images in ChatGPT/Gemini → hand images to video editors → editors build the video.

This is slow and doesn't scale. Meesho operates at huge volume (largest Indian e-commerce by order count, 120M+ listings, 8+ languages, festival-sale tentpoles with celebrity × language × category matrices).

**Goal of v1:** automate the leg *before the video editor* — turn a high-level idea/concept into a **briefable, annotated storyboard** (or a static-ad composition) that an editor can build from with ~90% of the intent already captured.

**Explicitly NOT in scope:** automating the video editor's job (final ad assembly, pixel-perfect brand finishing, audio production). That stays with the human team.

---

## 2. Users & Operating Context

- **Primary users:** creative strategists (idea people) and, downstream, video editors who consume the output.
- **Core user trait: they are time-poor and "as lazy as possible."** The product must work with *minimal* input. This is a hard constraint (see §4).
- **Brand context:** Meesho = value/discount, humor, "Bharat" (Tier-2/3) relatability, vernacular (Hindi + 7 regional languages), festival/sale campaigns. Example concept given: *"funny sale announcement — village head with a mic in a caravan shouting across the village."*

---

## 3. Locked Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Product shape | **Creative copilot** (human-in-the-loop), not an autonomous factory | Keeps human taste where AI is weak; fastest to something real; engine still built batch-ready |
| Ad types | **Both** story/concept ads AND product/SKU ads | Their real workload spans both |
| Output modes | **Video storyboard** (multi-panel) AND **static ad** (1–few comps) | Some ads are static images; same engine, 1-panel case |
| Entry points | **All 4**: one-line idea, reference-ad to riff on, product/set, structured brief | Inputs are fluid; idea + reference-drop are the laziest defaults |
| Deliverable | **Annotated storyboard** (frames + per-panel notes) with a **frames-only export** option | Annotations are where the real time-savings vs. today's images-only handoff live |
| Frame fidelity | **Draft → clean → optional hi-fi**; hi-fi default for static ads | Cheap iteration, quality only where it counts; hi-fi frames double as video keyframes later |
| Brand handling | **Layout-aware annotations, NOT pixel-perfect execution** | AI can't reliably place logos / render legal text; that's the editor's job |
| Form factor | **Lightweight web app**, single/few users, no heavy auth | Non-technical users need a real UI; full SaaS is premature |
| Languages (v1) | **Hindi + English** only | Localization is a multiplier bolted on later |
| Stack | **Full-stack TypeScript (Next.js)** | Builder's choice; one codebase, best AI-orchestration ecosystem, clean deploy |

---

## 4. Core Principles (hard constraints)

1. **Lazy-by-default — AI proposes, human reacts.** At every stage the tool generates a *complete draft on its own*. The user's only required action at a gate is "Looks good → Continue." The detailed artifact fields are AI-populated, never a form the user must fill. A lazy strategist goes idea → storyboard mostly by clicking Continue.
   - Path 1 (one line): user types an idea; AI infers everything else.
   - Path 2 (reference drop): user uploads a competitor ad; AI *dissects it automatically* (keyframes + VO/on-screen text → structure, pacing, shots, style) and writes the brief for them.
   - "Structured brief" entry is an *escape hatch* for the rare power user, never required.
2. **Consistency is a property of the pipeline, not luck.** A per-project Reference Set is built once and injected into every frame.
3. **Brand-aware, not brand-compliant.** Capture *structural* brand rules (logo/CTA zones, safe margins, aspect ratio, palette) as annotations + rough placeholders. Defer *finishing* rules (exact assets, fonts, legal copy, color precision) to editors via a checklist.
4. **Model-swappable.** AI models in this space launch/die monthly. Every model sits behind a thin internal interface and is swappable without touching pipeline logic.
5. **Batch-ready architecture.** v1 is single-flow, but the structured artifacts + async job queue mean batch/factory mode later is "remove the human gates," not a rewrite.

---

## 5. Domain Model

A **Project** = one ad effort. It accumulates editable, **versioned, branchable** artifacts:

| Artifact | Holds | Produced by |
|---|---|---|
| **Brief** | objective; `ad_type` (`video`\|`static`); product refs; audience/persona; key message/offer; tone; format (aspect ratio + duration); language(s); **brand mandates** split into *structural* (logo/CTA zones, safe margins, palette) and *finishing checklist* (exact assets, fonts, legal); raw entry-point input | Intake |
| **Concept(s)** | distinct creative *angles* — hook, premise, emotional payoff, why-it-works, rough visual direction | Concept stage |
| **Script / Storyline** | *video:* beat sheet (hook→body→CTA) split into scenes, each with action, dialogue/VO, on-screen text, duration. *static:* copy set (headline/offer/CTA) + layout intent | Script stage |
| **Reference Set** | the consistency backbone — character sheets, product photos, style anchor, brand layout spec | Reference setup |
| **Storyboard → Panels** | ordered panels; each = frame image (draft/clean/hi-fi) + shot metadata (shot type, camera, action, VO, on-screen text, duration, transition, SFX cue) + references used + layout-zone annotations + status | Storyboard stage |
| **Export** | annotated storyboard (web + PDF), frames-only, or static comp + **finishing checklist** | Export |

---

## 6. The Pipeline (6 stages, each a review/nudge gate)

```
ENTRY POINTS                      STAGES — review / edit / regenerate / branch at each
────────────                      ─────────────────────────────────────────────────
one-line idea  ┐
reference ad   ├─→ [1 INTAKE] ──────────→ Brief
product set    │        ▲                   │
structured brief        │                   ▼
("start from a format" ─┘            [2 CONCEPT] ──→ Angles  (pick / branch one)
 pre-fills intake)                          │
                                            ▼
                                     [3 SCRIPT] ───→ Beat sheet / copy
                                            │
                                            ▼
                              [4 REFERENCE SETUP] → Cast & assets  ◄── consistency LOCK
                                            │
                                            ▼
                                  [5 STORYBOARD] ─→ Panels (draft → locked → clean/hi-fi)
                                            │
                                            ▼
                                     [6 EXPORT] ──→ deliverables + finishing checklist
```

1. **Intake** — normalize any entry point into a Brief. Reference ads dissected via vision. Optional "start from a format" pre-fill.
2. **Concept** — Brief → N distinct angles; user picks/branches.
3. **Script/Storyline** — chosen angle → beat sheet (video) or copy set (static).
4. **Reference Setup** — establish & lock the cast/assets/style *before* any panel is drawn. New characters generated as approved sheets first.
5. **Storyboard** — per beat, generate panel frames using the Reference Set + shot prompt; per-panel review/edit/regenerate/reorder; then lock → render clean/hi-fi.
6. **Export** — assemble deliverables + the finishing checklist.

Conversational editing (the "nudge" box) is available at every gate — this is where the deferred "Approach B / talk-to-it" capability lives and will deepen over time.

---

## 7. Reference / Consistency System

Across 8–15 panels, three things must not drift: **characters** (face/age/wardrobe), **products** (exact SKU), **style** (palette/lighting/look).

**Reference Set components:**
- **Character sheets** — canonical images (multiple angles/expressions) + locked identity description; approved before any panel.
- **Product references** — real SKU photos, used as-is.
- **Style anchor** — style reference + prompt fragment, seeded from brand guidelines, a chosen look, or extracted from a pasted reference ad.
- **Brand layout spec** — aspect ratio, logo zone, CTA/offer zone, safe margins.

**Per-panel generation:**
```
[character ref(s)] + [product ref(s)] + [style anchor] + [panel shot prompt]
        └────────────────► multi-reference image model ──► draft frame
                                                              └─► annotate layout zones + attach shot metadata
```
- **New characters** → generated & approved as a sheet first, then locked.
- **Drift fix** → reference-guided edit/inpaint on the single bad panel, not a full redraw.

---

## 8. AI Model Stack (behind a swappable abstraction)

Internal interface: `generateText`, `analyzeMedia`, `generateImage(prompt, refs[])`, `editImage(img, prompt, refs[])`. Pipeline logic never names a vendor.

| Job | Recommended (as of mid-2026; swappable) | Why |
|---|---|---|
| Ideation, brief, scripts, shot prompts, reference-ad analysis | LLM via OpenAI / Gemini (vision for reference-ad dissection) | Already owned; strong structured text + vision |
| Draft frames (cheap/fast) | Low-cost tier (Seedream-class) | Cheap sequence iteration |
| Clean / hi-fi frames + character sheets | Gemini image ("Nano Banana"-class) | Owned; strong multi-subject consistency |
| Edit / inpaint (drift fixes) | Reference-edit model (FLUX Kontext-class) | Fix one panel in place |
| Video (phase 4, NOT v1) | Seedance/Veo/Kling, fed locked hi-fi frames as keyframes | Abstraction anticipates it |

**Access:** images/video routed through an **aggregator** (fal.ai or Replicate) — one billing surface, easy swaps, fallbacks. LLM uses direct OpenAI/Gemini keys. All behind the abstraction.

**Cost control:** cheap draft tier during iteration; expensive tier only on *locked* panels and static comps. Reference images generated once and cached per project.

---

## 9. UX

**Screens:**
1. **Projects** — list + "New project."
2. **Intake** — one big box ("Describe your idea, or drop a reference ad") + optional product-photo drop zone, language toggle, video/static (auto-detected). Minimal surface.
3. **Stage workspace** — the core screen (below).
4. **Export** — assembled storyboard + downloads (PDF/deck, frames zip, static comp) + finishing checklist.

**Core screen — review/nudge loop:**
```
┌──────────────┬─────────────────────────────────────────────┐
│ STAGES       │  CONCEPT  ·  draft (AI-generated)            │
│ ✓ Intake     │  ┌─ Angle 1 ─┐ ┌─ Angle 2 ─┐ ┌─ Angle 3 ─┐  │
│ ● Concept    │  │ Caravan   │ │ Town crier│ │ WhatsApp  │  │
│   Script     │  └───────────┘ └───────────┘ └───────────┘  │
│   Reference  │  💬 "make them funnier" ___________  [↵]      │
│   Storyboard │        [ ✓ Looks good → Continue ]           │
│   Export     │                                             │
└──────────────┴─────────────────────────────────────────────┘
```
- **Primary action is always "Continue."** Editing (nudge box + direct field edits) is the exception.
- Stage-specific renders: angle cards (Concept), editable beat sheet (Script), character/product/style cards to approve (Reference), panel filmstrip with per-panel controls (Storyboard).

---

## 10. Async Generation

Image generation is slow, so it never blocks the UI:
```
stage action ─► enqueue job(s) ─► worker calls model (via abstraction) ─► store result ─► push progress to UI
```
- Queue + workers; UI shows live progress (polling or websockets).
- This is the *same* mechanism the future batch/factory mode reuses (auto-approve gates) — batch-readiness for free.

---

## 11. Tech Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js** (React UI + API routes), full-stack TypeScript |
| Data | **Postgres** (projects + versioned artifacts) + **object storage** (S3/Blob) for images |
| Jobs | Queue + workers (e.g. BullMQ/Redis, or a managed durable-workflow); on Vercel, account for function timeouts → use a queue/durable workflow, not plain request handlers |
| AI access | Provider abstraction → aggregator (fal.ai/Replicate) for images, direct OpenAI/Gemini for LLM |
| Frontend | React (the review/nudge loop) |

---

## 12. Testing Strategy

Outputs are non-deterministic, so split it:
- **Deterministic core** (brief schema, stage transitions, prompt + reference assembly, export rendering) → unit tests with the model layer **mocked**. TDD applies here; most real bugs live here.
- **Provider abstraction** → contract tests against fakes.
- **AI quality** → small **eval harness**: sample briefs through real models + consistency checks (e.g. face-similarity across panels) + spot human review. Run when swapping a model, to catch regressions like "new model breaks character consistency."

---

## 13. v1 Scope

**In:** copilot web app (Next.js); both ad types + both output modes; all 4 entry points (lazy-by-default); reference-ad dissection; 6-stage pipeline w/ review-nudge gates + conversational editing; reference/consistency system; fidelity tiers; deliverables (annotated storyboard web+PDF, frames-only, static comp, finishing checklist); Hindi+English; provider abstraction + aggregator; async job queue.

**Out (deferred, but architected for):** batch/factory mode; video generation; localization beyond Hindi/English; multi-user SaaS; performance feedback loop; deep catalog integration (v1 = upload photos / simple feed); generated audio (storyboard carries audio *cues* only).

---

## 14. Build Order (walking skeleton → widen)

1. **Skeleton:** one-line idea → video storyboard, *story ad*, English, draft frames, end-to-end through all 6 stages (proves pipeline + gates).
2. Add **reference/consistency system** + clean/hi-fi tiers.
3. Add **product ads** (product-reference path) + **static-ad mode**.
4. Add **reference-ad dissection** + remaining entry points + Hindi.
5. Polish exports + finishing checklist.

---

## 15. Roadmap Beyond v1

- **Phase 2:** batch/matrix generation (N concepts × languages × formats) + deeper catalog integration
- **Phase 3:** full vernacular localization (8+ languages) + multi-user
- **Phase 4:** storyboard → video (Seedance/Veo/Kling) + animatics
- **Phase 5:** performance feedback loop (ad results → concept selection)

---

## 16. Open Questions / Risks

- **Character consistency quality** is the biggest technical risk; the reference system + edit/inpaint fallback is the mitigation, but real-model evals are needed early.
- **Exact stack details** (queue choice, hosting, DB host) to be finalized in the implementation plan.
- **Product-photo source** for v1: assume manual upload / simple feed until catalog integration exists.
- **Reference-ad dissection of video** needs keyframe extraction + (optional) audio transcription — confirm feasibility/cost during build.
