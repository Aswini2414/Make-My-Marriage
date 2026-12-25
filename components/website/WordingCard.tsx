"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { SymbolGlyph } from "@/components/site/art/Symbols";
import { FormBanner } from "@/components/form/FormBanner";
import { Select } from "@/components/form/Select";
import { TextField } from "@/components/form/TextField";
import { useToast } from "@/components/ui/Toast";
import { patchJson } from "@/lib/api-client";
import {
  LANGUAGES,
  languageFor,
  mostlyScript,
  type LanguageCode,
} from "@/modules/website/languages";
import { SYMBOL_LABELS, symbolsFor, type Symbol_ } from "@/modules/website/symbols";
import { lookFor } from "@/modules/website/themes";
import {
  cleanText,
  hasHtml,
  hasWebAddress,
  textLength,
  WORDING_MAX,
} from "@/modules/website/wording";
import type { Theme } from "@/modules/weddings/schema";
import { Card } from "./Card";
import type { Website } from "./types";

type Props = {
  website: Website;
  /** The theme chosen on the page (saved or not): the symbols offered follow it. */
  theme: Theme;
  onSaved: (website: Website) => void;
  onDirty: (dirty: boolean) => void;
};

type Fields = "blessingLine" | "hostsLine" | "secondaryNames" | "secondaryLanguage" | "symbol";

/** The wording a guest reads on the site, one text at a time, checked as the rules say. */
function problemWith(value: string, max: number): string | undefined {
  const text = cleanText(value);
  if (textLength(text) > max) return `Use at most ${max} characters.`;
  if (hasHtml(text)) return "Use plain text: no HTML.";
  if (hasWebAddress(text)) return "Use plain text: no web addresses.";
  return undefined;
}

const THEME_OWN = "";

/** Wording and symbol: optional lines, names in a regional language, a symbol, the countdown. */
export function WordingCard({ website, theme, onSaved, onDirty }: Props) {
  const toast = useToast();
  const [language, setLanguage] = useState<LanguageCode | "">(website.secondaryLanguage ?? "");
  const [names, setNames] = useState(website.secondaryNames);
  const [blessing, setBlessing] = useState(website.blessingLine);
  const [hosts, setHosts] = useState(website.hostsLine);
  const [symbol, setSymbol] = useState<Symbol_ | typeof THEME_OWN>(website.symbol ?? THEME_OWN);
  const [countdown, setCountdown] = useState(website.showCountdown);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [server, setServer] = useState<Partial<Record<Fields, string>>>({});

  const look = lookFor(theme);
  const symbols = symbolsFor(look);
  const chosen = language ? languageFor(language) : null;
  // A symbol this theme never draws (Ganesha on Grace) shows as "Theme's own": that is what guests
  // see. The saved choice is left alone, so switching back to another theme brings it back.
  const shownSymbol = symbol && !symbols.includes(symbol) ? THEME_OWN : symbol;

  const changed =
    (language || null) !== website.secondaryLanguage ||
    cleanText(names) !== website.secondaryNames ||
    cleanText(blessing) !== website.blessingLine ||
    cleanText(hosts) !== website.hostsLine ||
    (symbol || null) !== website.symbol ||
    countdown !== website.showCountdown;
  useEffect(() => {
    onDirty(changed);
    // The unsaved-changes guard must not outlive the card.
    return () => onDirty(false);
  }, [changed, onDirty]);

  const problems = useMemo(
    () => ({
      blessingLine: problemWith(blessing, WORDING_MAX.blessingLine),
      hostsLine: problemWith(hosts, WORDING_MAX.hostsLine),
      secondaryNames: problemWith(names, WORDING_MAX.secondaryNames),
    }),
    [blessing, hosts, names],
  );
  const hasProblem = Object.values(problems).some(Boolean);
  const wrongScript = !!chosen && cleanText(names) !== "" && !mostlyScript(names, chosen);

  async function save() {
    if (saving || hasProblem) return;
    setSaving(true);
    setError(undefined);
    setServer({});
    const res = await patchJson<{ website: Website }>("/api/wedding/website", {
      blessingLine: cleanText(blessing),
      hostsLine: cleanText(hosts),
      secondaryLanguage: language || null,
      secondaryNames: language ? cleanText(names) : "",
      symbol: symbol || null,
      showCountdown: countdown,
    });
    setSaving(false);
    if (!res.ok) {
      const fields = (res.error.fields ?? {}) as Partial<Record<Fields, string>>;
      setServer(fields);
      if (!Object.keys(fields).length) setError(res.error.message);
      return;
    }
    const next = res.data.website;
    setLanguage(next.secondaryLanguage ?? "");
    setNames(next.secondaryNames);
    setBlessing(next.blessingLine);
    setHosts(next.hostsLine);
    setSymbol(next.symbol ?? THEME_OWN);
    setCountdown(next.showCountdown);
    onSaved(next);
    toast("Wording saved");
  }

  return (
    <Card id="wording" title="Wording and symbol">
      <p className="mb-5 text-sm text-ink-secondary">
        Everything on this page is visible to anyone with your link.
      </p>
      <div className="space-y-5">
        <Select
          id="wording-language"
          label="Names in another language"
          optional
          value={language}
          placeholder="None"
          options={LANGUAGES.map((l) => ({ value: l.code, label: `${l.native} · ${l.english}` }))}
          error={server.secondaryLanguage}
          onChange={(e) => {
            const next = e.target.value as LanguageCode | "";
            setLanguage(next);
            if (!next) setNames("");
          }}
        />
        <TextField
          id="wording-names"
          label="Your names in that language"
          optional
          value={names}
          disabled={!chosen}
          placeholder={chosen?.example}
          lang={chosen?.code}
          dir={chosen?.dir}
          autoComplete="off"
          hint={
            chosen
              ? "Type the names in this language using your phone or computer keyboard for it."
              : "Choose a language first"
          }
          error={problems.secondaryNames ?? server.secondaryNames}
          onChange={(e) => setNames(e.target.value)}
        />
        {wrongScript && (
          <p role="status" className="-mt-3 text-xs text-ink-secondary">
            These names don’t look like {chosen!.english}. You can still save them.
          </p>
        )}
        <TextField
          id="wording-blessing"
          label="A line of blessing"
          optional
          value={blessing}
          placeholder="With the blessings of our elders"
          autoComplete="off"
          error={problems.blessingLine ?? server.blessingLine}
          onChange={(e) => setBlessing(e.target.value)}
        />
        <TextField
          id="wording-hosts"
          label="Hosted by"
          optional
          value={hosts}
          placeholder="Together with their families"
          autoComplete="off"
          error={problems.hostsLine ?? server.hostsLine}
          onChange={(e) => setHosts(e.target.value)}
        />

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Symbol above your names</legend>
          <div
            role="radiogroup"
            aria-label="Symbol"
            className="grid grid-cols-3 gap-2 sm:grid-cols-5"
          >
            {[THEME_OWN as Symbol_ | typeof THEME_OWN, ...symbols].map((s) => {
              const selected = s === shownSymbol;
              return (
                <label
                  key={s || "own"}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-input px-2 py-2.5 text-xs has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-plum ${
                    selected
                      ? "border-2 border-plum bg-lilac/40"
                      : "border border-border bg-surface hover:border-mauve"
                  }`}
                >
                  <input
                    type="radio"
                    name="symbol"
                    value={s}
                    checked={selected}
                    onChange={() => setSymbol(s)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center text-plum"
                  >
                    {s && s !== "none" ? (
                      <SymbolGlyph symbol={s} className="h-full w-full" />
                    ) : (
                      <span className="text-lg text-ink-secondary">{s === "none" ? "–" : "★"}</span>
                    )}
                  </span>
                  <span className="text-center text-ink">
                    {s === THEME_OWN ? "Theme’s own" : SYMBOL_LABELS[s]}
                  </span>
                </label>
              );
            })}
          </div>
          {server.symbol && <p className="mt-2 text-xs text-error">{server.symbol}</p>}
        </fieldset>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p id="countdown-label" className="text-sm text-ink">
              Show a countdown
            </p>
            <p id="countdown-help" className="mt-0.5 text-xs text-ink-secondary">
              “N days to go” under the date, until your last event.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={countdown}
            aria-labelledby="countdown-label"
            aria-describedby="countdown-help"
            onClick={() => setCountdown((v) => !v)}
            className={`flex h-7 w-12 shrink-0 items-center rounded-full border border-border p-1 transition-colors ${
              countdown ? "justify-end bg-plum" : "justify-start bg-lilac"
            }`}
          >
            <span className={`size-5 rounded-full ${countdown ? "bg-ivory" : "bg-mauve"}`} />
          </button>
        </div>
      </div>

      {error && <FormBanner className="mt-4">{error}</FormBanner>}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          className="h-11 px-6"
          disabled={!changed || saving || hasProblem}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save wording"}
        </Button>
        {!changed && <p className="text-sm text-ink-secondary">Saved.</p>}
      </div>
    </Card>
  );
}
