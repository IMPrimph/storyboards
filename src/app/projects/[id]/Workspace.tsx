"use client";

import { useState } from "react";
import Link from "next/link";
import { type Project, STAGE_ORDER, nextStage } from "@/lib/domain/types";
import type { ProgressEvent } from "@/lib/pipeline/progress";
import { STAGE_LABELS } from "@/lib/ui/labels";
import { TopBar } from "@/components/TopBar";
import { ViewToggle } from "@/components/ViewToggle";
import { ZoomableImage } from "@/components/ZoomableImage";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const STAGE_HINTS: Record<string, string> = {
  intake: "The brief we inferred from your idea. Tweak anything, or continue.",
  concept: "Pick the angle to run with — the first is the faithful take on your idea.",
  script: "The shot-by-shot beat sheet. Continue to lock the cast & style.",
  reference: "The consistent cast & visual style every frame will use.",
  storyboard: "Your storyboard. Regenerate, edit, or lock individual frames.",
  export: "Done — hand this to your editors.",
};

export default function Workspace({ initial }: { initial: Project }) {
  const [project, setProject] = useState<Project>(initial);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [nudge, setNudge] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function pollJob(jobId: string) {
    for (;;) {
      await delay(1200);
      let job: { status?: string; progress?: ProgressEvent; error?: string };
      try {
        job = await (await fetch(`/api/jobs/${jobId}`)).json();
      } catch {
        continue;
      }
      if (job.progress) setProgress(job.progress);
      if (job.status === "done") {
        const p = await (await fetch(`/api/projects/${project.id}`)).json();
        setProject(p);
        break;
      }
      if (job.status === "error") {
        setError(job.error ?? "Generation failed");
        break;
      }
    }
    setProgress(null);
    setBusy(false);
    setNudge("");
  }

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError(null);
    setProgress({ current: 0, total: 1, message: "Queued…" });
    try {
      const res = await fetch(`/api/projects/${project.id}/stage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (data.project) {
        setProject(data.project);
        setProgress(null);
        setBusy(false);
        return;
      }
      if (data.jobId) {
        await pollJob(data.jobId);
        return;
      }
      setError(data.error ?? "Something went wrong");
      setProgress(null);
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setProgress(null);
      setBusy(false);
    }
  }

  const stage = project.currentStage;
  const next = nextStage(stage);
  const stageIndex = STAGE_ORDER.indexOf(stage);

  return (
    <div className="flex h-screen flex-col">
      <TopBar
        title={project.title}
        right={
          <div className="flex items-center gap-2">
            <ViewToggle projectId={project.id} current="stepper" />
            {project.storyboard?.panels.length ? (
              <Link
                href={`/projects/${project.id}/export`}
                className="rounded-full border border-zinc-200 bg-white px-4 py-1.5 text-sm font-medium text-zinc-700 transition hover:border-brand-200 hover:text-brand-700"
              >
                Export ↗
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Stepper rail */}
        <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-zinc-200 bg-white p-4 md:block">
          <ol className="space-y-0.5">
            {STAGE_ORDER.map((s, i) => {
              const done = i < stageIndex;
              const active = i === stageIndex;
              return (
                <li
                  key={s}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${active ? "bg-brand-50" : ""}`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      done
                        ? "bg-brand-600 text-white"
                        : active
                          ? "bg-white text-brand-700 ring-2 ring-brand-600"
                          : "bg-zinc-100 text-zinc-400"
                    }`}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  <span
                    className={`text-sm ${
                      active
                        ? "font-semibold text-brand-700"
                        : done
                          ? "text-zinc-700"
                          : "text-zinc-400"
                    }`}
                  >
                    {STAGE_LABELS[s]}
                  </span>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Content */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-5xl px-8 py-8">
              <div className="mb-6">
                <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
                  {STAGE_LABELS[stage]}
                </h1>
                <p className="mt-1 text-sm text-zinc-500">{STAGE_HINTS[stage]}</p>
              </div>

              {error && (
                <div className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <span>{error}</span>
                  <button
                    onClick={() => setError(null)}
                    className="shrink-0 text-red-400 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
              )}

              <StageContent project={project} onAct={act} busy={busy} />
            </div>
          </div>

          {/* Review / nudge bar */}
          {stage !== "export" && (
            <div className="shrink-0 border-t border-zinc-200 bg-white px-8 py-4">
              <div className="mx-auto max-w-5xl">
                {busy ? (
                  <ProgressBar progress={progress} />
                ) : (
                  <div className="flex items-center gap-3">
                    <input
                      value={nudge}
                      onChange={(e) => setNudge(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && nudge.trim())
                          act("regenerate", { instruction: nudge });
                      }}
                      placeholder="💬 Nudge this draft (optional) — e.g. make it funnier, set it at night"
                      className="flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-brand-400"
                    />
                    <button
                      onClick={() => act("regenerate", { instruction: nudge })}
                      disabled={!nudge.trim()}
                      className="rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40"
                    >
                      Apply
                    </button>
                    <button
                      onClick={() => act("continue")}
                      className="rounded-full bg-brand-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700"
                    >
                      Looks good → {next ? STAGE_LABELS[next] : "Done"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function ProgressBar({ progress }: { progress: ProgressEvent | null }) {
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm text-zinc-600">
        <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        {progress?.message ?? "Working…"}
        {progress && progress.total > 1 && (
          <span className="text-zinc-400">
            ({progress.current}/{progress.total})
          </span>
        )}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className="h-full rounded-full bg-brand-500 transition-all duration-500"
          style={{ width: `${Math.max(pct, 8)}%` }}
        />
      </div>
    </div>
  );
}

function StageContent({
  project,
  onAct,
  busy,
}: {
  project: Project;
  onAct: (action: string, extra?: Record<string, unknown>) => void;
  busy: boolean;
}) {
  switch (project.currentStage) {
    case "intake":
      return <BriefView project={project} />;
    case "concept":
      return <ConceptView project={project} onAct={onAct} busy={busy} />;
    case "script":
      return <ScriptView project={project} />;
    case "reference":
      return <ReferenceView project={project} />;
    case "storyboard":
      return <StoryboardView project={project} onAct={onAct} busy={busy} />;
    case "export":
      return <ExportSummary project={project} />;
    default:
      return null;
  }
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      {children}
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-400">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-zinc-800">{value}</dd>
    </div>
  );
}

function BriefView({ project }: { project: Project }) {
  const b = project.brief;
  if (!b) return <Empty />;
  return (
    <Card>
      <dl className="grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-2">
        <Field label="Objective" value={b.objective} />
        <Field label="Ad type" value={b.adType} />
        <Field label="Audience" value={b.audience} />
        <Field label="Key message" value={b.keyMessage} />
        <Field label="Offer" value={b.offer} />
        <Field label="Tone" value={b.tone} />
        <Field
          label="Format"
          value={`${b.aspectRatio}${b.durationSeconds ? ` · ${b.durationSeconds}s` : ""}`}
        />
        <Field label="Languages" value={b.languages.join(", ")} />
      </dl>
      {b.finishingChecklist.length > 0 && (
        <div className="mt-6 border-t border-zinc-100 pt-5">
          <dt className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Finishing checklist (for editors)
          </dt>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-600">
            {b.finishingChecklist.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function ConceptView({
  project,
  onAct,
  busy,
}: {
  project: Project;
  onAct: (a: string, e?: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const concepts = project.concepts ?? [];
  if (concepts.length === 0) return <Empty />;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {concepts.map((c, i) => {
        const selected = c.id === project.selectedConceptId;
        return (
          <button
            key={c.id}
            onClick={() => onAct("select-concept", { conceptId: c.id })}
            disabled={busy}
            className={`flex flex-col rounded-2xl border bg-white p-5 text-left shadow-sm transition disabled:opacity-60 ${
              selected
                ? "border-brand-500 ring-2 ring-brand-200"
                : "border-zinc-200 hover:border-zinc-300 hover:shadow-md"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                {i === 0 ? "Your idea" : `Variation ${i}`}
              </span>
              {selected && (
                <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-medium text-white">
                  ✓ Selected
                </span>
              )}
            </div>
            <h3 className="mt-2 font-semibold text-zinc-900">{c.title}</h3>
            <p className="mt-2 text-sm text-zinc-600">{c.hook}</p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              {c.whyItWorks}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function ScriptView({ project }: { project: Project }) {
  const s = project.script;
  if (!s) return <Empty />;
  return (
    <div>
      <p className="mb-4 text-sm text-zinc-500">
        {s.beats.length} beats · {s.totalDurationSeconds}s total
      </p>
      <ol className="space-y-3">
        {s.beats.map((beat) => (
          <li
            key={beat.index}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                {beat.index + 1}
              </span>
              <span className="text-xs text-zinc-400">{beat.durationSeconds}s</span>
            </div>
            <p className="mt-2 text-sm text-zinc-800">{beat.action}</p>
            {beat.dialogueOrVO && (
              <p className="mt-1.5 text-sm italic text-zinc-600">
                🎙 {beat.dialogueOrVO}
              </p>
            )}
            {beat.onScreenText && (
              <p className="mt-1.5 text-xs text-zinc-500">
                On-screen: {beat.onScreenText}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ReferenceView({ project }: { project: Project }) {
  const r = project.referenceSet;
  if (!r) return <Empty />;
  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-3 text-sm font-semibold text-zinc-900">Style anchor</h3>
        <Card>
          <div className="flex gap-5">
            {r.style.imageUrl && (
              <ZoomableImage
                src={r.style.imageUrl}
                alt="style"
                className="h-44 w-28 shrink-0 rounded-lg border border-zinc-200 object-cover"
              />
            )}
            <p className="text-sm leading-relaxed text-zinc-600">
              {r.style.description}
            </p>
          </div>
        </Card>
      </section>
      {r.products.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-zinc-900">
            Products ({r.products.length})
          </h3>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {r.products.map((p) => (
              <div
                key={p.id}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
              >
                {p.imageUrls[0] && (
                  <ZoomableImage
                    src={p.imageUrls[0]}
                    alt={p.name}
                    className="aspect-square w-full object-cover"
                  />
                )}
                <div className="p-3 text-sm font-medium text-zinc-900">
                  {p.name}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {r.characters.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-zinc-900">
            Cast ({r.characters.length})
          </h3>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {r.characters.map((c) => (
              <div
                key={c.id}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
              >
                {c.imageUrls[0] && (
                  <ZoomableImage
                    src={c.imageUrls[0]}
                    alt={c.name}
                    className="aspect-square w-full object-cover"
                  />
                )}
                <div className="p-3">
                  <div className="text-sm font-medium text-zinc-900">
                    {c.name}
                  </div>
                  <p className="mt-1 line-clamp-4 text-xs text-zinc-500">
                    {c.identityDescription}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PanelButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-brand-200 hover:text-brand-700 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function StoryboardView({
  project,
  onAct,
  busy,
}: {
  project: Project;
  onAct: (a: string, e?: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const panels = project.storyboard?.panels ?? [];
  if (panels.length === 0) return <Empty />;
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {panels.map((p) => (
        <div
          key={p.id}
          className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
        >
          <div className="relative">
            {p.imageUrl && (
              <ZoomableImage
                src={p.imageUrl}
                alt={`panel ${p.index + 1}`}
                className="aspect-[9/16] w-full bg-zinc-100 object-cover"
              />
            )}
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
              #{p.index + 1} · {p.shotType}
            </span>
            <span
              className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                p.status === "locked"
                  ? "bg-green-600 text-white"
                  : "bg-white/85 text-zinc-600"
              }`}
            >
              {p.status === "locked" ? "🔒 hi-fi" : "draft"}
            </span>
          </div>
          <div className="space-y-1.5 p-3 text-xs">
            <p className="text-zinc-700">{p.action}</p>
            {p.dialogueOrVO && (
              <p className="italic text-zinc-500">🎙 {p.dialogueOrVO}</p>
            )}
            {p.onScreenText && (
              <p className="text-zinc-500">▸ {p.onScreenText}</p>
            )}
            <div className="flex items-center justify-between pt-1 text-zinc-400">
              <span>
                {p.durationSeconds}s · {p.transitionToNext}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <PanelButton
                disabled={busy}
                onClick={() => onAct("regenerate-panel", { panelId: p.id })}
              >
                ↻ Regenerate
              </PanelButton>
              <PanelButton
                disabled={busy}
                onClick={() => {
                  const instruction = window.prompt(
                    "Edit this panel in place — what should change?",
                  );
                  if (instruction)
                    onAct("edit-panel", { panelId: p.id, instruction });
                }}
              >
                ✎ Edit
              </PanelButton>
              <PanelButton
                disabled={busy}
                onClick={() => onAct("lock-panel", { panelId: p.id })}
              >
                🔒 Lock hi-fi
              </PanelButton>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ExportSummary({ project }: { project: Project }) {
  const panels = project.storyboard?.panels ?? [];
  return (
    <Card>
      <p className="text-sm text-zinc-600">
        Storyboard complete — {panels.length} panels. Hand it to your editors as a
        briefable storyboard.
      </p>
      <Link
        href={`/projects/${project.id}/export`}
        className="mt-4 inline-block rounded-full bg-brand-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700"
      >
        Open the briefable storyboard →
      </Link>
    </Card>
  );
}

function Empty() {
  return (
    <p className="text-sm text-zinc-400">
      Nothing here yet — hit “Looks good → …” to generate this stage.
    </p>
  );
}
