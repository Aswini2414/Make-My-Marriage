// Spreadsheet safety. No server-only imports: pure text handling.
//
// Excel, Sheets and LibreOffice treat a cell that starts with =, +, - or @ as a formula, and a
// leading tab or carriage return can hide one. Guest data comes from people and files we don't
// control, so it is stored exactly as given and NEVER evaluated, and every EXPORT (guest
// export, Money exports) must pass text cells through `safeCell` first.

const FORMULA_START = /^[=+\-@\t\r]/;

// Characters an XML file (and so an .xlsx) cannot hold: one of them makes the whole workbook
// unreadable. Tab, line feed and carriage return are allowed.
const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu;

/** Text that is safe to write into a CSV or XLSX cell: a leading ' stops it running as a formula. */
export function safeCell(value: string): string {
  // Removed first, so that what is left is what gets checked for a formula.
  const clean = value.replace(NOT_IN_XML, "");
  return FORMULA_START.test(clean) ? `'${clean}` : clean;
}

/**
 * `safeCell` for an .xlsx cell. The format reads "_x0041_" as the character with that code, so
 * text that merely looks like one has its underscore written the long way and comes back as typed.
 */
export function xlsxCell(value: string): string {
  return safeCell(value).replace(/_x(?=[0-9A-Fa-f]{4}_)/g, "_x005F_x");
}
