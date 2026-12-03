"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { CheckIcon, ScheduleIcon } from "@/components/icons";
import { Modal } from "@/components/ui/Modal";
import { FailedList, useFailedGuests } from "./FailedList";
import { postJson } from "@/lib/api-client";
import {
  canResumeNow,
  cancelledLine,
  CUTOFF_STOPPED,
  finishedNote,
  handled,
  LIMIT_TITLE,
  limitLine,
  progressPercent,
  PROVIDER_LIMIT_BODY,
  PROVIDER_LIMIT_TITLE,
  resumeAfterText,
  SETUP_BODY,
  stillWaitingLine,
  waiting,
  WAITING_BODY,
  WINDOW_LABEL,
  windowText,
  WAITING_TITLE,
} from "@/modules/invitations/format";
import {
  createSendRunner,
  type NextResult,
  type RunOutcome,
  type RunUpdate,
} from "@/modules/invitations/runner";
import type { BatchResult, Quota, SendView } from "@/modules/invitations/service";

type Phase =
  | "running"
  | "pausing"
  | "paused"
  | "daily_limit"
  | "cutoff"
  | "email_setup"
  | "gave_up"
  | "hidden"
  | "error"
  | "busy"
  | "done"
  | "cancelled";

type Props = {
  send: SendView;
  quota: Quota;
  /** Guests left out of this send for having no email (known when it was started). */
  skippedNoEmail?: number;
  /** Closes the runner. The page then refreshes its numbers. */
  onClose: () => void;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The sending card. The browser drives the send: it calls `next` one call at a time until the
 * server says done, the daily limit is reached, or something needs the member. Nothing is held
 * here that matters: close the tab and the send resumes from the server's saved progress.
 */
export function SendRunner({
  send: initial,
  quota: initialQuota,
  skippedNoEmail = 0,
  onClose,
}: Props) {
  const [send, setSend] = useState(initial);
  const [quota, setQuota] = useState(initialQuota);
  const [phase, setPhase] = useState<Phase>("running");
  const [wait, setWait] = useState<{ seconds: number; reason: "provider_busy" | "busy" }>();
  const [now, setNow] = useState(() => new Date());
  const [errorText, setErrorText] = useState<string>();
  const [retrying, setRetrying] = useState(false);
  const pausedRef = useRef(false);
  const hiddenSince = useRef<number | null>(null);
  const failures = useRef<HTMLDivElement>(null);
  const sendId = initial.id;

  const callNext = useCallback(async (): Promise<NextResult> => {
    const res = await postJson<BatchResult>(`/api/invitations/sends/${sendId}/next`);
    if (res.ok) return { ok: true, data: res.data };
    if (res.error.code === "SEND_BUSY") {
      return { ok: false, kind: "busy", retryAfterSeconds: res.error.retryAfter };
    }
    if (res.error.fields?.cutoff) return { ok: false, kind: "cutoff" };
    return { ok: false, kind: "error", message: res.error.message };
  }, [sendId]);

  // One runner for the life of this card: it refuses to start a second loop while one is going.
  const runner = useRef<ReturnType<typeof createSendRunner>>(undefined);
  runner.current ??= createSendRunner({
    callNext,
    onUpdate: (u: RunUpdate) => {
      if (u.type === "progress") {
        setSend(u.result.send);
        setQuota(u.result.quota);
        setWait(undefined);
      } else setWait({ seconds: u.seconds, reason: u.reason });
    },
    isPaused: () => pausedRef.current,
    hiddenForMs: () => (hiddenSince.current ? Date.now() - hiddenSince.current : 0),
    sleep,
  });

  const start = useCallback(async () => {
    const r = runner.current!;
    // Already going: this is the effect running again (React's strict mode in development), so
    // it only cancels the stop its own cleanup asked for. It never starts a second loop.
    if (r.running) {
      pausedRef.current = false;
      return;
    }
    pausedRef.current = false;
    setPhase("running");
    setErrorText(undefined);
    const { outcome, message } = await r.run();
    const next: Partial<Record<RunOutcome, Phase>> = {
      done: "done",
      cancelled: "cancelled",
      busy: "busy",
      paused: "paused",
      daily_limit: "daily_limit",
      cutoff: "cutoff",
      email_setup: "email_setup",
      gave_up_waiting: "gave_up",
      hidden: "hidden",
      error: "error",
    };
    const phaseFor = next[outcome];
    if (phaseFor) {
      setWait(undefined);
      setErrorText(message);
      setPhase(phaseFor);
    }
  }, []);

  // Start at once. (The ref guard keeps a double effect run from starting two loops.)
  useEffect(() => {
    void start();
    return () => {
      // Leaving the page: stop after the call in flight. The send stays resumable.
      pausedRef.current = true;
    };
  }, [start]);

  // Note when the tab goes to the background: a long absence stops the loop cleanly.
  useEffect(() => {
    const onVisibility = () => {
      hiddenSince.current = document.hidden ? Date.now() : null;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // The limit card's Resume button opens when the time comes.
  useEffect(() => {
    if (phase !== "daily_limit") return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [phase]);

  const failedGuests = useFailedGuests(sendId, send.failed, phase === "done" ? "done" : "");

  const reminder = send.kind === "reminder";
  const noun = reminder ? "reminders" : "invitations";
  const running = phase === "running" || phase === "pausing";
  const left = waiting(send);

  /** Puts the failed guests back in the queue and carries on sending to them. */
  async function retryFailed() {
    if (retrying) return;
    setRetrying(true);
    setErrorText(undefined);
    const res = await postJson<{ send: SendView }>(`/api/invitations/sends/${sendId}/retry-failed`);
    setRetrying(false);
    if (!res.ok) {
      return setErrorText(
        res.error.code === "SEND_IN_PROGRESS"
          ? "Another send is in progress. Finish it first, then retry these."
          : res.error.message,
      );
    }
    setSend(res.data.send);
    void start();
  }

  function pause() {
    pausedRef.current = true;
    setPhase("pausing");
  }

  const progress = (
    <div className="space-y-2">
      <div className="flex justify-between text-xs font-medium">
        <span className="text-ink">
          {handled(send)} of {send.total} sent
        </span>
        <span className="text-ink-secondary">{progressPercent(send)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Sending progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent(send)}
        className="h-2 w-full overflow-hidden rounded-full bg-lilac"
      >
        <div
          className="h-2 rounded-full bg-plum transition-all duration-300"
          style={{ width: `${progressPercent(send)}%` }}
        />
      </div>
      <div className="flex justify-between pt-1 text-[11px] text-ink-secondary">
        <span>
          Sent: <strong className="font-semibold text-ink">{send.sent}</strong>
        </span>
        <span>
          Failed:{" "}
          <strong className={`font-semibold ${send.failed ? "text-error" : "text-ink"}`}>
            {send.failed}
          </strong>
        </span>
      </div>
    </div>
  );

  const problems = send.failed > 0 && (
    <FailedList ref={failures} count={send.failed} guests={failedGuests} />
  );

  const heading = (title: React.ReactNode, text?: string, icon?: React.ReactNode) => (
    <div className="space-y-2 text-center">
      {icon}
      <h2 className="font-display text-3xl text-ink">{title}</h2>
      {text && <p className="mx-auto max-w-sm text-xs text-ink-secondary">{text}</p>}
    </div>
  );

  const spinner = (
    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
      <svg
        viewBox="0 0 24 24"
        className={`size-6 ${running ? "animate-spin" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M12 3a9 9 0 109 9" />
      </svg>
    </div>
  );

  let body: React.ReactNode;
  if (phase === "done") {
    const note = finishedNote(send.failed, skippedNoEmail);
    body = (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-lilac text-plum">
          <CheckIcon className="text-3xl" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-3xl text-ink">
            {send.sent} {send.sent === 1 ? noun.slice(0, -1) : noun}{" "}
            <span className="italic">sent</span>
          </h2>
          {note && <p className="text-xs text-ink-secondary">{note}</p>}
        </div>
        {problems && <div className="text-left">{problems}</div>}
        {errorText && (
          <p role="alert" className="text-xs text-error">
            {errorText}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {send.failed > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                failures.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                failures.current?.focus();
              }}
            >
              Review problems
            </Button>
          )}
          {send.failed > 0 && (
            <Button variant="secondary" onClick={retryFailed} disabled={retrying}>
              {retrying ? "Retrying\u2026" : "Retry failed"}
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  } else if (phase === "cancelled") {
    body = (
      <div className="space-y-6">
        {heading(
          <>
            Send <span className="italic">cancelled</span>
          </>,
          cancelledLine(send.sent, left, send.kind),
        )}
        {progress}
        {problems}
        <div className="flex justify-center pt-1">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  } else if (phase === "daily_limit") {
    // The provider's own allowance gives no time to wait for; ours does.
    const provider = send.pauseReason === "provider_limit";
    const ready = provider || canResumeNow(quota.resumeAt, now);
    body = (
      <div className="space-y-6">
        {heading(
          <span className="text-2xl">{provider ? PROVIDER_LIMIT_TITLE : LIMIT_TITLE}</span>,
          provider ? PROVIDER_LIMIT_BODY : limitLine(quota.usedLast24h, left, send.kind),
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-error-border bg-error-bg text-error">
            <ScheduleIcon className="text-2xl" />
          </div>,
        )}
        <div className="space-y-1 rounded-card border border-border bg-ivory p-4 text-center">
          {!provider && windowText(quota.resumeAt, now) && (
            <>
              <div className="text-[11px] text-ink-secondary">{WINDOW_LABEL}</div>
              <div className="text-sm font-semibold text-ink">
                {windowText(quota.resumeAt, now)}
              </div>
            </>
          )}
          <div
            className={
              !provider && windowText(quota.resumeAt, now)
                ? "text-[11px] text-ink-secondary"
                : "text-sm font-semibold text-ink"
            }
          >
            {provider ? "Try again later." : resumeAfterText(quota.resumeAt, now)}
          </div>
          <div className="pt-1 text-[11px] text-ink-secondary">
            {stillWaitingLine(left, send.kind)}
          </div>
        </div>
        {progress}
        {problems}
        <div className="flex items-center justify-center gap-3 pt-1">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={start} disabled={!ready}>
            Resume
          </Button>
        </div>
      </div>
    );
  } else {
    let note: React.ReactNode = null;
    if (phase === "running" && wait?.reason === "provider_busy") {
      note = (
        <div role="status" className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs">
          <div className="font-semibold text-plum">{WAITING_TITLE}</div>
          <div className="mt-0.5 text-ink-secondary">{WAITING_BODY}</div>
        </div>
      );
    } else if (phase === "gave_up") {
      note = (
        <div role="status" className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs">
          <div className="font-semibold text-plum">The email service is busy</div>
          <div className="mt-0.5 text-ink-secondary">
            Nothing is lost. Try again in a few minutes.
          </div>
        </div>
      );
    } else if (phase === "busy") {
      note = (
        <p
          role="status"
          className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs text-ink-secondary"
        >
          This send is still held by another batch or a wait. Nothing is lost; press Retry in a few
          minutes.
        </p>
      );
    } else if (phase === "running" && wait?.reason === "busy") {
      note = (
        <p
          role="status"
          className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs text-ink-secondary"
        >
          Waiting for the send to be free. This page carries on by itself.
        </p>
      );
    } else if (phase === "cutoff") {
      note = (
        <p
          role="alert"
          className="rounded-card border border-error-border bg-error-bg p-3.5 text-xs text-error"
        >
          {CUTOFF_STOPPED}
        </p>
      );
    } else if (phase === "email_setup") {
      note = (
        <p
          role="alert"
          className="rounded-card border border-error-border bg-error-bg p-3.5 text-xs text-error"
        >
          {SETUP_BODY}
        </p>
      );
    } else if (phase === "error") {
      note = (
        <p
          role="alert"
          className="rounded-card border border-error-border bg-error-bg p-3.5 text-xs text-error"
        >
          {errorText ?? "The send stopped moving."} Nothing was lost; press Retry to carry on.
        </p>
      );
    } else if (phase === "hidden") {
      note = (
        <p
          role="status"
          className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs text-ink-secondary"
        >
          Sending paused while this page was in the background. Press Resume to carry on.
        </p>
      );
    } else if (phase === "paused") {
      note = (
        <p
          role="status"
          className="rounded-card border border-border bg-lilac/60 p-3.5 text-xs text-ink-secondary"
        >
          Paused. {left === 1 ? "1 guest is" : `${left} guests are`} still waiting.
        </p>
      );
    }
    body = (
      <div className="space-y-6">
        {heading(
          <>
            Sending <span className="italic">{noun}</span>
          </>,
          "Keep this page open. If you close it, you can resume from here.",
          spinner,
        )}
        {progress}
        {note}
        {problems}
        <div className="flex justify-center gap-3 pt-1">
          {running ? (
            <Button variant="secondary" onClick={pause} disabled={phase === "pausing"}>
              {phase === "pausing" ? "Pausing…" : "Pause"}
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              {/* Nothing to retry until the cut-off is changed on the page behind. */}
              {phase !== "cutoff" && (
                <Button onClick={start}>
                  {phase === "paused" || phase === "hidden" ? "Resume" : "Retry"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <Modal label={`Sending ${noun}`} onClose={() => !running && onClose()}>
      {body}
    </Modal>
  );
}
