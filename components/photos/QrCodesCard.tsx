import type { QrCodeItem } from "@/modules/photos/types";
import { type Couple, QrRow } from "./QrRow";

/** "QR codes": the whole-wedding code first, then one per event. */
export function QrCodesCard({
  items,
  couple,
  pending,
  onToggle,
}: {
  items: QrCodeItem[];
  couple: Couple;
  pending: ReadonlySet<string>;
  onToggle: (item: QrCodeItem, next: boolean) => void;
}) {
  return (
    <ul className="divide-y divide-border" aria-label="QR codes">
      {items.map((item) => (
        <QrRow
          key={item.id}
          item={item}
          couple={couple}
          pending={pending.has(item.id)}
          onToggle={(next) => onToggle(item, next)}
        />
      ))}
    </ul>
  );
}
