import type { ExpenseCategory, PaymentMode } from "./schema";

// The shapes the Money routes answer with. Browser-safe, so the Money page and the server
// cannot drift apart.

export type ExpenseItem = {
  id: string;
  amountPaise: number;
  date: string;
  category: ExpenseCategory;
  description?: string;
  eventId?: string;
  eventName?: string;
  vendorId?: string;
  /** The vendor's current name while it exists; the name it had when it was deleted after that. */
  vendorName?: string;
  paidBy: string;
  mode: PaymentMode;
  note?: string;
  hasReceipt: boolean;
  receiptFileId?: string;
  /** For display only. */
  receiptFileName?: string;
  receiptUploadedAt?: string;
  createdBy: { id: string; name: string };
};

export type ExpenseList = {
  items: ExpenseItem[];
  nextCursor?: string;
  /** The sum for the current filters, not only this page. */
  totalPaise: number;
  /** How many expenses match the current filters, not only on this page. */
  count: number;
};

export type ExpenseSummary = {
  totalPaise: number;
  /** How many expenses there are. */
  count: number;
  /** The newest expense date (YYYY-MM-DD), or null when there are none. */
  lastDate: string | null;
  byCategory: { category: ExpenseCategory; totalPaise: number }[];
  /** Expenses with no event are one line with `eventId: null`. */
  byEvent: { eventId: string | null; name: string; totalPaise: number }[];
  byPaidBy: { paidBy: string; totalPaise: number }[];
};

export type GiftItem = {
  id: string;
  giverName: string;
  guestId?: string;
  cashPaise?: number;
  itemDescription?: string;
  eventId?: string;
  eventName?: string;
  returnGift?: string;
  returnGiftDone: boolean;
  note?: string;
  createdAt: string;
};

export type GiftList = {
  items: GiftItem[];
  nextCursor?: string;
  /** The cash for the current filters, not only this page. */
  totalCashPaise: number;
  /** How many gifts match the current filters, not only this page. */
  count: number;
};

export type GiftSummary = {
  totalCashPaise: number;
  giftCount: number;
  /** Gifts with an item described. */
  itemCount: number;
  /** Gifts with a return gift written down and handed over. */
  returnGiftsDone: number;
  /** Gifts with a return gift written down and not yet handed over. */
  returnGiftsPending: number;
};
