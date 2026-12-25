import type { ThemeLook } from "@/modules/website/themes";
import {
  DiyaDivider,
  JewelDivider,
  KolamBorder,
  OliveBorder,
  OliveDivider,
  PeacockBorder,
  WatercolourGarland,
} from "./Decor";
import { Garland, LotusDivider } from "./Ornaments";

// Maps a theme's ornament ids (modules/website/themes.ts) to the drawings. The layouts read the
// ids from the tokens and never name a theme.

/** The strip across the top of the hero. */
export function TopOrnament({ look }: { look: ThemeLook }) {
  switch (look.ornaments?.top) {
    case "kolam":
      return <KolamBorder />;
    case "peacock":
      return <PeacockBorder />;
    case "watercolour":
      return <WatercolourGarland />;
    case "olive":
      return <OliveBorder />;
    case "garland-jasmine":
      return <Garland kind="jasmine" />;
    case "garland-marigold":
      return <Garland kind="marigold" />;
    default:
      return <Garland kind={look.garland ?? "marigold"} />;
  }
}

/** The ornament between sections. */
export function SectionDivider({ look }: { look: ThemeLook }) {
  switch (look.ornaments?.divider) {
    case "diya":
      return <DiyaDivider />;
    case "jewel":
      return <JewelDivider />;
    case "olive":
      return <OliveDivider />;
    case "garland":
      return <WatercolourGarland className="h-12 opacity-80" />;
    default:
      return <LotusDivider />;
  }
}
