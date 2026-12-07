import type { Metadata } from "next";
import { ExpensesView } from "@/components/money/ExpensesView";
import { todayIST } from "@/lib/dates";
import { pageMember } from "@/lib/page-access";
import { listEvents } from "@/modules/events/service";
import { walkToPage } from "@/modules/guests/format";
import { dropUnknownEvent, PAGE_SIZE, parseExpenseFilters } from "@/modules/money/format";
import { listExpensesQuery } from "@/modules/money/schema";
import { expenseSummary, listExpenses, listPayers } from "@/modules/money/service";
import type { ExpenseList } from "@/modules/money/types";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: PageProps<"/money">) {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding. Admins and Managers are
  // the only members there are, the same two roles the Money API allows.
  const { wedding } = member!;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }

  const [events, summary, payers] = await Promise.all([
    listEvents(wedding.id),
    expenseSummary(wedding.id),
    listPayers(wedding.id),
  ]);
  const asked = dropUnknownEvent(parseExpenseFilters(params), events);

  const queryFor = (cursor?: string) =>
    listExpensesQuery.parse({
      q: asked.q,
      category: asked.category,
      eventId: asked.eventId,
      mode: asked.mode,
      paidBy: asked.paidBy,
      from: asked.from,
      to: asked.to,
      limit: PAGE_SIZE,
      cursor,
    });
  // Pages are keyset-based, so page N is reached by following the cursors, here in-process.
  const walked =
    asked.page === 1
      ? undefined
      : await walkToPage<ExpenseList>(
          (cursor) => listExpenses(wedding.id, queryFor(cursor)),
          asked.page,
        );
  const page = walked?.page ?? 1;
  const cursors = walked?.cursors ?? [undefined];
  const list = await listExpenses(wedding.id, queryFor(cursors[page - 1]));
  if (list.nextCursor) cursors[page] = list.nextCursor;

  return (
    <ExpensesView
      initial={{ list, cursors, filters: { ...asked, page } }}
      summary={summary}
      events={events.map((e) => ({ id: e.id, name: e.name }))}
      payers={payers}
      today={todayIST()}
    />
  );
}
