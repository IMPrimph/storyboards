import Link from "next/link";
import type { ReactNode } from "react";

export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface/85 px-5 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2.5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-accent-500 to-accent-700 text-sm font-bold text-on-accent shadow-xs">
            A
          </span>
          <span className="hidden text-label font-semibold tracking-tight text-ink sm:inline">
            Ad Storyboard Copilot
          </span>
        </Link>
        {title && (
          <>
            <span className="text-ink-faint">/</span>
            <span className="max-w-[40vw] truncate text-label text-ink-soft">
              {title}
            </span>
          </>
        )}
      </div>
      {right}
    </header>
  );
}
