import type { BatchResult } from "./service";

// The loop that drives a send from the browser (docs: "Sending invitations in batches"). The page
// calls POST /api/invitations/sends/:id/next again and again; every piece of progress lives on the
// server, so this loop holds no state that matters. It is a plain module with its clock, its sleep
// and its network call passed in, so tests run it without a browser.
//
// Two rules matter most:
// - one call at a time, never in parallel: `createSendRunner().run()` refuses to start while a run
//   is going, and inside a run each call waits for the one before;
// - it only ever stops or waits. It never sends anything itself and never retries a call whose
//   outcome it cannot tell: a failed call ends the run and the member chooses Retry.
// The server's own claim (lockedUntil) is the backstop: a second batch for the same send gets
// 409 SEND_BUSY, so even two browsers cannot email a guest twice.

/** What one `next` call came back with. */
export type NextResult =
  | { ok: true; data: BatchResult }
  /**
   * 409 SEND_BUSY: the send is held, by a running batch (another tab, another member) or by a
   * wait the email provider asked for. `retryAfterSeconds` is how long the claim still has.
   */
  | { ok: false; kind: "busy"; retryAfterSeconds?: number }
  /** The RSVP cut-off has passed: the server sends nothing more until it is changed. */
  | { ok: false; kind: "cutoff" }
  /** A network failure or any other error. The outcome of that call is unknown. */
  | { ok: false; kind: "error"; message?: string };

export type RunOutcome =
  /** Every guest has been tried. */
  | "done"
  /** The send was cancelled (by a member, or because its events were deleted). */
  | "cancelled"
  /** The send stayed held longer than its claim should last. The member can Retry. */
  | "busy"
  /** The RSVP cut-off has passed, so nothing more may be sent. */
  | "cutoff"
  /** The member pressed Pause; the call in flight finished first. */
  | "paused"
  /** The daily limit is used up. The send waits for tomorrow. */
  | "daily_limit"
  /** The provider refused our own settings. Waiting alone will not help. */
  | "email_setup"
  /** The provider kept saying "not now"; the loop gave up waiting (the member can Retry). */
  | "gave_up_waiting"
  /** The tab was hidden for a long time; stopped cleanly (the member can Resume). */
  | "hidden"
  /** A call failed, or the server stopped making progress. The member can Retry. */
  | "error"
  /** A run was already going. Nothing was called. */
  | "already_running";

export type RunUpdate =
  | { type: "progress"; result: BatchResult }
  /** Waiting before the next call: the provider asked us to slow down, or another batch is running. */
  | { type: "waiting"; seconds: number; reason: "provider_busy" | "busy" };

export type RunDeps = {
  callNext: () => Promise<NextResult>;
  onUpdate: (update: RunUpdate) => void;
  /** True once the member pressed Pause. Checked between calls and while waiting. */
  isPaused: () => boolean;
  /** How long the tab has been hidden, in ms (0 while visible). */
  hiddenForMs: () => number;
  sleep: (ms: number) => Promise<void>;
};

export type RunLimits = {
  /** Stop when the tab has been hidden this long. */
  maxHiddenMs: number;
  /** The least total time to keep asking while the send is held, before giving up. */
  maxBusyMs: number;
  /** The longest single wait between two calls while the send is held. */
  maxBusyStepMs: number;
  /** "Not now" answers from the provider in a row before giving up. */
  maxProviderWaits: number;
  /** Calls in a row that changed nothing before stopping. */
  maxStalled: number;
  /** The shortest wait after a busy answer. */
  busyWaitMs: number;
  /** Sleeps are cut into slices of this size, so Pause is noticed. */
  sliceMs: number;
};

export const DEFAULT_LIMITS: RunLimits = {
  maxHiddenMs: 2 * 60_000,
  maxBusyMs: 3 * 60_000,
  maxBusyStepMs: 15_000,
  maxProviderWaits: 10,
  maxStalled: 3,
  busyWaitMs: 3_000,
  sliceMs: 1_000,
};

/** Sleeps in slices, stopping early if the member pauses. Returns false when paused. */
async function wait(ms: number, deps: RunDeps, sliceMs: number): Promise<boolean> {
  let left = ms;
  while (left > 0) {
    if (deps.isPaused()) return false;
    const step = Math.min(sliceMs, left);
    await deps.sleep(step);
    left -= step;
  }
  return !deps.isPaused();
}

const mark = ({ send }: BatchResult) => `${send.sent}:${send.failed}:${send.total}`;

export async function runSend(
  deps: RunDeps,
  limits: RunLimits = DEFAULT_LIMITS,
): Promise<{
  outcome: Exclude<RunOutcome, "already_running">;
  last?: BatchResult;
  /** The server's own words, when a call failed. */
  message?: string;
}> {
  let last: BatchResult | undefined;
  let busyFor = 0;
  let busyBudget = 0;
  let providerWaits = 0;
  let stalled = 0;

  for (;;) {
    if (deps.isPaused()) return { outcome: "paused", last };
    if (deps.hiddenForMs() > limits.maxHiddenMs) return { outcome: "hidden", last };

    const result = await deps.callNext();

    if (!result.ok) {
      if (result.kind === "cutoff") return { outcome: "cutoff", last };
      if (result.kind === "busy") {
        // The send is held. Wait and ask again: it is the server that keeps two batches from
        // overlapping. A wait the provider asked for can be many minutes, so how long we keep
        // asking follows what the server says is left, plus a minute.
        const left = (result.retryAfterSeconds ?? 0) * 1000;
        busyBudget ||= left ? Math.max(limits.maxBusyMs, left + 60_000) : limits.maxBusyMs;
        if (busyFor >= busyBudget) return { outcome: "busy", last };
        const step = Math.min(Math.max(left, limits.busyWaitMs), limits.maxBusyStepMs);
        busyFor += step;
        deps.onUpdate({ type: "waiting", seconds: Math.ceil(step / 1000), reason: "busy" });
        if (!(await wait(step, deps, limits.sliceMs))) return { outcome: "paused", last };
        continue;
      }
      return { outcome: "error", last, message: result.message };
    }

    busyFor = 0;
    busyBudget = 0;
    // Progress is any change, `total` included: guests who have since replied or been removed are
    // taken out of the list without being sent or failed.
    const before = last ? mark(last) : "";
    const moved = mark(result.data) !== before;
    last = result.data;
    deps.onUpdate({ type: "progress", result: last });
    const { send } = last;

    if (send.status === "completed") return { outcome: "done", last };
    if (send.status === "cancelled") return { outcome: "cancelled", last };
    if (send.status === "paused_daily_limit") return { outcome: "daily_limit", last };

    if (last.retryAfterSeconds !== undefined) {
      // The provider said "not now" (or refused our settings). Nobody was marked failed.
      if (last.reason === "email_setup") return { outcome: "email_setup", last };
      // Only slowdowns with nothing to show for them add up: a send that keeps getting emails
      // out between them carries on.
      if (moved) providerWaits = 0;
      if (++providerWaits > limits.maxProviderWaits) return { outcome: "gave_up_waiting", last };
      deps.onUpdate({ type: "waiting", seconds: last.retryAfterSeconds, reason: "provider_busy" });
      if (!(await wait(last.retryAfterSeconds * 1000, deps, limits.sliceMs))) {
        return { outcome: "paused", last };
      }
      stalled = 0;
      continue;
    }
    providerWaits = 0;

    // Still in progress with no wait asked for: it should have moved on. If it keeps not moving
    // (cancelled and reopened elsewhere, a lock we cannot see), stop instead of calling forever.
    stalled = mark(last) === before ? stalled + 1 : 0;
    if (stalled >= limits.maxStalled) return { outcome: "error", last };
  }
}

/**
 * A runner that never runs two loops at once. `run()` called while a run is going does nothing
 * and answers "already_running", so a double click, a re-render or two effects cannot start a
 * second loop beside the first.
 */
export function createSendRunner(deps: RunDeps, limits: RunLimits = DEFAULT_LIMITS) {
  let running = false;
  return {
    get running() {
      return running;
    },
    async run(): Promise<{ outcome: RunOutcome; last?: BatchResult; message?: string }> {
      if (running) return { outcome: "already_running" };
      running = true;
      try {
        return await runSend(deps, limits);
      } finally {
        running = false;
      }
    },
  };
}
