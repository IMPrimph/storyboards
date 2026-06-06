"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/TopBar";

const EXAMPLES = [
  "The Nosy Neighbour Audit — aunty guesses high prices, bahu reveals real Meesho prices, aunty deflates",
  "Funny June sale announcement — village head with a mic in a caravan",
  "Hero shot of this saree with the festive offer and a Shop Now CTA",
];

type AdTypeChoice = "auto" | "video" | "static";

export default function NewProject() {
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [refFiles, setRefFiles] = useState<File[]>([]);
  const [adType, setAdType] = useState<AdTypeChoice>("auto");
  const [language, setLanguage] = useState<"hinglish" | "hindi" | "english">(
    "hinglish",
  );
  const [renderStyle, setRenderStyle] = useState<"photoreal" | "illustrated">(
    "photoreal",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function addFiles(list: FileList | null) {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)].slice(0, 6));
  }

  async function submit() {
    if (!input.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("rawInput", input);
      if (adType !== "auto") fd.append("adType", adType);
      fd.append("language", language);
      fd.append("renderStyle", renderStyle);
      for (const f of files) fd.append("products", f);
      for (const f of refFiles) fd.append("references", f);
      const res = await fetch("/api/projects", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }
      router.push(`/projects/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar />
      <main className="mx-auto w-full max-w-2xl px-6 py-12">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          New ad
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          A one-liner, a rough thought, or a full treatment. Add product photos
          to feature real SKUs. The copilot drafts the rest.
        </p>

        {/* Ad type */}
        <div className="mt-6 flex items-center gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Type
          </span>
          <div className="inline-flex rounded-full border border-zinc-200 bg-white p-0.5 text-sm">
            {(["auto", "video", "static"] as AdTypeChoice[]).map((t) => (
              <button
                key={t}
                onClick={() => setAdType(t)}
                className={`rounded-full px-3.5 py-1.5 capitalize transition ${
                  adType === t
                    ? "bg-brand-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Look
          </span>
          <div className="inline-flex rounded-full border border-zinc-200 bg-white p-0.5 text-sm">
            {(["photoreal", "illustrated"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setRenderStyle(t)}
                className={`rounded-full px-3.5 py-1.5 capitalize transition ${
                  renderStyle === t
                    ? "bg-brand-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Language
          </span>
          <div className="inline-flex rounded-full border border-zinc-200 bg-white p-0.5 text-sm">
            {(["hinglish", "hindi", "english"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setLanguage(t)}
                className={`rounded-full px-3.5 py-1.5 capitalize transition ${
                  language === t
                    ? "bg-brand-600 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm focus-within:border-brand-300">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={6}
            autoFocus
            placeholder="e.g. The Husband Guessing Game — wife shows curtains, bedsheets, a dress; husband guesses way too high; real Meesho prices revealed. Punchline: 'Guess karte reh jaoge.'"
            className="w-full resize-none rounded-xl p-3 text-base text-zinc-900 outline-none placeholder:text-zinc-400"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setInput(ex)}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-500 transition hover:border-brand-200 hover:text-brand-700"
            >
              {ex.split("—")[0].trim()}
            </button>
          ))}
        </div>

        {/* Product photos */}
        <div className="mt-6">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Product photos (optional)
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {files.map((f, i) => (
              <div
                key={i}
                className="group relative h-20 w-20 overflow-hidden rounded-xl border border-zinc-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={URL.createObjectURL(f)}
                  alt={f.name}
                  className="h-full w-full object-cover"
                />
                <button
                  onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))}
                  className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white group-hover:flex"
                >
                  ✕
                </button>
              </div>
            ))}
            {files.length < 6 && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 text-center text-xs text-zinc-400 transition hover:border-brand-300 hover:text-brand-600">
                <span className="text-lg">+</span>
                Add
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => addFiles(e.target.files)}
                />
              </label>
            )}
          </div>
        </div>

        {/* Reference ad to riff on */}
        <div className="mt-6">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Reference ad to riff on (optional)
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {refFiles.map((f, i) => (
              <div
                key={i}
                className="group relative h-20 w-20 overflow-hidden rounded-xl border border-zinc-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={URL.createObjectURL(f)}
                  alt={f.name}
                  className="h-full w-full object-cover"
                />
                <button
                  onClick={() =>
                    setRefFiles((p) => p.filter((_, idx) => idx !== i))
                  }
                  className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white group-hover:flex"
                >
                  ✕
                </button>
              </div>
            ))}
            {refFiles.length < 4 && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 text-center text-xs text-zinc-400 transition hover:border-brand-300 hover:text-brand-600">
                <span className="text-lg">+</span>
                Add
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const l = e.target.files;
                    if (l)
                      setRefFiles((prev) =>
                        [...prev, ...Array.from(l)].slice(0, 4),
                      );
                  }}
                />
              </label>
            )}
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          onClick={submit}
          disabled={busy || !input.trim()}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-600 px-6 py-3 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          {busy && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
          {busy ? "Drafting the brief…" : "Start →"}
        </button>
      </main>
    </>
  );
}
