# Script fonts for the wedding website's second line of names

Noto Sans (Telugu, Tamil, Kannada, Malayalam, Devanagari, Gujarati, Bengali, Oriya, Gurmukhi) and Noto Naskh Arabic, as woff2 files from the fontsource packages (`@fontsource/noto-sans-*`, `@fontsource/noto-naskh-arabic`) on jsDelivr. Licence: SIL Open Font License 1.1. `assets/fonts/playfair-display-*.woff2` and `great-vibes-400.woff2` come from the same source under the same licence.

Which language uses which file is in `modules/website/languages.ts`; `components/site/scriptFonts.ts` loads them (only the chosen language's file is ever requested).
