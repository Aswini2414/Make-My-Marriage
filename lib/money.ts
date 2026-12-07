// Money is stored and sent as whole paise. ₹80,000 is 8000000.
// These helpers are the only place rupees and paise are converted.

const rupeeFormat = (digits: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  });
const wholeRupees = rupeeFormat(0);
const withPaise = rupeeFormat(2);

/** The largest single amount we accept: ₹100 crore. */
export const MAX_AMOUNT_PAISE = 100_000_000_000;

/** Paise as a number of rupees, for a spreadsheet cell. Never use it for adding up. */
export const paiseToRupees = (paise: number): number => paise / 100;

/** 8000000 → "₹80,000"; 4550 → "₹45.50". Paise are shown, always as two digits, only when not zero. */
export function formatPaise(paise: number): string {
  return (paise % 100 === 0 ? wholeRupees : withPaise).format(paise / 100);
}

/**
 * "80,000" or "80000.50" or 80000 → paise as an integer, without floating-point
 * rounding errors. Returns null for anything that isn't a valid amount.
 */
export function rupeesToPaise(input: string | number): number | null {
  const text = String(input).replace(/[₹,\s]/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const paise = whole * 100 + fraction;
  return Number.isSafeInteger(paise) ? paise : null;
}
