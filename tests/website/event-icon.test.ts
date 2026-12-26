import { describe, expect, it } from "vitest";
import { eventIconKey } from "@/modules/website/eventIcon";
import { monogramOf } from "@/modules/website/monogram";

describe("eventIconKey", () => {
  it.each([
    ["Haldi", "haldi"],
    ["PASUPU ceremony at home", "haldi"],
    ["Mehendi", "mehendi"],
    ["Mehndi night", "mehendi"],
    ["Sangeet", "sangeet"],
    ["Dandiya", "sangeet"],
    ["Wedding (Muhurtham)", "wedding"],
    ["Pellikuthuru / Pellikoduku", "wedding"],
    ["NIKAH", "wedding"],
    ["Reception", "reception"],
    ["Wedding reception", "reception"],
    ["Church service", "church"],
    ["Church wedding", "church"],
    ["Holy Mass", "church"],
  ])("%s -> %s", (name, kind) => {
    expect(eventIconKey(name)).toBe(kind);
  });

  it("prefers the specific ceremony over a general word", () => {
    expect(eventIconKey("Sangeet party")).toBe("sangeet");
    expect(eventIconKey("Haldi celebration")).toBe("haldi");
    expect(eventIconKey("Mehendi & dinner")).toBe("mehendi");
    expect(eventIconKey("Cocktail night")).toBe("sangeet");
    expect(eventIconKey("Cocktail party")).toBe("reception");
  });

  it("matches whole words only", () => {
    expect(eventIconKey("Bridal massage")).toBe("default");
    expect(eventIconKey("Massive bash")).toBe("default");
    expect(eventIconKey("Musician meet")).toBe("default");
    expect(eventIconKey("Mass")).toBe("church");
    expect(eventIconKey("Mangala Snanam")).toBe("haldi");
    expect(eventIconKey("Haldi-Mehendi")).toBe("haldi");
    expect(eventIconKey("Receptions")).toBe("reception");
  });

  it("uses the neutral icon when nothing matches, or the name is empty", () => {
    for (const name of ["Engagement", "Vratham / Pooja", "Lunch", "", "   "]) {
      expect(eventIconKey(name)).toBe("default");
    }
  });
});

describe("monogramOf", () => {
  it("takes the first letter of each name, upper case", () => {
    expect(monogramOf("Radha", "krishna")).toEqual(["R", "K"]);
    expect(monogramOf("  Dr. Meera", "Arjun")).toEqual(["D", "A"]);
  });

  it("hides when either name has no letter", () => {
    expect(monogramOf("Radha", "123")).toBeNull();
    expect(monogramOf("", "Krishna")).toBeNull();
    expect(monogramOf("***", "---")).toBeNull();
  });

  it("keeps a whole character in other scripts", () => {
    expect(monogramOf("రాధ", "कृष्ण")).toEqual(["రా", "कृ"]);
  });
});
