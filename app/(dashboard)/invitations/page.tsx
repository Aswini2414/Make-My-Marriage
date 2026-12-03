import type { Metadata } from "next";
import { InvitationsView } from "@/components/invitations/InvitationsView";
import { todayIST } from "@/lib/dates";
import { pageMember } from "@/lib/page-access";
import { listGuestsQuery } from "@/modules/guests/schema";
import { listGuests } from "@/modules/guests/service";
import {
  isUnfinished,
  lastFailedSend,
  parseStatusFilters,
  STATUS_PAGE_SIZE,
  tabFilter,
} from "@/modules/invitations/format";
import { getQuotaIfConfigured, listSends } from "@/modules/invitations/service";
import { invitationSummary } from "@/modules/invitations/summary";

export const metadata: Metadata = { title: "Invitations" };

export default async function InvitationsPage({ searchParams }: PageProps<"/invitations">) {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding.
  const { wedding } = member!;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  const filters = parseStatusFilters(params);

  const [summary, quota, sends, list] = await Promise.all([
    invitationSummary(wedding.id),
    getQuotaIfConfigured(),
    listSends(wedding.id),
    listGuests(
      wedding.id,
      listGuestsQuery.parse({
        ...tabFilter(filters.tab),
        q: filters.q,
        limit: STATUS_PAGE_SIZE,
      }),
    ),
  ]);

  return (
    <InvitationsView
      initial={{
        summary,
        quota: quota ?? { cap: 0, usedLast24h: 0, remainingToday: 0, resumeAt: null },
        emailReady: !!quota,
        activeSend: sends.items.find(isUnfinished) ?? null,
        lastFailed: lastFailedSend(sends.items),
        list,
        filters,
      }}
      today={todayIST()}
    />
  );
}
