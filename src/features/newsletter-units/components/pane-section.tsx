import { ChevronRight } from "lucide-react";

/**
 * One section of the controls beside a newsletter: a titled box that folds
 * away, with a short line saying where it stands, so the whole pane can be
 * read at a glance and one part opened at a time. Open to begin with.
 *
 * A plain <details>, so it needs no state and works without JavaScript.
 */
export function PaneSection({
  id,
  title,
  hint,
  tone,
  defaultOpen = true,
  children,
}: {
  /** Also the target of the quick-jump row at the top of the pane. */
  id: string;
  title: string;
  /** Where this section stands, shown beside the title (e.g. "2 of 3 ticked"). */
  hint?: string;
  /** "attention" tints the hint when the section wants a look. */
  tone?: "attention";
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details id={id} open={defaultOpen} className="group scroll-mt-20 rounded-md border">
      <summary className="hover:bg-muted/50 flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" />
        <span className="shrink-0">{title}</span>
        {hint ? (
          <span
            className={`ml-auto min-w-0 truncate text-xs font-normal ${
              tone === "attention" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"
            }`}
            title={hint}
          >
            {hint}
          </span>
        ) : null}
      </summary>
      <div className="min-w-0 space-y-3 border-t px-2.5 py-3">{children}</div>
    </details>
  );
}

/** The quick-jump row: one small link per section, kept in sight while the pane scrolls. */
export function PaneJump({ sections }: { sections: { id: string; label: string }[] }) {
  return (
    <nav
      aria-label="Sections"
      className="bg-background sticky top-0 z-10 -mx-0.5 flex flex-wrap gap-1 border-b px-0.5 py-1.5"
    >
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          className="text-muted-foreground hover:bg-muted hover:text-foreground rounded border px-1.5 py-0.5 text-[11px]"
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}
