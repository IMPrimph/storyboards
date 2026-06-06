import Link from "next/link";

/** Segmented control to switch a project between the chat and stepper UIs. */
export function ViewToggle({
  projectId,
  current,
}: {
  projectId: string;
  current: "chat" | "stepper";
}) {
  const pill = "rounded-md px-3 py-1 text-caption font-medium transition";
  const on = "bg-surface text-ink shadow-xs";
  const off = "text-ink-mute hover:text-ink-soft";
  return (
    <div className="flex items-center rounded-lg border border-line bg-subtle p-0.5">
      <Link
        href={`/projects/${projectId}`}
        className={`${pill} ${current === "chat" ? on : off}`}
      >
        Chat
      </Link>
      <Link
        href={`/projects/${projectId}?view=stepper`}
        className={`${pill} ${current === "stepper" ? on : off}`}
      >
        Stepper
      </Link>
    </div>
  );
}
