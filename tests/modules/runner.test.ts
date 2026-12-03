import { describe, expect, it, vi } from "vitest";
import {
  createSendRunner,
  DEFAULT_LIMITS,
  type NextResult,
  type RunDeps,
  type RunUpdate,
  runSend,
} from "@/modules/invitations/runner";
import type { BatchResult } from "@/modules/invitations/service";

// The loop that drives a send from the browser, run with a fake network and a fake clock: no
// server, no database, no real waiting.

const quota = { cap: 90, usedLast24h: 0, remainingToday: 90, resumeAt: null };

function batch(
  status: BatchResult["send"]["status"],
  sent: number,
  failed = 0,
  extra: Partial<BatchResult> = {},
): NextResult {
  return {
    ok: true,
    data: {
      send: {
        id: "s1",
        kind: "invite",
        status,
        eventIds: [],
        total: 60,
        sent,
        failed,
      },
      quota,
      ...extra,
    },
  };
}

/** Deps that answer from a list, one answer per call, and note what happened. */
function setup(answers: NextResult[], overrides: Partial<RunDeps> = {}) {
  const calls: number[] = [];
  const updates: RunUpdate[] = [];
  const sleeps: number[] = [];
  let i = 0;
  let inFlight = 0;
  let maxInFlight = 0;
  const deps: RunDeps = {
    callNext: async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      calls.push(i);
      await Promise.resolve();
      inFlight--;
      const answer = answers[Math.min(i++, answers.length - 1)]!;
      return answer;
    },
    onUpdate: (u) => updates.push(u),
    isPaused: () => false,
    hiddenForMs: () => 0,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    ...overrides,
  };
  return { deps, calls, updates, sleeps, maxInFlight: () => maxInFlight };
}

describe("runSend", () => {
  it("calls next until the send is completed, then stops", async () => {
    const t = setup([batch("in_progress", 20), batch("in_progress", 40), batch("completed", 60)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(t.calls).toHaveLength(3);
    expect(t.updates.filter((u) => u.type === "progress")).toHaveLength(3);
    expect(out.last?.send.sent).toBe(60);
  });

  it("stops when the send was cancelled elsewhere", async () => {
    const t = setup([batch("in_progress", 20), batch("cancelled", 20)]);
    // Not "done": a cancelled send must never look like a finished one.
    expect((await runSend(t.deps)).outcome).toBe("cancelled");
    expect(t.calls).toHaveLength(2);
  });

  it("stops at the daily limit and calls nothing more", async () => {
    const t = setup([
      batch("in_progress", 20),
      batch("paused_daily_limit", 40),
      batch("completed", 60),
    ]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("daily_limit");
    expect(t.calls).toHaveLength(2);
    expect(out.last?.send.sent).toBe(40);
  });

  it("stops when the member presses Pause, after the call in flight", async () => {
    let paused = false;
    const t = setup([batch("in_progress", 20), batch("in_progress", 40)], {
      isPaused: () => paused,
    });
    const origin = t.deps.callNext;
    t.deps.callNext = async () => {
      const r = await origin();
      paused = true; // pressed while that call was running
      return r;
    };
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("paused");
    expect(t.calls).toHaveLength(1);
    // What the call in flight did is still reported.
    expect(out.last?.send.sent).toBe(20);
  });

  it("stops a wait early when Pause is pressed during it", async () => {
    let checks = 0;
    const t = setup(
      [batch("in_progress", 20, 0, { retryAfterSeconds: 60, reason: "provider_busy" })],
      {
        isPaused: () => ++checks > 4,
      },
    );
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("paused");
    expect(t.calls).toHaveLength(1);
    // It slept in slices, not one minute in a go.
    expect(Math.max(...t.sleeps)).toBeLessThanOrEqual(DEFAULT_LIMITS.sliceMs);
    expect(t.sleeps.length).toBeLessThan(60);
  });

  it("waits when the provider says 'not now', then carries on, without marking anyone failed", async () => {
    const t = setup([
      batch("in_progress", 20),
      batch("in_progress", 20, 0, { retryAfterSeconds: 5, reason: "provider_busy" }),
      batch("in_progress", 40),
      batch("completed", 60),
    ]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(t.calls).toHaveLength(4);
    expect(t.sleeps.reduce((a, b) => a + b, 0)).toBe(5000);
    expect(t.updates).toContainEqual({ type: "waiting", seconds: 5, reason: "provider_busy" });
    // Nobody was failed along the way.
    expect(out.last?.send.failed).toBe(0);
  });

  it("stops, without waiting, when the provider refuses our own settings", async () => {
    const t = setup([
      batch("in_progress", 0, 0, { retryAfterSeconds: 300, reason: "email_setup" }),
      batch("completed", 60),
    ]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("email_setup");
    expect(t.calls).toHaveLength(1);
    expect(t.sleeps).toHaveLength(0);
  });

  it("gives up waiting when the provider keeps saying 'not now'", async () => {
    const t = setup([
      batch("in_progress", 0, 0, { retryAfterSeconds: 1, reason: "provider_busy" }),
    ]);
    const out = await runSend(t.deps, { ...DEFAULT_LIMITS, maxProviderWaits: 3 });
    expect(out.outcome).toBe("gave_up_waiting");
    expect(t.calls).toHaveLength(4);
  });

  it("treats 'busy' (another batch holds the send) as a wait, then carries on", async () => {
    const t = setup([
      { ok: false, kind: "busy" },
      { ok: false, kind: "busy" },
      batch("completed", 60),
    ]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(t.calls).toHaveLength(3);
    expect(t.updates.filter((u) => u.type === "waiting")).toHaveLength(2);
  });

  it("waits out a long claim (the provider's backoff) instead of reporting an error", async () => {
    // 60 s left on the claim, as after "not now" followed by Pause and Resume.
    const held = (left: number): NextResult => ({
      ok: false,
      kind: "busy",
      retryAfterSeconds: left,
    });
    const t = setup([held(60), held(45), held(30), held(15), batch("completed", 60)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(t.sleeps.reduce((a, b) => a + b, 0)).toBe(60_000);

    // A claim of 15 minutes is also waited out: more than the usual busy budget.
    const answers = [
      ...Array.from({ length: 60 }, (_, i) => held(900 - i * 15)),
      batch("completed", 60),
    ];
    expect((await runSend(setup(answers).deps)).outcome).toBe("done");
  });

  it("gives up, as 'busy' and not as an error, when the send stays held too long", async () => {
    const t = setup([{ ok: false, kind: "busy" }]);
    const out = await runSend(t.deps, { ...DEFAULT_LIMITS, maxBusyMs: 12_000 });
    expect(out.outcome).toBe("busy");
    expect(t.sleeps.reduce((a, b) => a + b, 0)).toBe(12_000);
  });

  it("counts guests taken out of the list as progress, not as a stall", async () => {
    // Four batches in which everyone has since replied: sent and failed stay, total shrinks.
    const shrunk = (total: number): NextResult => {
      const b = batch("in_progress", 20) as Extract<NextResult, { ok: true }>;
      return { ok: true, data: { ...b.data, send: { ...b.data.send, total } } };
    };
    const t = setup([
      shrunk(120),
      shrunk(100),
      shrunk(80),
      shrunk(60),
      shrunk(40),
      batch("completed", 20),
    ]);
    expect((await runSend(t.deps)).outcome).toBe("done");
    expect(t.calls).toHaveLength(6);
  });

  it("stops on an error and does not call again by itself", async () => {
    const t = setup([
      batch("in_progress", 20),
      { ok: false, kind: "error", message: "offline" },
      batch("completed", 60),
    ]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("error");
    expect(out.message).toBe("offline");
    expect(t.calls).toHaveLength(2);
    expect(out.last?.send.sent).toBe(20);
  });

  it("stops cleanly when the tab has been hidden for a long time", async () => {
    const t = setup([batch("in_progress", 20), batch("in_progress", 40)], {
      hiddenForMs: () => DEFAULT_LIMITS.maxHiddenMs + 1,
    });
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("hidden");
    // Nothing is sent while hidden for that long: it stopped before the first call.
    expect(t.calls).toHaveLength(0);

    // A short time in the background is fine.
    const brief = setup([batch("completed", 60)], { hiddenForMs: () => 10_000 });
    expect((await runSend(brief.deps)).outcome).toBe("done");
  });

  it("stops instead of calling forever when the send does not move", async () => {
    const t = setup([batch("in_progress", 20)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("error");
    expect(t.calls.length).toBe(DEFAULT_LIMITS.maxStalled + 1);
  });

  it("never calls next after a final answer", async () => {
    for (const final of ["completed", "cancelled", "paused_daily_limit"] as const) {
      const t = setup([batch(final, 20), batch("completed", 60)]);
      await runSend(t.deps);
      expect(t.calls, final).toHaveLength(1);
    }
  });

  it("resumes from the server's own count: a second run just continues", async () => {
    // A send that was interrupted at 40 of 60 is simply asked for its next batch.
    const t = setup([batch("in_progress", 50), batch("completed", 60)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(out.last?.send.sent).toBe(60);
  });
});

describe("createSendRunner", () => {
  it("runs one loop at a time: a second start while one runs does nothing", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let inFlight = 0;
    let maxInFlight = 0;
    const callNext = vi.fn(async (): Promise<NextResult> => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await gate;
      inFlight--;
      return batch("completed", 60);
    });
    const t = setup([]);
    const runner = createSendRunner({ ...t.deps, callNext });

    const first = runner.run();
    expect(runner.running).toBe(true);
    // A double click, a re-render, a second effect: all refused while the first loop runs.
    const second = await runner.run();
    const third = await runner.run();
    expect(second.outcome).toBe("already_running");
    expect(third.outcome).toBe("already_running");
    expect(callNext).toHaveBeenCalledTimes(1);

    release();
    expect((await first).outcome).toBe("done");
    expect(maxInFlight).toBe(1);
    expect(runner.running).toBe(false);
  });

  it("can be started again after a run ends", async () => {
    const t = setup([{ ok: false, kind: "error" }, batch("completed", 60)]);
    const runner = createSendRunner(t.deps);
    expect((await runner.run()).outcome).toBe("error");
    expect((await runner.run()).outcome).toBe("done");
    expect(t.maxInFlight()).toBe(1);
  });

  it("never has two calls in flight, however many times it is started", async () => {
    const t = setup([
      batch("in_progress", 10),
      batch("in_progress", 20),
      batch("in_progress", 30),
      batch("completed", 60),
    ]);
    const runner = createSendRunner(t.deps);
    const results = await Promise.all(Array.from({ length: 6 }, () => runner.run()));
    expect(results.filter((r) => r.outcome === "done")).toHaveLength(1);
    expect(results.filter((r) => r.outcome === "already_running")).toHaveLength(5);
    expect(t.maxInFlight()).toBe(1);
    expect(t.calls).toHaveLength(4);
  });
});

describe("QA fixes", () => {
  const slow = (sent: number) =>
    batch("in_progress", sent, 0, { retryAfterSeconds: 1, reason: "provider_busy" });

  it("keeps going through many slowdowns while emails are still going out", async () => {
    const answers = Array.from({ length: 30 }, (_, i) => slow(i + 1));
    const t = setup([...answers, batch("completed", 60)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("done");
    expect(t.calls).toHaveLength(31);
  });

  it("still gives up when the slowdowns bring nothing", async () => {
    const t = setup([slow(5)]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("gave_up_waiting");
    // The first one moved the send (from nothing seen to 5), then ten more with no change.
    expect(t.calls).toHaveLength(DEFAULT_LIMITS.maxProviderWaits + 1);
  });

  it("stops at once, with no retry, when the cut-off has passed", async () => {
    const t = setup([batch("in_progress", 20), { ok: false, kind: "cutoff" }]);
    const out = await runSend(t.deps);
    expect(out.outcome).toBe("cutoff");
    expect(t.calls).toHaveLength(2);
    expect(t.sleeps).toHaveLength(0);
  });
});
