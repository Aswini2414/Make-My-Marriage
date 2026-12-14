"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/components/ui/Toast";
import { getJson, putJson } from "@/lib/api-client";
import { slug as slugRule } from "@/modules/weddings/schema";
import { ADMIN_ONLY, Card, Chip } from "./Card";
import type { Website } from "./types";

type Check =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "taken"; suggestion?: string }
  | { state: "invalid"; message: string }
  /** The check itself failed (busy, offline). Not about the address, so it can be tried again. */
  | { state: "error"; message: string };

export const INVALID_MESSAGE = "Use letters, numbers and hyphens only.";
const DEBOUNCE_MS = 400;

type Props = {
  website: Website;
  isAdmin: boolean;
  onChange: (website: Website) => void;
  onDirty: (dirty: boolean) => void;
};

/** What the address would be, checked on the page before asking the server. */
function localProblem(value: string): string | undefined {
  const parsed = slugRule.safeParse(value);
  if (parsed.success) return undefined;
  const issue = parsed.error.issues[0];
  // A wrong character or hyphen is the "letters, numbers and hyphens" message; length keeps its own.
  return issue?.code === "invalid_format" ? INVALID_MESSAGE : (issue?.message ?? INVALID_MESSAGE);
}

/** The website address: a fixed prefix and an editable ending, checked as the Admin types. */
export function AddressCard({ website, isAdmin, onChange, onDirty }: Props) {
  const toast = useToast();
  const prefix = website.url.slice(0, website.url.length - website.slug.length);
  const [value, setValue] = useState(website.slug);
  // The server's answer for one address; it counts only while the field still holds that address.
  const [attempt, setAttempt] = useState(0);
  const [remote, setRemote] = useState<{ slug: string; attempt: number; result: Check }>();
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const normal = value.trim().toLowerCase();
  const changed = normal !== website.slug;

  useEffect(() => onDirty(changed), [changed, onDirty]);

  const problem = changed ? localProblem(normal) : undefined;
  const check: Check = !changed
    ? { state: "idle" }
    : problem
      ? { state: "invalid", message: problem }
      : remote?.slug === normal && remote.attempt === attempt
        ? remote.result
        : { state: "checking" };

  useEffect(() => {
    if (!changed || localProblem(normal)) return;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await getJson<{ available: boolean; suggestion?: string }>(
        `/api/wedding/slug-available?slug=${encodeURIComponent(normal)}`,
      );
      if (!live) return;
      let result: Check;
      if (!res.ok) {
        // A reserved word is the address's fault; anything else is the check's.
        result =
          res.error.code === "SLUG_RESERVED" || res.error.code === "VALIDATION_FAILED"
            ? { state: "invalid", message: res.error.message }
            : {
                state: "error",
                message:
                  res.error.code === "RATE_LIMITED"
                    ? "You’re checking addresses very quickly. Wait a moment, then check again."
                    : res.error.message,
              };
      } else {
        result = res.data.available
          ? { state: "available" }
          : { state: "taken", suggestion: res.data.suggestion };
      }
      setRemote({ slug: normal, attempt, result });
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [normal, changed, attempt]);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    const res = await putJson<{ website: Website }>("/api/wedding/website/slug", { slug: normal });
    setSaving(false);
    setConfirming(false);
    if (!res.ok) {
      if (res.error.code === "SLUG_TAKEN") {
        return setRemote({ slug: normal, attempt, result: { state: "taken" } });
      }
      return setError(res.error.message);
    }
    setValue(res.data.website.slug);
    onChange(res.data.website);
    toast("Address saved");
  }

  const canSave = isAdmin && changed && check.state === "available" && !saving;
  const bad = check.state === "taken" || check.state === "invalid" || check.state === "error";

  return (
    <Card id="address" title="Address">
      <label htmlFor="site-slug" className="sr-only">
        Website address
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div
          className={`flex h-12 min-w-0 flex-1 basis-64 items-center overflow-hidden rounded-input border bg-surface focus-within:ring-[3px] ${
            bad
              ? "border-error focus-within:ring-error/15"
              : "border-border focus-within:border-plum focus-within:ring-plum/12"
          }`}
        >
          <span className="flex h-full max-w-[60%] shrink-0 items-center truncate border-r border-border bg-ivory px-3 text-sm text-ink-secondary">
            {prefix}
          </span>
          <input
            id="site-slug"
            value={value}
            readOnly={!isAdmin}
            onChange={(e) => setValue(e.target.value.toLowerCase())}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={bad}
            aria-describedby="site-slug-help site-slug-status"
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-ink read-only:text-ink-body focus:outline-none"
          />
        </div>
        <div id="site-slug-status" aria-live="polite" className="min-h-7">
          {check.state === "checking" && <Chip tone="plain">Checking…</Chip>}
          {check.state === "available" && <Chip>Available</Chip>}
        </div>
      </div>

      <div aria-live="polite">
        {check.state === "taken" && (
          <p className="mt-3 rounded-input border border-error-border bg-error-bg px-3.5 py-2.5 text-[13px] text-error">
            That address is already taken.
            {check.suggestion && (
              <>
                {" "}
                Try{" "}
                <button
                  type="button"
                  onClick={() => setValue(check.suggestion!)}
                  className="font-medium underline underline-offset-2"
                >
                  {check.suggestion}
                </button>
                .
              </>
            )}
          </p>
        )}
        {check.state === "error" && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-input border border-error-border bg-error-bg px-3.5 py-2.5 text-[13px] text-error">
            {check.message}
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="font-medium underline underline-offset-2"
            >
              Check again
            </button>
          </p>
        )}
        {check.state === "invalid" && (
          <p className="mt-3 rounded-input border border-error-border bg-error-bg px-3.5 py-2.5 text-[13px] text-error">
            {check.message}
          </p>
        )}
      </div>

      <p id="site-slug-help" className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
        Letters, numbers and hyphens. Changing this breaks links you’ve already shared.
      </p>
      {error && <FormBanner className="mt-3">{error}</FormBanner>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {isAdmin ? (
          <Button
            className="h-11 px-6"
            disabled={!canSave}
            onClick={() => (website.published ? setConfirming(true) : void save())}
          >
            {saving ? "Saving…" : "Save address"}
          </Button>
        ) : (
          <p className="text-xs text-ink-secondary">{ADMIN_ONLY}</p>
        )}
      </div>

      {confirming && (
        <ConfirmModal
          title="Change your address?"
          keepLabel="Keep current address"
          confirmLabel="Save anyway"
          busy={saving}
          onKeep={() => setConfirming(false)}
          onConfirm={() => void save()}
        >
          Changing your address breaks links you’ve already shared. Save anyway?
        </ConfirmModal>
      )}
    </Card>
  );
}
