import "server-only";

// The Money module's services, in one place for the routes. The code itself is split by what it
// handles, because expenses, gifts and the Excel files are each long: expenses.ts, gifts.ts,
// export.ts, with the shared links and cursors in links.ts. What other modules call when an event,
// a guest or a wedding goes away lives in dependents.ts.

export {
  createExpense,
  deleteExpense,
  expenseSummary,
  getExpense,
  listExpenses,
  listPayers,
  updateExpense,
} from "./expenses";
export { exportExpenses, exportGifts, xlsxResponse } from "./export";
export { createGift, deleteGift, getGift, giftSummary, listGifts, updateGift } from "./gifts";
