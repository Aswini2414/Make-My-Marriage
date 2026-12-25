import type { CSSProperties, ReactNode } from "react";
import { countdownText } from "@/modules/website/countdown";
import { containsScript, languageFor, type Language } from "@/modules/website/languages";
import type { PublicWebsite } from "@/modules/website/public";
import { resolveSymbol, type Symbol_ } from "@/modules/website/symbols";
import type { ThemeLook } from "@/modules/website/themes";
import { GopuramCrown } from "./art/Decor";
import { SymbolMark } from "./art/Symbols";
import { SCRIPT_FONTS } from "./scriptFonts";

// The couple's optional wording and symbol on the public site. Everything here renders nothing
// when it is empty: no sample text ever reaches a guest.

export type Wording = {
  language: Language | null;
  symbol: Exclude<Symbol_, "none"> | null;
  blessing: string;
  hosts: string;
  names: string;
  countdown: string | null;
  /** The class that makes the chosen script's font available (empty with no language). */
  fontClass: string;
};

export function resolveWording(site: PublicWebsite, look: ThemeLook, today: string): Wording {
  const w = site.wedding;
  const language = languageFor(w.secondaryLanguage);
  return {
    language,
    symbol: resolveSymbol(w.symbol, look),
    blessing: w.blessingLine,
    hosts: w.hostsLine,
    // The names mean nothing without their language.
    names: language ? w.secondaryNames : "",
    countdown: w.showCountdown
      ? countdownText(
          today,
          w.weddingDate,
          site.events.map((e) => e.date),
        )
      : null,
    fontClass: language ? SCRIPT_FONTS[language.fontKey].variable : "",
  };
}

/** lang, dir and font for a text that is written in the chosen script (others stay as they are). */
function scriptProps(text: string, language: Language | null) {
  if (!language || !containsScript(text, language)) return {};
  return {
    lang: language.code,
    dir: language.dir,
    style: {
      fontFamily: `var(--font-script-${language.fontKey}), system-ui, sans-serif`,
    } as CSSProperties,
  };
}

/** The symbol (and Gopuram's temple crown above it) over the names. */
export function SymbolSlot({
  wording,
  look,
  crown: withCrown = true,
}: {
  wording: Wording;
  look: ThemeLook;
  /** False where the hero already draws its own temple (the no-photo scene). */
  crown?: boolean;
}) {
  const gopuram = look.ornaments?.crown === "gopuram";
  const crown = withCrown && gopuram;
  if (!wording.symbol && !crown) return null;
  return (
    <div className="flex flex-col items-center">
      {crown && <GopuramCrown className="mb-3 h-12 w-auto sm:h-16" />}
      {wording.symbol && <SymbolMark symbol={wording.symbol} arch={!gopuram} />}
    </div>
  );
}

export function BlessingLine({
  wording,
  className = "",
}: {
  wording: Wording;
  className?: string;
}) {
  if (!wording.blessing) return null;
  return (
    <p
      {...scriptProps(wording.blessing, wording.language)}
      className={`max-w-md text-sm tracking-wide italic ${className}`}
    >
      {wording.blessing}
    </p>
  );
}

export function SecondaryNames({
  wording,
  className = "",
}: {
  wording: Wording;
  className?: string;
}) {
  if (!wording.names || !wording.language) return null;
  const { code, dir } = wording.language;
  return (
    <p
      lang={code}
      dir={dir}
      style={{
        fontFamily: `var(--font-script-${wording.language.fontKey}), system-ui, sans-serif`,
      }}
      className={`max-w-full text-2xl leading-snug [overflow-wrap:anywhere] sm:text-3xl ${className}`}
    >
      {wording.names}
    </p>
  );
}

export function HostsLine({ wording, className = "" }: { wording: Wording; className?: string }) {
  if (!wording.hosts) return null;
  return (
    <p
      {...scriptProps(wording.hosts, wording.language)}
      className={`max-w-md text-sm ${className}`}
    >
      {wording.hosts}
    </p>
  );
}

export function CountdownLine({
  wording,
  className = "",
}: {
  wording: Wording;
  className?: string;
}) {
  if (!wording.countdown) return null;
  return (
    <p data-countdown className={`text-sm font-medium tracking-wide ${className}`}>
      {wording.countdown}
    </p>
  );
}

/** Slots the layouts fill in the order: symbol, blessing, names, secondary names, hosts, date, countdown. */
export type HeroSlots = {
  symbol: ReactNode;
  blessing: ReactNode;
  mid: ReactNode;
  countdown: ReactNode;
};
