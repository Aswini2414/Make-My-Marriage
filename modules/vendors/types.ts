import type { ExpenseCategory, PaymentMode } from "@/modules/money/schema";
import type { VendorCategory, VendorStatus } from "./schema";

// The shapes the Vendors routes answer with. Browser-safe, so the pages and the server cannot
// drift apart.

export type VendorItem = {
  id: string;
  name: string;
  category: VendorCategory;
  city: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  mapsLink?: string;
  websiteLink?: string;
  status: VendorStatus;
  quotePaise?: number;
  quoteNote?: string;
  notes?: string;
  eventIds: string[];
  /** In the same order as `eventIds`. */
  eventNames: string[];
  /** True when THIS wedding has published the vendor's business details to the directory. */
  sharedWithCommunity: boolean;
  /** Set when the vendor is published, and when it was copied from the directory. */
  sharedVendorId?: string;
  /**
   * Only on a vendor this wedding shares: whether at least one other wedding also shares the same
   * directory entry. Just a yes or no, so the delete dialog knows if the entry would go too.
   */
  otherCouplesShare?: boolean;
  /** The total of expenses linked to this vendor. */
  paidPaise: number;
  /** The quote minus what is paid, never below 0. Only when there is a quote. */
  leftToPayPaise?: number;
};

export type VendorExpense = {
  id: string;
  date: string;
  amountPaise: number;
  category: ExpenseCategory;
  eventName?: string;
  note?: string;
  description?: string;
  paidBy: string;
  mode: PaymentMode;
};

export type VendorDetail = VendorItem & {
  /** The linked expenses, newest first (at most 100). */
  expenses: VendorExpense[];
  /** How many expenses are linked in all. */
  expenseCount: number;
};

export type StatusCounts = Record<VendorStatus, number>;

export type VendorList = {
  items: VendorItem[];
  /** How many vendors match the current filters. */
  count: number;
  /** Counts per status under the other filters, for the status chips. */
  statusCounts: StatusCounts;
};

export type VendorSummary = {
  vendorCount: number;
  bookedCount: number;
  /** The quotes of vendors that are not rejected. */
  totalQuotesPaise: number;
  /** Every expense that has a vendor. */
  totalPaidPaise: number;
};

export type VendorOptions = {
  cities: string[];
  categories: VendorCategory[];
};

/** A directory entry: business details only. */
export type SharedVendorItem = {
  id: string;
  name: string;
  category: VendorCategory;
  city: string;
  phone?: string;
  mapsLink?: string;
  websiteLink?: string;
  useCount: number;
  /** True when this wedding already has the vendor. */
  inMyList: boolean;
  /** This wedding's own copy of it, only when `inMyList` is true. */
  myVendorId?: string;
};

export type SharedVendorList = {
  items: SharedVendorItem[];
  nextCursor?: string;
};
