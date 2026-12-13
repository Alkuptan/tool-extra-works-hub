import { LoadProblem, isNextSignal } from "@/components/load-problem";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { listEmailStatus } from "@/features/client-emails/queries";
import { EMAIL_KINDS } from "@/features/client-emails/schema";
import { EmailsTable, type EmailRow } from "@/features/client-emails/components/emails-table";
import { listNewsletterStatus } from "@/features/newsletter-units/status";
import { NEWSLETTER_EVERY_DAYS } from "@/lib/newsletter/due";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const STATES = [
  { key: "due", label: "Due" },
  { key: "sent", label: "Sent" },
] as const;
const KINDS = [
  { key: "", label: "All" },
  { key: "welcome", label: "Welcome" },
  { key: "handover", label: "Work handover" },
  { key: "newsletter", label: "Newsletter" },
] as const;

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin", "member");
  const raw = await searchParams;
  const state = first(raw.state) === "sent" ? "sent" : "due";
  const kindRaw = first(raw.kind);
  const kind =
    kindRaw === "welcome" || kindRaw === "handover" || kindRaw === "newsletter"
      ? kindRaw
      : undefined;
  const loaded = await Promise.all([
    kind === "newsletter" ? Promise.resolve([]) : listEmailStatus({ state, kind }),
    kind === undefined || kind === "newsletter" ? listNewsletterStatus(state) : Promise.resolve([]),
  ]).catch((error: unknown) => ({ error }));
  if ("error" in loaded) {
    if (isNextSignal(loaded.error)) throw loaded.error;
    return <LoadProblem what="The emails list" error={loaded.error} />;
  }
  const [emails, newsletters] = loaded;
  const rows: EmailRow[] = [
    ...emails.map((r): EmailRow => ({
      key: `${r.case_id}-${r.kind}`,
      kind: r.kind === "handover" ? "handover" : "welcome",
      kindLabel: EMAIL_KINDS[r.kind as keyof typeof EMAIL_KINDS] ?? r.kind ?? "",
      href: `/cases/${r.case_id}?tab=emails`,
      ref: r.case_ref ?? "",
      unit: r.unit_code ?? "",
      client: r.client_name ?? "",
      pm: r.pm_names ?? "",
      daysWaiting: state === "due" ? (r.days_waiting ?? 0) : null,
      sentOn: r.sent_on,
      lastSent: null,
    })),
    ...newsletters.map((n, index): EmailRow => ({
      key: `newsletter-${n.unitId}-${n.sentOn ?? "never"}-${index}`,
      kind: "newsletter",
      kindLabel: "Newsletter",
      href: `/newsletters/units/${n.unitId}`,
      ref: n.displayName,
      unit: n.unitCode,
      client: n.clientName ?? "",
      pm: n.pm ?? "",
      daysWaiting: n.daysWaiting,
      sentOn: state === "sent" ? n.sentOn : null,
      lastSent: state === "due" ? n.sentOn : null,
    })),
  ];

  const href = (change: Record<string, string>) => {
    const next = new URLSearchParams({ state, ...(kind ? { kind } : {}), ...change });
    for (const [k, v] of [...next.entries()]) if (!v) next.delete(k);
    return `/emails?${next.toString()}`;
  };
  const chip = (active: boolean) =>
    cn(
      "rounded-lg border px-3 py-1.5 text-sm",
      active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emails"
        description={`Welcome and work handover emails, and each unit's newsletter (every ${NEWSLETTER_EVERY_DAYS} days, Before Delivery every month, counted from the latest one sent): what is due, how long it has waited, and what was sent.`}
      >
        <Badge variant="secondary">{rows.length}</Badge>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {STATES.map((s) => (
          <Link key={s.key} href={href({ state: s.key })} className={chip(state === s.key)}>
            {s.label}
          </Link>
        ))}
        <span className="mx-2 border-l" />
        {KINDS.map((k) => (
          <Link key={k.key} href={href({ kind: k.key })} className={chip((kind ?? "") === k.key)}>
            {k.label}
          </Link>
        ))}
      </div>
      {/* keyed, so the search and the sort start afresh on another tab */}
      <EmailsTable key={`${state}-${kind ?? ""}`} rows={rows} state={state} />
    </div>
  );
}
