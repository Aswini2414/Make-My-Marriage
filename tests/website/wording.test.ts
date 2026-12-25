import { afterEach, describe, expect, it, vi } from "vitest";
import { countdownText } from "@/modules/website/countdown";
import {
  containsScript,
  LANGUAGE_CODES,
  LANGUAGES,
  languageFor,
  mostlyScript,
  storedLanguage,
} from "@/modules/website/languages";
import { resolveSymbol, SYMBOLS, symbolsFor } from "@/modules/website/symbols";
import { THEME_LIST, THEME_LOOKS } from "@/modules/website/themes";
import { updateWebsiteSchema } from "@/modules/website/schema";
import { cleanText, wordingField } from "@/modules/website/wording";

afterEach(() => vi.unstubAllEnvs());

describe("the language table", () => {
  it("has the thirteen languages, each with every field", () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual([...LANGUAGE_CODES]);
    expect(LANGUAGES).toHaveLength(13);
    for (const l of LANGUAGES) {
      expect(l.english).toBeTruthy();
      expect(l.native).toBeTruthy();
      expect(l.family).toMatch(/^Noto /);
      expect(["ltr", "rtl"]).toContain(l.dir);
      // Its own example names are in its own script.
      expect(l.script.test(l.example)).toBe(true);
      expect(l.script.test(l.native)).toBe(true);
    }
    expect(LANGUAGES.filter((l) => l.dir === "rtl").map((l) => l.code)).toEqual(["ur"]);
  });

  it("treats an unknown code as a bug in tests and as 'none' (logged) in production", () => {
    expect(languageFor(null)).toBeNull();
    expect(languageFor("te")?.english).toBe("Telugu");
    expect(() => languageFor("xx")).toThrow(/Unknown language/);
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(languageFor("xx")).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("xx"));
    log.mockRestore();
  });

  it("reads an unknown stored value as none without throwing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(storedLanguage("ta")).toBe("ta");
    expect(storedLanguage("zz")).toBeNull();
    expect(storedLanguage(undefined)).toBeNull();
    warn.mockRestore();
  });

  it("detects the script; digits, spaces, & and - are allowed in any", () => {
    const te = languageFor("te")!;
    expect(containsScript("రాధ", te)).toBe(true);
    expect(containsScript("Radha", te)).toBe(false);
    expect(mostlyScript("రాధ & కృష్ణ", te)).toBe(true);
    expect(mostlyScript("రాధ 2 - కృష్ణ", te)).toBe(true);
    expect(mostlyScript("Radha & Krishna", te)).toBe(false);
    expect(mostlyScript("12 & -", te)).toBe(true);
    expect(mostlyScript("رادھا & کرشن", languageFor("ur")!)).toBe(true);
    expect(mostlyScript("राधा & कृष्ण", languageFor("mr")!)).toBe(true);
  });
});

describe("wording text rules", () => {
  const line = wordingField(80);
  const parse = (v: string) => line.safeParse(v);

  it("trims, collapses whitespace and strips control and bidi-override characters", () => {
    expect(cleanText("  With\u202E  the\tblessings\n of\u0007 elders  ")).toBe(
      "With the blessings of elders",
    );
    for (const ch of [
      "\u202A",
      "\u202B",
      "\u202C",
      "\u202D",
      "\u202E",
      "\u2066",
      "\u2069",
      "\u200E",
      "\u200F",
      "\u061C",
    ]) {
      expect(cleanText(`a${ch}b`)).toBe("ab");
    }
    expect(parse("  Hello   world ")).toMatchObject({ success: true, data: "Hello world" });
  });

  it("allows an empty text, which clears the field", () => {
    expect(parse("   ")).toMatchObject({ success: true, data: "" });
  });

  it("limits the length in characters people see", () => {
    expect(parse("a".repeat(80)).success).toBe(true);
    const long = parse("a".repeat(81));
    expect(long.success).toBe(false);
    expect(long.error?.issues[0]?.message).toBe("Use at most 80 characters.");
    // Telugu letters with marks: counted by code point, 60 of them fit in the 60 limit.
    expect(wordingField(60).safeParse("ర".repeat(60)).success).toBe(true);
    expect(wordingField(60).safeParse("ర".repeat(61)).success).toBe(false);
  });

  it("rejects HTML and web addresses", () => {
    for (const bad of ["<b>hi</b>", "a > b", "<script>alert(1)</script>"]) {
      expect(parse(bad).error?.issues[0]?.message).toBe("Use plain text: no HTML.");
    }
    for (const bad of [
      "see https://example.com",
      "go to www.example.in",
      "shaadi.com",
      "pay at upi.me/x",
      "http://x",
    ]) {
      expect(parse(bad).error?.issues[0]?.message).toBe("Use plain text: no web addresses.");
    }
    expect(parse("Hyderabad, 14.5 acres - Mr. and Mrs. Rao").success).toBe(true);
    // Titles typed without a space are not web addresses.
    expect(parse("Mr.Me & Mrs.Co families").success).toBe(true);
  });
});

describe("the settings schema for the new fields", () => {
  const ok = (v: unknown) => updateWebsiteSchema.safeParse(v);

  it("accepts the six fields, alone or together", () => {
    expect(
      ok({
        blessingLine: "With love",
        hostsLine: "Together with their families",
        secondaryLanguage: "ur",
        secondaryNames: "رادھا & کرشن",
        symbol: "ganesha",
        showCountdown: false,
      }).success,
    ).toBe(true);
    expect(ok({ secondaryLanguage: null, symbol: null }).success).toBe(true);
  });

  it("rejects unknown languages and symbols and an empty body", () => {
    expect(ok({ secondaryLanguage: "xx" }).success).toBe(false);
    expect(ok({ symbol: "star" }).success).toBe(false);
    expect(ok({ showCountdown: "yes" }).success).toBe(false);
    expect(ok({}).success).toBe(false);
  });
});

describe("symbols", () => {
  it("lists none, kalash, lotus, om, ganesha, cross, rings, dove, leaf", () => {
    expect([...SYMBOLS]).toEqual([
      "none",
      "kalash",
      "lotus",
      "om",
      "ganesha",
      "cross",
      "rings",
      "dove",
      "leaf",
    ]);
  });

  it("starts each theme with its own symbol: Ganesha on five, none on three, a cross on Grace", () => {
    const own = Object.fromEntries(
      THEME_LIST.map(({ id, look }) => [id, resolveSymbol(null, look)]),
    );
    expect(own).toEqual({
      kalyanam: "ganesha",
      jasmine: "ganesha",
      gopuram: "ganesha",
      mayuri: "ganesha",
      pushpa: "ganesha",
      studio: null,
      blush: null,
      linen: null,
      grace: "cross",
    });
  });

  it("'none' hides the symbol, a choice replaces the default, and a chosen one is kept", () => {
    expect(resolveSymbol("none", THEME_LOOKS.kalyanam)).toBeNull();
    expect(resolveSymbol("lotus", THEME_LOOKS.kalyanam)).toBe("lotus");
    expect(resolveSymbol("ganesha", THEME_LOOKS.studio)).toBe("ganesha");
  });

  it("never draws Ganesha on Grace, and its picker leaves Ganesha out", () => {
    expect(resolveSymbol("ganesha", THEME_LOOKS.grace)).toBe("cross");
    expect(symbolsFor(THEME_LOOKS.grace)).not.toContain("ganesha");
    expect(symbolsFor(THEME_LOOKS.kalyanam)).toContain("ganesha");
    expect(symbolsFor(THEME_LOOKS.studio)).toContain("ganesha");
  });
});

describe("countdown", () => {
  const events = ["2027-02-13", "2027-02-14"];
  it("counts the days to the first event", () => {
    expect(countdownText("2026-11-19", "2027-02-14", events)).toBe("86 days to go");
  });
  it("says 1 day to go the day before", () => {
    expect(countdownText("2027-02-12", "2027-02-14", events)).toBe("1 day to go");
  });
  it("says Today on an event day, and between events counts to the next one", () => {
    expect(countdownText("2027-02-13", "2027-02-14", events)).toBe("Today");
    expect(countdownText("2027-02-14", "2027-02-14", events)).toBe("Today");
    expect(countdownText("2027-02-13", "2027-02-20", ["2027-02-13", "2027-02-20"])).toBe("Today");
    expect(countdownText("2027-02-15", "2027-02-20", ["2027-02-13", "2027-02-20"])).toBe(
      "5 days to go",
    );
  });
  it("hides after the last event, and uses the wedding date with no events", () => {
    expect(countdownText("2027-02-15", "2027-02-14", events)).toBeNull();
    expect(countdownText("2027-02-10", "2027-02-14", [])).toBe("4 days to go");
    expect(countdownText("2027-02-15", "2027-02-14", [])).toBeNull();
  });
  it("counts across a month and a leap day", () => {
    expect(countdownText("2028-02-27", "2028-03-01", [])).toBe("3 days to go");
  });
});
