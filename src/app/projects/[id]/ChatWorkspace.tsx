"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type Project } from "@/lib/domain/types";
import type { ProgressEvent } from "@/lib/pipeline/progress";
import { TopBar } from "@/components/TopBar";
import { ViewToggle } from "@/components/ViewToggle";
import { ZoomableImage } from "@/components/ZoomableImage";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newId = () => crypto.randomUUID();

export default function ChatWorkspace({ initial }: { initial: Project }) {
  const [project, setProject] = useState<Project>(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  // Seed the chat composer with a starter and focus it (used by canvas "Edit").
  function prefillChat(text: string) {
    setInput(text);
    const el = composerRef.current;
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    }
  }

  async function forkFrom(atStage: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/fork`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ atStage }),
      });
      const data = await res.json();
      if (data.project) router.push(`/projects/${data.project.id}`);
      else setError(data.error ?? "Fork failed");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
  }, [project.messages.length, busy]);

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
        setProject(await (await fetch(`/api/projects/${project.id}`)).json());
        break;
      }
      if (job.status === "error") {
        setError(job.error ?? "Generation failed");
        break;
      }
    }
    setProgress(null);
  }

  async function sendChat(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setError(null);
    setInput("");
    setProject((p) => ({
      ...p,
      messages: [
        ...p.messages,
        { id: newId(), role: "user", text: t, createdAt: "", kind: "text" },
      ],
    }));
    try {
      const res = await fetch(`/api/projects/${project.id}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: t }),
      });
      const data = await res.json();
      if (data.project) setProject(data.project);
      if (!res.ok) setError(data.error ?? "Something went wrong");
      if (data.jobId) await pollJob(data.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function canvasAct(action: string, extra: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/stage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (data.project) setProject(data.project);
      if (!res.ok) setError(data.error ?? "Something went wrong");
      if (data.jobId) await pollJob(data.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const hasFrames = (project.storyboard?.panels?.length ?? 0) > 0;

  return (
    <div className="flex h-screen flex-col">
      <TopBar
        title={project.title}
        right={
          <div className="flex items-center gap-2.5">
            <ViewToggle projectId={project.id} current="chat" />
            {hasFrames && (
              <Link
                href={`/projects/${project.id}/export`}
                className="rounded-md border border-line-strong bg-surface px-3.5 py-1.5 text-label font-medium text-ink-soft transition hover:bg-subtle hover:text-ink"
              >
                Export ↗
              </Link>
            )}
          </div>
        }
      />
      <div className="flex flex-1 overflow-hidden">
        {/* Chat */}
        <aside className="flex w-[372px] shrink-0 flex-col border-r border-line bg-surface">
          <div ref={threadRef} className="flex-1 space-y-3.5 overflow-y-auto p-4">
            {project.messages.length === 0 && (
              <p className="mt-8 px-2 text-center text-body text-ink-mute">
                Describe your ad — I’ll ask only what I have to, then build it.
              </p>
            )}
            {project.messages.map((m) => (
              <Bubble key={m.id} role={m.role} kind={m.kind} text={m.text} />
            ))}
            {busy && (
              <div className="flex">
                <div className="inline-flex items-center gap-2 rounded-full border border-accent-200 bg-accent-50 px-3 py-1.5 text-caption font-medium text-accent-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-500" />
                  <span>{progress?.message ?? "Working…"}</span>
                  {progress && progress.total > 1 && (
                    <span className="text-accent-500">
                      · {progress.current}/{progress.total}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
          {error && (
            <div className="mx-4 mb-2 rounded-md border border-danger-border bg-danger-50 px-3 py-2 text-caption text-danger-700">
              {error}
            </div>
          )}
          <div className="border-t border-line p-3">
            <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-surface p-1.5 transition focus-within:border-accent-400 focus-within:shadow-[var(--ring-focus)]">
              <textarea
                ref={composerRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendChat(input);
                  }
                }}
                rows={2}
                disabled={busy}
                placeholder="Message… (Enter to send)"
                className="flex-1 resize-none bg-transparent px-2 py-1 text-body text-ink outline-none placeholder:text-ink-mute disabled:opacity-60"
              />
              <button
                onClick={() => sendChat(input)}
                disabled={busy || !input.trim()}
                aria-label="Send"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-600 text-on-accent transition hover:bg-accent-700 disabled:opacity-30"
              >
                ↑
              </button>
            </div>
            {!hasFrames && project.script && (
              <button
                onClick={() => sendChat("just build the whole thing")}
                disabled={busy}
                className="mt-2 w-full rounded-md py-1.5 text-caption font-medium text-ink-mute transition hover:bg-subtle hover:text-accent-700 disabled:opacity-40"
              >
                ✨ Just build it
              </button>
            )}
          </div>
        </aside>

        {/* Canvas */}
        <main className="flex-1 overflow-y-auto bg-app p-6">
          <Canvas
            project={project}
            onAct={canvasAct}
            onSay={sendChat}
            onFork={forkFrom}
            onEdit={(frame) => prefillChat(`In frame ${frame}, change `)}
            busy={busy}
          />
        </main>
      </div>
    </div>
  );
}

function AiAvatar() {
  return (
    <div className="mt-0.5 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent-400 to-accent-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 text-white">
        <path d="M12 2 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6Z" />
      </svg>
    </div>
  );
}

function Bubble({
  role,
  kind,
  text,
}: {
  role: string;
  kind?: string;
  text: string;
}) {
  // User: the accent bubble, right-aligned. Height-capped so a long paste can't
  // dominate the panel (scrolls within the bubble instead).
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-h-72 max-w-[80%] overflow-y-auto whitespace-pre-wrap rounded-[14px] rounded-br-[4px] bg-accent-600 px-3 py-2 text-[13.5px] leading-snug text-white shadow-xs">
          {text}
        </div>
      </div>
    );
  }
  // Status: a quiet narrator line with a soft pulsing accent dot.
  if (kind === "status") {
    return (
      <div className="flex items-center gap-2 pl-1 text-caption italic text-ink-mute">
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent-400" />
        <span>{text}</span>
      </div>
    );
  }
  // Assistant: NO bubble — a violet avatar + "Copilot" label + clean prose, so it
  // reads as a confident collaborator. Questions get a soft accent panel.
  return (
    <div className="flex gap-2.5">
      <AiAvatar />
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 text-[11px] font-semibold text-accent-700">
          Copilot
        </div>
        <div
          className={`whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink ${
            kind === "question"
              ? "rounded-lg border border-accent-200 bg-accent-50 px-3 py-2"
              : ""
          }`}
        >
          {text}
        </div>
      </div>
    </div>
  );
}

function Overline({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-overline font-semibold uppercase text-ink-mute">
      {children}
    </h3>
  );
}

function Canvas({
  project,
  onAct,
  onSay,
  onFork,
  onEdit,
  busy,
}: {
  project: Project;
  onAct: (a: string, e?: Record<string, unknown>) => void;
  onSay: (t: string) => void;
  onFork: (atStage: string) => void;
  onEdit: (frame: number) => void;
  busy: boolean;
}) {
  const b = project.brief;
  const concepts = project.concepts ?? [];
  const script = project.script;
  const refs = project.referenceSet;
  const panels = project.storyboard?.panels ?? [];

  const regen = (action: string, extra: Record<string, unknown>) =>
    onAct(action, extra);

  if (!b) {
    return (
      <div className="flex h-full items-center justify-center text-center">
        <div>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-2xl">
            🎬
          </div>
          <p className="mt-3 text-body text-ink-mute">
            Your storyboard will build here as we talk.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      {/* Brief */}
      <section className="rounded-lg border border-line bg-surface p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <Overline>Brief</Overline>
          <ForkBtn stage="intake" onFork={onFork} busy={busy} />
        </div>
        <p className="mt-2 text-cardtitle text-ink">{b.keyMessage}</p>
        <p className="mt-1.5 text-caption text-ink-mute">
          {b.adType} · {b.aspectRatio}
          {b.durationSeconds ? ` · ${b.durationSeconds}s` : ""} ·{" "}
          {b.languages.join(", ")}
        </p>
      </section>

      {concepts.length === 0 && panels.length === 0 && (
        <PrimaryButton onClick={() => onSay("go")} busy={busy}>
          Build the storyboard →
        </PrimaryButton>
      )}

      {/* Concepts */}
      {concepts.length > 0 && (
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <Overline>Concepts</Overline>
            <ForkBtn stage="concept" onFork={onFork} busy={busy} />
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {concepts.map((c, i) => {
              const sel = c.id === project.selectedConceptId;
              return (
                <div
                  key={c.id}
                  className={`flex flex-col rounded-lg border bg-surface p-4 shadow-xs transition ${
                    sel ? "ring-selected" : "border-line hover:shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-caption font-medium text-ink-mute">
                      {i === 0 ? "Your idea" : `Variation ${i}`}
                    </span>
                    {sel && (
                      <span className="rounded-full border border-accent-200 bg-accent-50 px-2 py-0.5 text-[11px] font-medium text-accent-700">
                        ✓ selected
                      </span>
                    )}
                  </div>
                  <h4 className="mt-1.5 text-cardtitle font-semibold text-ink">
                    {c.title}
                  </h4>
                  <p className="mt-1 flex-1 text-caption leading-relaxed text-ink-soft">
                    {c.hook}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {!sel && (
                      <button
                        onClick={() => onSay(`Use option ${i + 1}.`)}
                        disabled={busy}
                        className="rounded-md bg-accent-600 px-3 py-1.5 text-caption font-medium text-on-accent shadow-xs transition hover:bg-accent-700 disabled:opacity-50"
                      >
                        Use this
                      </button>
                    )}
                    <GhostButton
                      busy={busy}
                      onClick={() => regen("regenerate-concept", { conceptId: c.id })}
                    >
                      ↻ Regenerate
                    </GhostButton>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Script */}
      {script && (
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <Overline>Script · {script.beats.length} beats</Overline>
            <ForkBtn stage="script" onFork={onFork} busy={busy} />
          </div>
          <ol className="space-y-2">
            {script.beats.map((beat) => (
              <li
                key={beat.index}
                className="group flex items-start justify-between gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-xs"
              >
                <div className="text-body">
                  <span className="font-mono text-caption text-ink-mute">
                    {String(beat.index + 1).padStart(2, "0")}
                  </span>{" "}
                  <span className="font-medium text-ink">{beat.action}</span>
                  {beat.dialogueOrVO && (
                    <span className="ml-1.5 italic text-ink-soft">
                      “{beat.dialogueOrVO}”
                    </span>
                  )}
                </div>
                <IconButton
                  busy={busy}
                  title="Regenerate this beat"
                  onClick={() => regen("regenerate-beat", { beatIndex: beat.index })}
                >
                  ↻
                </IconButton>
              </li>
            ))}
          </ol>
          {panels.length === 0 && (
            <div className="mt-3">
              <PrimaryButton onClick={() => onSay("go")} busy={busy}>
                Draw the storyboard →
              </PrimaryButton>
            </div>
          )}
        </section>
      )}

      {/* Reference (cast & products) */}
      {refs && (refs.products.length > 0 || refs.characters.length > 0) && (
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <Overline>Cast & products</Overline>
            <ForkBtn stage="reference" onFork={onFork} busy={busy} />
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {[...refs.characters, ...refs.products].map((x) => {
              const isChar = refs.characters.some((c) => c.id === x.id);
              return (
                <div
                  key={x.id}
                  className="overflow-hidden rounded-lg border border-line bg-surface shadow-xs"
                >
                  {x.imageUrls[0] && (
                    <ZoomableImage
                      src={x.imageUrls[0]}
                      alt={x.name}
                      className="aspect-square w-full bg-muted object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                    <span className="truncate text-[11px] text-ink-soft">
                      {x.name}
                    </span>
                    {isChar && (
                      <IconButton
                        busy={busy}
                        title="Recast this character"
                        onClick={() =>
                          regen("regenerate-character", { characterId: x.id })
                        }
                      >
                        ↻
                      </IconButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Storyboard */}
      {panels.length > 0 && (
        <section>
          <h3 className="mb-2.5 text-overline font-semibold uppercase text-ink-mute">
            Storyboard · {panels.length} frames
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {panels.map((p) => (
              <div
                key={p.id}
                className="overflow-hidden rounded-lg border border-line bg-surface shadow-xs transition hover:shadow-sm"
              >
                <div className="relative">
                  {p.imageUrl && (
                    <ZoomableImage
                      src={p.imageUrl}
                      alt={`frame ${p.index + 1}`}
                      className="aspect-[9/16] w-full bg-muted object-cover"
                    />
                  )}
                  <span className="absolute left-2 top-2 rounded-sm bg-ink/70 px-1.5 py-0.5 font-mono text-[10.5px] text-white backdrop-blur">
                    {String(p.index + 1).padStart(2, "0")} · {p.shotType}
                  </span>
                  {p.status === "locked" && (
                    <span className="absolute right-2 top-2 rounded-sm bg-success-600 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
                      🔒 hi-fi
                    </span>
                  )}
                </div>
                <div className="space-y-2 p-2.5">
                  <p className="text-caption leading-relaxed text-ink-soft">
                    {p.action}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <PanelBtn
                      busy={busy}
                      onClick={() => onAct("regenerate-panel", { panelId: p.id })}
                    >
                      ↻ Redo
                    </PanelBtn>
                    <PanelBtn busy={busy} onClick={() => onEdit(p.index + 1)}>
                      ✎ Edit
                    </PanelBtn>
                    <PanelBtn
                      busy={busy}
                      onClick={() => onAct("lock-panel", { panelId: p.id })}
                    >
                      {p.status === "locked" ? "🔒 Locked" : "🔒 Lock"}
                    </PanelBtn>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PrimaryButton({
  onClick,
  busy,
  children,
}: {
  onClick: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="rounded-md bg-accent-600 px-4 py-2.5 text-label font-medium text-on-accent shadow-xs transition hover:bg-accent-700 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function GhostButton({
  busy,
  onClick,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-caption font-medium text-ink-soft transition hover:bg-subtle hover:text-ink disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function IconButton({
  busy,
  onClick,
  title,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      title={title}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-mute transition hover:bg-subtle hover:text-accent-700 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ForkBtn({
  stage,
  onFork,
  busy,
}: {
  stage: string;
  onFork: (s: string) => void;
  busy: boolean;
}) {
  return (
    <button
      onClick={() => onFork(stage)}
      disabled={busy}
      title={`Fork a new story from here (keeps everything up to ${stage})`}
      className="shrink-0 rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ink-mute transition hover:border-accent-200 hover:text-accent-700 disabled:opacity-50"
    >
      ⑂ Fork from here
    </button>
  );
}

function PanelBtn({
  busy,
  onClick,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-soft transition hover:border-accent-200 hover:text-accent-700 disabled:opacity-40"
    >
      {children}
    </button>
  );
}
