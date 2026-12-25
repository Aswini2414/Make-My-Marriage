import localFont from "next/font/local";

// The wedding website's heading fonts. Not preloaded: a browser fetches a face only when text on
// the page uses it, so a visitor downloads the active theme's font and no other. Body text is
// Inter, from the root layout.

export const cormorant = localFont({
  variable: "--font-cormorant",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/cormorant-garamond-variable.woff2",
      weight: "300 700",
      style: "normal",
    },
    {
      path: "../../assets/fonts/cormorant-garamond-italic-variable.woff2",
      weight: "300 700",
      style: "italic",
    },
  ],
});

export const newsreader = localFont({
  variable: "--font-newsreader",
  display: "swap",
  preload: false,
  src: [
    { path: "../../assets/fonts/newsreader-variable.woff2", weight: "300 600", style: "normal" },
    {
      path: "../../assets/fonts/newsreader-italic-variable.woff2",
      weight: "300 600",
      style: "italic",
    },
  ],
});

export const playfair = localFont({
  variable: "--font-playfair",
  display: "swap",
  preload: false,
  src: [
    {
      path: "../../assets/fonts/playfair-display-variable.woff2",
      weight: "400 900",
      style: "normal",
    },
    {
      path: "../../assets/fonts/playfair-display-italic-variable.woff2",
      weight: "400 900",
      style: "italic",
    },
  ],
});

export const greatVibes = localFont({
  variable: "--font-great-vibes",
  display: "swap",
  preload: false,
  src: [{ path: "../../assets/fonts/great-vibes-400.woff2", weight: "400", style: "normal" }],
});
