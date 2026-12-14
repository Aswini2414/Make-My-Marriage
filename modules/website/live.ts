// The "Live now" rule. Event dates and times are Indian wall-clock time (IST, UTC+05:30).

const IST_OFFSET = "+05:30";
const BEFORE_MS = 30 * 60_000;
const AFTER_MS = 6 * 60 * 60_000;

/**
 * True from 30 minutes before the event's start until 6 hours after it. Only meaningful when the
 * event has a live link: the caller checks that.
 */
export function isLiveNow(date: string, time: string, now: Date = new Date()): boolean {
  const start = Date.parse(`${date}T${time}:00${IST_OFFSET}`);
  if (Number.isNaN(start)) return false;
  const t = now.getTime();
  return t >= start - BEFORE_MS && t <= start + AFTER_MS;
}
