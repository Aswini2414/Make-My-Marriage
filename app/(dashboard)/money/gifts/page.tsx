import type { Metadata } from "next";
import { GiftsView } from "@/components/money/gifts/GiftsView";
import { pageMember } from "@/lib/page-access";
import { listEvents } from "@/modules/events/service";
import { walkToPage } from "@/modules/guests/format";
import { dropUnknownGiftEvent, GIFT_PAGE_SIZE, parseGiftFilters } from "@/modules/money/giftFormat";
import { listGiftsQuery } from "@/modules/money/schema";
import { giftSummary, listGifts } from "@/modules/money/service";
import type { GiftList } from "@/modules/money/types";

export const metadata: Metadata = { title: "Gifts" };

export default async function GiftsPage({ searchParams }: PageProps<"/money/gifts">) {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding. Admins and Managers are
  // the only members there are, the same two roles the Money API allows.
  const { wedding } = member!;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }

  const [events, summary] = await Promise.all([listEvents(wedding.id), giftSummary(wedding.id)]);
  const asked = dropUnknownGiftEvent(parseGiftFilters(params), events);

  const queryFor = (cursor?: string) =>
    listGiftsQuery.parse({
      q: asked.q || undefined,
      eventId: asked.eventId,
      type: asked.type,
      returnGiftDone: asked.returnGift
        ? asked.returnGift === "done"
          ? "true"
          : "false"
        : undefined,
      limit: GIFT_PAGE_SIZE,
      cursor,
    });
  // Pages are keyset-based, so page N is reached by following the cursors, here in-process.
  const walked =
    asked.page === 1
      ? undefined
      : await walkToPage<GiftList>((cursor) => listGifts(wedding.id, queryFor(cursor)), asked.page);
  const page = walked?.page ?? 1;
  const cursors = walked?.cursors ?? [undefined];
  const list = await listGifts(wedding.id, queryFor(cursors[page - 1]));
  if (list.nextCursor) cursors[page] = list.nextCursor;

  return (
    <GiftsView
      initial={{ list, cursors, filters: { ...asked, page } }}
      summary={summary}
      events={events.map((e) => ({ id: e.id, name: e.name }))}
    />
  );
}
