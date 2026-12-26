import { Deco, Drift, petal, spreadDrift } from "../../art/kit";
import { BellString, FlowerStrand, KolamBand, Lamp, RuleMark } from "../../art/parts";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Gopuram: a south-Indian temple gateway in maroon and antique gold. The gopuram crown over the
// symbol (drawn with it), a kolam border across the top and bottom, hanging bells, brass lamps and
// garlands at the sides, an amber glow in the hero.

const amber = (i: number) => petal(i % 2 ? "var(--site-deco-c)" : "var(--site-deco-b)");

const art: ThemeArt = {
  backdrop: (
    <>
      <Deco className="inset-x-0 top-0 h-5 opacity-80">
        <KolamBand id="g-kolam-top" />
      </Deco>
      <Deco className="inset-x-0 bottom-0 h-5 opacity-80">
        <KolamBand id="g-kolam-bottom" />
      </Deco>
    </>
  ),
  sides: (
    <>
      <Deco hideOnPhone className="top-24 bottom-24 left-3 w-8">
        <FlowerStrand id="g-strand-l" />
      </Deco>
      <Deco hideOnPhone className="top-24 right-3 bottom-24 w-8">
        <FlowerStrand id="g-strand-r" />
      </Deco>
    </>
  ),
  drift: <Drift items={spreadDrift(8, amber, 16)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <BellString id="g-bells" />
    </Deco>
  ),
  panelBottom: (
    <>
      <Deco hideOnPhone className="bottom-4 left-5">
        <Lamp />
      </Deco>
      <Deco hideOnPhone className="right-5 bottom-4">
        <Lamp />
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="gopuram" className="w-full" />,
  divider: <RuleMark />,
  footer: <RuleMark />,
};

export default art;
