"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/TopBar";

const EXAMPLES = [
  "Funny Diwali sale ad — saas vs bahu cook-off, Hinglish",
  "The Husband Guessing Game — husband guesses prices way too high",
  "A premium static poster for a festive saree, ₹499",
];

export default function NewChat() {
  const [input, setInput] = useState("");
  const [products, setProducts] = useState<File[]>([]);
  const [references, setReferences] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const hasMedia = products.length > 0 || references.length > 0;

  async function start() {
    if (!input.trim() && !hasMedia) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("text", input);
      for (const f of products) fd.append("products", f);
      for (const f of references) fd.append("references", f);
      const res = await fetch("/api/chat", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className="text-h1 font-semibold text-ink">Start a new ad</h1>
        <p className="mt-1.5 text-body text-ink-soft">
          Describe it, or drop a product photo / reference ad — I’ll ask only
          what I have to, then build it. Steer everything in plain language as we
          go.
        </p>

        <div className="mt-6 rounded-xl border border-line bg-surface p-2 shadow-xs transition focus-within:border-accent-400 focus-within:shadow-[var(--ring-focus)]">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) start();
            }}
            rows={5}
            autoFocus
            placeholder="e.g. Feature this saree in a funny Diwali sale ad — saas-vs-bahu, Hinglish, ending on the Meesho sale."
            className="w-full resize-none rounded-lg bg-transparent p-3 text-body text-ink outline-none placeholder:text-ink-mute"
          />
        </div>

        {/* Attachments */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {products.map((f, i) => (
            <Thumb
              key={`p${i}`}
              file={f}
              tag="product"
              onRemove={() => setProducts((p) => p.filter((_, x) => x !== i))}
            />
          ))}
          {references.map((f, i) => (
            <Thumb
              key={`r${i}`}
              file={f}
              tag="inspo"
              onRemove={() => setReferences((p) => p.filter((_, x) => x !== i))}
            />
          ))}
          <Attach
            label="Product photo"
            onPick={(l) => setProducts((p) => [...p, ...l].slice(0, 6))}
          />
          <Attach
            label="Inspiration ad"
            onPick={(l) => setReferences((p) => [...p, ...l].slice(0, 4))}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setInput(ex)}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-caption text-ink-soft transition hover:border-accent-200 hover:text-accent-700"
            >
              {ex.split("—")[0].trim()}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-4 rounded-md border border-danger-border bg-danger-50 px-4 py-2 text-label text-danger-700">
            {error}
          </p>
        )}

        <button
          onClick={start}
          disabled={busy || (!input.trim() && !hasMedia)}
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-accent-600 px-5 py-2.5 text-label font-medium text-on-accent shadow-xs transition hover:bg-accent-700 disabled:opacity-50"
        >
          {busy && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-on-accent border-t-transparent" />
          )}
          {busy ? "Starting…" : "Start →"}
        </button>
      </main>
    </>
  );
}

function Attach({
  label,
  onPick,
}: {
  label: string;
  onPick: (files: File[]) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 py-1.5 text-caption text-ink-soft transition hover:border-accent-300 hover:text-accent-700">
      <span className="text-base leading-none">＋</span>
      {label}
      <input
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) onPick(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
    </label>
  );
}

function Thumb({
  file,
  tag,
  onRemove,
}: {
  file: File;
  tag: string;
  onRemove: () => void;
}) {
  return (
    <div className="group relative h-16 w-16 overflow-hidden rounded-lg border border-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={URL.createObjectURL(file)}
        alt={file.name}
        className="h-full w-full object-cover"
      />
      <span className="absolute inset-x-0 bottom-0 bg-ink/55 px-1 py-0.5 text-center text-[9px] font-medium uppercase tracking-wide text-white">
        {tag}
      </span>
      <button
        onClick={onRemove}
        className="absolute right-1 top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-ink/60 text-[10px] text-white group-hover:flex"
      >
        ✕
      </button>
    </div>
  );
}
