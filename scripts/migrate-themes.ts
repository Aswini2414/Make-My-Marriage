// npm run db:migrate-themes — sets every wedding that still holds an old theme name (classic,
// floral, modern, royal) to the default theme. Reads already show the default for those, so
// nothing breaks without it; this makes the stored value match. Safe to run again.
import { connectDb } from "@/lib/db";
import "@/lib/models";
import { Wedding } from "@/modules/weddings/model";
import { DEFAULT_THEME, THEMES } from "@/modules/weddings/schema";

async function main() {
  await connectDb();
  const result = await Wedding.collection.updateMany(
    { theme: { $nin: [...THEMES] } },
    { $set: { theme: DEFAULT_THEME } },
  );
  console.log(`Set ${result.modifiedCount} wedding(s) to the "${DEFAULT_THEME}" theme.`);
  process.exit(0);
}
void main();
