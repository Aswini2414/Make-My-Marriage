// npm run db:seed — fills the development database with a sample wedding.
// Refuses to run when NODE_ENV=production, and against any database whose name doesn't end
// in "_dev". The first check happens before any connection is opened.
// Sample data is added module by module as each phase is built. Safe to run again: it does
// nothing when the sample wedding already exists.
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import "@/lib/models";
import { rupeesToPaise } from "@/lib/money";
import { BCRYPT_COST } from "@/lib/passwords";
import { User } from "@/modules/auth/model";
import { Event } from "@/modules/events/model";
import { Membership } from "@/modules/members/model";
import { Expense } from "@/modules/money/model";
import type { ExpenseCategory, PaymentMode } from "@/modules/money/schema";
import { Wedding } from "@/modules/weddings/model";

const SAMPLE_EMAIL = "sample@example.com";
// A development-only login for the sample wedding. Never use it anywhere real.
const SAMPLE_PASSWORD = "sample-password-123";
const SLUG = "radha-krishna";

const EVENTS = [
  { name: "Engagement", type: "Engagement", date: "2027-01-30", time: "17:00" },
  { name: "Haldi", type: "Haldi", date: "2027-02-12", time: "10:00" },
  { name: "Mehendi", type: "Mehendi", date: "2027-02-12", time: "16:00" },
  { name: "Muhurtham", type: "Wedding ceremony", date: "2027-02-14", time: "07:30" },
  { name: "Reception", type: "Reception", date: "2027-02-14", time: "19:00" },
] as const;

type Row = [
  amountRupees: number,
  date: string,
  category: ExpenseCategory,
  event: (typeof EVENTS)[number]["name"] | null,
  paidBy: string,
  mode: PaymentMode,
  note?: string,
];

const RF = "Radha's father";
const KF = "Krishna's father";
const ROWS: Row[] = [
  [120000, "2026-12-02", "decoration", "Muhurtham", RF, "bank_transfer", "Mandap decoration"],
  [250000, "2026-11-28", "catering", "Muhurtham", KF, "bank_transfer", "Catering advance"],
  [85000, "2026-11-24", "clothing", "Muhurtham", "Radha", "card", "Banarasi sarees"],
  [245000, "2026-11-20", "jewellery", "Muhurtham", KF, "card", "Mangalsutra"],
  [60000, "2026-11-15", "photography_video", null, "Krishna", "upi", "Photographer booking"],
  [200000, "2026-11-10", "venue", "Reception", RF, "bank_transfer", "Venue advance"],
  [45000, "2026-11-05", "decoration", "Haldi", "Radha", "upi", "Haldi floral backdrop"],
  [180000, "2026-11-01", "catering", "Reception", KF, "bank_transfer", "Reception dinner advance"],
  [35300, "2026-10-28", "clothing", "Engagement", "Krishna", "cash", "Sherwani and kurta set"],
  [120000, "2026-10-22", "venue", null, RF, "bank_transfer", "Mandapam hall deposit"],
  [18500, "2026-10-18", "invitations_printing", null, "Radha", "upi", "Printed cards, first batch"],
  [42000, "2026-10-15", "makeup_mehendi", "Mehendi", "Radha", "cash", "Mehendi artists"],
  [75000, "2026-10-12", "music_entertainment", "Reception", KF, "bank_transfer", "DJ and sound"],
  [12000, "2026-10-09", "priest_rituals", "Muhurtham", RF, "cash", "Priest, advance"],
  [64000, "2026-10-04", "travel", null, "Krishna", "card", "Flights for relatives"],
  [38000, "2026-09-29", "gifts_return_gifts", null, "Radha", "upi", "Return gift boxes"],
  [96000, "2026-09-25", "jewellery", "Engagement", RF, "card", "Engagement rings"],
  [15500, "2026-09-20", "decoration", "Engagement", "Radha", "upi"],
  [27500, "2026-09-16", "catering", "Haldi", KF, "cash", "Haldi snacks and juice"],
  [8200, "2026-09-12", "other", null, "Krishna", "cash", "Stationery and tape"],
  [310000, "2026-09-08", "venue", "Muhurtham", KF, "bank_transfer", "Hall booking, balance"],
  [54000, "2026-09-03", "clothing", "Reception", "Radha", "card", "Reception lehenga"],
  [22000, "2026-08-30", "photography_video", "Engagement", "Krishna", "upi", "Drone shots"],
  [9900, "2026-08-26", "invitations_printing", null, "Radha", "upi", "Digital invite design"],
  [41000, "2026-08-21", "makeup_mehendi", "Muhurtham", "Radha", "card", "Bridal makeup trial"],
  [132000, "2026-08-17", "catering", "Mehendi", RF, "bank_transfer", "Mehendi evening menu"],
  [6400, "2026-08-14", "travel", null, "Krishna", "upi", "Taxi for site visits"],
  [88000, "2026-08-10", "decoration", "Reception", RF, "bank_transfer", "Stage and lighting"],
  [14250.5, "2026-08-06", "other", null, "Radha", "cash", "Sundries"],
  [2000, "2026-08-02", "gifts_return_gifts", "Haldi", "Radha", "cash"],
];

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production. db:seed is for development only.");
  }
  const conn = await connectDb();
  const dbName = conn.connection.name;
  if (!dbName.endsWith("_dev")) {
    throw new Error(`Refusing to seed "${dbName}". Point MONGODB_URI at mmm_dev.`);
  }
  if (await Wedding.exists({ slug: SLUG })) {
    console.log(`Seeding ${dbName}: the sample wedding already exists, nothing to do.`);
    console.log(`Sign in with ${SAMPLE_EMAIL} and the sample password from scripts/seed.ts.`);
    return;
  }

  const user =
    (await User.findOne({ email: SAMPLE_EMAIL })) ??
    (await User.create({
      name: "Sample Admin",
      email: SAMPLE_EMAIL,
      passwordHash: await bcrypt.hash(SAMPLE_PASSWORD, BCRYPT_COST),
    }));
  const wedding = await Wedding.create({
    brideName: "Radha",
    groomName: "Krishna",
    weddingDate: "2027-02-14",
    slug: SLUG,
    createdBy: user._id,
  });
  await Membership.create({
    weddingId: wedding._id,
    userId: user._id,
    role: "admin",
    joinedAt: new Date(),
  });

  const events = new Map<string, mongoose.Types.ObjectId>();
  for (const e of EVENTS) {
    const created = await Event.create({ weddingId: wedding._id, venueName: "Sample hall", ...e });
    events.set(e.name, created._id);
  }
  await Expense.insertMany(
    ROWS.map(([rupees, date, category, event, paidBy, mode, note]) => ({
      weddingId: wedding._id,
      amountPaise: rupeesToPaise(rupees)!,
      date,
      category,
      paidBy,
      mode,
      ...(event ? { eventId: events.get(event) } : {}),
      ...(note ? { note } : {}),
      createdBy: user._id,
    })),
  );

  console.log(
    `Seeded ${dbName}: Radha and Krishna, ${EVENTS.length} events, ${ROWS.length} expenses.`,
  );
  console.log(`Sign in with ${SAMPLE_EMAIL} and password ${SAMPLE_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
