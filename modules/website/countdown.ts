import { daysBetween, daysToGoText } from "@/lib/dates";

/**
 * "N days to go" for the public site, or null when nothing should show. Counts the days (in Indian
 * time, like every other date here) to the next event day: today's own events say "Today", and
 * once the last event day has passed nothing shows. With no events it counts to the wedding date.
 * `today` is a YYYY-MM-DD date.
 */
export function countdownText(
  today: string,
  weddingDate: string,
  eventDates: readonly string[],
): string | null {
  const days = (eventDates.length ? [...eventDates] : [weddingDate]).sort();
  const next = days.find((d) => d >= today);
  if (!next) return null;
  return daysToGoText(daysBetween(today, next));
}
