import "server-only";
import { canLimitByIp, MINUTE, reserve } from "@/lib/rate-limit";

// Rate limits of the website routes. See "rateLimits" in docs/database-design.md.

/** Reads of a public website or its cover photo: 120 a minute per address. */
export async function limitPublicSite(ip: string): Promise<void> {
  // No address (a proxy that sends no header) means no one to blame: counting "unknown" would
  // put every guest of every wedding in one bucket and lock them all out together.
  if (ip !== "unknown" && canLimitByIp(ip)) await reserve(`site:ip:${ip}`, 120, MINUTE);
}

/** Address checks by a member: 60 in 10 minutes. */
export async function limitSlugChecks(userId: string): Promise<void> {
  await reserve(`slug-check:${userId}`, 60, 10 * MINUTE);
}
