// npm run storage:cleanup — deletes abandoned uploads: pending files older than 1 hour, and
// files whose earlier delete failed. Needs MONGODB_URI and the B2_* settings. Safe to run often.
// Prints only counts: no keys, names or settings.
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import "@/lib/models";
import { cleanupStaleFiles } from "@/modules/files/cleanup";

async function main() {
  const conn = await connectDb();
  console.log(`Database: ${conn.connection.name}`);
  const { removed, failed } = await cleanupStaleFiles();
  console.log(
    `Removed ${removed} abandoned upload(s). ${failed} could not be deleted (will retry).`,
  );
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error("Cleanup failed:", err instanceof Error ? err.name : "error");
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
