import type { InvitationSummary } from "@/modules/invitations/summary";

const card = "rounded-card border border-border bg-surface p-4";

/** Invited guests, invitations sent, replied, not replied. Zeros are shown calmly. */
export function Stats({ summary }: { summary: InvitationSummary }) {
  const cards = [
    { label: "Invited guests", value: summary.invited },
    { label: "Invitations sent", value: summary.sent },
    { label: "Replied", value: summary.replied },
    { label: "Not replied", value: summary.notReplied },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {cards.map((c) => (
        <div key={c.label} className={card}>
          <div className="text-[11px] font-medium text-ink-secondary">{c.label}</div>
          <div className="mt-1 font-display text-2xl text-ink">{c.value}</div>
        </div>
      ))}
    </div>
  );
}
