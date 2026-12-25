import localFont from "next/font/local";
import type { FontKey } from "@/modules/website/languages";

// One font per script, for the second line of names. Not preloaded, and a page applies only the
// class of the language the couple chose, so a visitor downloads that one file (nothing when no
// language is set). A system font shows until it arrives. Each call is spelled out because
// next/font reads its options at build time.

const telugu = localFont({
  variable: "--font-script-telugu",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-sans-telugu.woff2", weight: "400 700", style: "normal" },
  ],
});
const tamil = localFont({
  variable: "--font-script-tamil",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-sans-tamil.woff2", weight: "400 700", style: "normal" },
  ],
});
const kannada = localFont({
  variable: "--font-script-kannada",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-sans-kannada.woff2", weight: "400 700", style: "normal" },
  ],
});
const malayalam = localFont({
  variable: "--font-script-malayalam",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/noto/noto-sans-malayalam.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
});
const devanagari = localFont({
  variable: "--font-script-devanagari",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/noto/noto-sans-devanagari.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
});
const gujarati = localFont({
  variable: "--font-script-gujarati",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/noto/noto-sans-gujarati.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
});
const bengali = localFont({
  variable: "--font-script-bengali",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-sans-bengali.woff2", weight: "400 700", style: "normal" },
  ],
});
const oriya = localFont({
  variable: "--font-script-oriya",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-sans-oriya.woff2", weight: "400 700", style: "normal" },
  ],
});
const gurmukhi = localFont({
  variable: "--font-script-gurmukhi",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/noto/noto-sans-gurmukhi.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
});
const naskh = localFont({
  variable: "--font-script-naskh",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/noto/noto-naskh-arabic.woff2", weight: "400 700", style: "normal" },
  ],
});

export const SCRIPT_FONTS = {
  telugu,
  tamil,
  kannada,
  malayalam,
  devanagari,
  gujarati,
  bengali,
  oriya,
  gurmukhi,
  naskh,
} satisfies Record<FontKey, { variable: string }>;
