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
import { encryptToken, generateToken, hashToken } from "@/lib/tokens";
import { User } from "@/modules/auth/model";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { Membership } from "@/modules/members/model";
import { Expense, Gift } from "@/modules/money/model";
import type { ExpenseCategory, PaymentMode } from "@/modules/money/schema";
import { SharedVendor, Vendor } from "@/modules/vendors/model";
import { matchKeyOf } from "@/modules/vendors/share";
import { Wedding } from "@/modules/weddings/model";
import { THEMES } from "@/modules/weddings/schema";
import {
  DIRECTORY_ENTRIES,
  EXPENSE_VENDOR_LINKS,
  SAMPLE_VENDORS,
  mapsSearch,
} from "./seed-data/vendors";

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

// Guests the gifts below can come from. Gifts whose giver is not in this list were typed by hand.
const GUESTS = [
  { name: "Meena Reddy", relation: "Aunt", household: "Reddy family, Hyderabad" },
  { name: "Suresh Naidu", relation: "Family friend", household: "Naidu family" },
  { name: "Lakshmi Devi", relation: "Grandmother", household: "Devi family" },
  { name: "Anil Kumar", relation: "Colleague", household: "Kumar family" },
  { name: "Priya Varma", relation: "Cousin", household: "Varma family" },
  { name: "Ramesh Chowdary", relation: "Uncle", household: "Chowdary family" },
  { name: "Anitha Rao", relation: "Neighbour", household: "Rao family, Vizag" },
  { name: "Sita Rao", relation: "Aunt", household: "Rao family, Vizag" },
] as const;

type GiftRow = [
  giver: string,
  fromGuest: boolean,
  cashRupees: number | null,
  item: string | null,
  event: (typeof EVENTS)[number]["name"] | null,
  returnGift: string | null,
  handedOver: boolean,
  note?: string,
];

// Cash, items, both; from the guest list and typed; return gift given, pending and none.
const GIFT_ROWS: GiftRow[] = [
  [
    "Meena Reddy",
    true,
    25100,
    null,
    "Muhurtham",
    "Silver coin and dry fruit box",
    true,
    "Blessings from Hyderabad family",
  ],
  [
    "Suresh Naidu",
    true,
    null,
    "Silver lamp",
    "Engagement",
    "Brass diya set",
    false,
    "Antique Kamakshi diya pair",
  ],
  [
    "Lakshmi Devi",
    true,
    51000,
    null,
    "Muhurtham",
    "Silk saree",
    true,
    "Envelope handed to Radha's mother",
  ],
  [
    "Venkat Rao",
    false,
    11116,
    null,
    "Reception",
    "Sweet box",
    false,
    "Colleague from Bengaluru office",
  ],
  [
    "Anil Kumar",
    true,
    null,
    "Kanjivaram stole",
    "Haldi",
    "Silver coin",
    true,
    "Handwoven zari border",
  ],
  ["Priya Varma", true, 21000, null, "Mehendi", "Bangle set", false, "Transfer via UPI"],
  ["Ramesh Chowdary", true, 101000, null, "Muhurtham", "Silk saree", true, "Uncle's family shagun"],
  [
    "Sita Rao",
    true,
    null,
    "Brass urli bowl",
    "Reception",
    "Dry fruit box",
    false,
    "Delivered to home address",
  ],
  ["Anitha Rao", true, 5100, null, "Engagement", null, false, "With handwritten card"],
  [
    "Gopal Murthy",
    false,
    2100,
    "Tea set",
    null,
    null,
    false,
    "Both cash and a gift, no event noted",
  ],
  ["The Sharma family", false, 15000, null, "Reception", "Sweet box", true],
  ["Kavya Menon", false, null, "Photo frame", "Haldi", null, false],
  ["Dr. Prasad", false, 31000, null, "Muhurtham", "Silver coin", false, "From the hospital team"],
  ["Uma Maheswari", false, 7500, null, null, null, false],
];

/** Adds sample guests and gifts to the sample wedding, once. Safe to run again. */
async function addGifts(
  weddingId: mongoose.Types.ObjectId,
  createdBy: mongoose.Types.ObjectId,
  events: Map<string, mongoose.Types.ObjectId>,
) {
  if (await Gift.exists({ weddingId })) return false;
  const guests = new Map<string, mongoose.Types.ObjectId>();
  for (const g of GUESTS) {
    const existing = await Guest.findOne({ weddingId, name: g.name }).select("_id");
    if (existing) guests.set(g.name, existing._id);
    else {
      const token = generateToken();
      const created = await Guest.create({
        weddingId,
        ...g,
        inviteTokenHash: hashToken(token),
        inviteTokenEnc: encryptToken(token),
      });
      guests.set(g.name, created._id);
    }
  }
  // Newest first on screen: the first row is recorded last.
  const now = Date.now();
  await Gift.insertMany(
    GIFT_ROWS.map(([giver, fromGuest, cash, item, event, returnGift, done, note], i) => ({
      weddingId,
      giverName: giver,
      ...(fromGuest && guests.has(giver) ? { guestId: guests.get(giver) } : {}),
      ...(cash ? { cashPaise: rupeesToPaise(cash)! } : {}),
      ...(item ? { itemDescription: item } : {}),
      ...(event && events.get(event) ? { eventId: events.get(event) } : {}),
      ...(returnGift ? { returnGift } : {}),
      returnGiftDone: !!returnGift && done,
      ...(note ? { note } : {}),
      createdBy,
      createdAt: new Date(now - i * 3_600_000),
      updatedAt: new Date(now - i * 3_600_000),
    })),
  );
  return true;
}

/** Adds the sample vendors, links some expenses to them, and fills the shared directory. Safe to run again. */
async function addVendors(
  weddingId: mongoose.Types.ObjectId,
  events: Map<string, mongoose.Types.ObjectId>,
) {
  if (await Vendor.exists({ weddingId })) return false;
  const byName = new Map<string, mongoose.Types.ObjectId>();
  for (const v of SAMPLE_VENDORS) {
    const { quoteRupees, events: eventNames, share, ...rest } = v;
    const mapsLink = mapsSearch(v.name, v.city);
    let sharedVendorId: mongoose.Types.ObjectId | undefined;
    if (share) {
      // An entry for this business may already be there (an earlier seed, or a directory row).
      const entry = await SharedVendor.findOneAndUpdate(
        { matchKey: matchKeyOf(v.name, v.city) },
        {
          $setOnInsert: {
            name: v.name,
            category: v.category,
            city: v.city,
            ...(v.phone ? { phone: v.phone } : {}),
            mapsLink,
            ...(v.websiteLink ? { websiteLink: v.websiteLink } : {}),
            matchKey: matchKeyOf(v.name, v.city),
            addedByWeddingId: weddingId,
            useCount: 1,
          },
        },
        { upsert: true, returnDocument: "after" },
      );
      sharedVendorId = entry._id;
    }
    const created = await Vendor.create({
      weddingId,
      ...rest,
      mapsLink,
      ...(quoteRupees ? { quotePaise: rupeesToPaise(quoteRupees)! } : {}),
      eventIds: (eventNames ?? []).flatMap((n) => events.get(n) ?? []),
      sharedWithCommunity: !!share,
      ...(sharedVendorId ? { sharedVendorId } : {}),
    });
    byName.set(v.name, created._id);
  }
  for (const [note, vendorName] of Object.entries(EXPENSE_VENDOR_LINKS)) {
    const vendorId = byName.get(vendorName);
    if (vendorId) await Expense.updateMany({ weddingId, note }, { $set: { vendorId } });
  }
  // Other couples' listings: made-up creators, none of them a real wedding.
  for (const e of DIRECTORY_ENTRIES) {
    await SharedVendor.updateOne(
      { matchKey: matchKeyOf(e.name, e.city) },
      {
        $setOnInsert: {
          ...e,
          mapsLink: mapsSearch(e.name, e.city),
          matchKey: matchKeyOf(e.name, e.city),
          addedByWeddingId: new mongoose.Types.ObjectId(),
        },
      },
      { upsert: true },
    );
  }
  return true;
}

// The sample website: the default theme, published, and a live link on the Muhurtham event (a
// public sample video, in the one form the API stores). Safe to run again: it only fills what is
// missing, so a theme chosen in the dashboard stays.
const SAMPLE_LIVE_LINK = "https://www.youtube.com/watch?v=jfKfPfyJRdk";
const SAMPLE_EVENT_DETAILS: Record<string, { address?: string; dressCode?: string }> = {
  Haldi: { address: "Madhapur, Hyderabad", dressCode: "Yellow and pastel" },
  Mehendi: { dressCode: "Festive" },
  Muhurtham: { address: "Jubilee Hills, Hyderabad", dressCode: "Traditional silks and kurtas" },
  Reception: { dressCode: "Formal Indian or western" },
};

async function addWebsite(weddingId: mongoose.Types.ObjectId): Promise<boolean> {
  const wedding = await Wedding.findById(weddingId).select("theme websitePublished").lean();
  if (!wedding) return false;
  let changed = false;
  if (!THEMES.includes(wedding.theme as (typeof THEMES)[number])) {
    await Wedding.updateOne({ _id: weddingId }, { $set: { theme: "kalyanam" } });
    changed = true;
  }
  if (!wedding.websitePublished) {
    await Wedding.updateOne({ _id: weddingId }, { $set: { websitePublished: true } });
    changed = true;
  }
  const live = await Event.updateOne(
    { weddingId, name: "Muhurtham", youtubeLink: { $exists: false } },
    { $set: { youtubeLink: SAMPLE_LIVE_LINK } },
  );
  // So the site has a dress code and an address to show; anything already there stays.
  let detailed = 0;
  for (const [name, set] of Object.entries(SAMPLE_EVENT_DETAILS)) {
    for (const [field, value] of Object.entries(set)) {
      const done = await Event.updateOne(
        { weddingId, name, [field]: { $in: [null, ""] } },
        { $set: { [field]: value } },
      );
      detailed += done.modifiedCount;
    }
  }
  return changed || live.modifiedCount > 0 || detailed > 0;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production. db:seed is for development only.");
  }
  const conn = await connectDb();
  const dbName = conn.connection.name;
  if (!dbName.endsWith("_dev")) {
    throw new Error(`Refusing to seed "${dbName}". Point MONGODB_URI at mmm_dev.`);
  }
  const sample = await Wedding.findOne({ slug: SLUG });
  if (sample) {
    // A wedding seeded by an earlier step gets the sample guests and gifts it is missing.
    const known = new Map<string, mongoose.Types.ObjectId>();
    for (const e of await Event.find({ weddingId: sample._id })) known.set(e.name, e._id);
    const added = await addGifts(sample._id, sample.createdBy, known);
    const vendorsAdded = await addVendors(sample._id, known);
    const websiteAdded = await addWebsite(sample._id);
    console.log(
      `Seeding ${dbName}: the sample wedding already exists${added ? `; added ${GIFT_ROWS.length} sample gifts and ${GUESTS.length} guests` : ""}${vendorsAdded ? `; added ${SAMPLE_VENDORS.length} sample vendors and ${DIRECTORY_ENTRIES.length} directory entries` : ""}${websiteAdded ? `; published the sample website at /w/${SLUG}` : ""}${added || vendorsAdded || websiteAdded ? "" : ", nothing to do"}.`,
    );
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

  await addGifts(wedding._id, user._id, events);
  await addVendors(wedding._id, events);
  await addWebsite(wedding._id);

  console.log(
    `Seeded ${dbName}: Radha and Krishna, ${EVENTS.length} events, ${ROWS.length} expenses, ${GIFT_ROWS.length} gifts, ${SAMPLE_VENDORS.length} vendors, and a published website at /w/${SLUG}.`,
  );
  console.log(`Sign in with ${SAMPLE_EMAIL} and password ${SAMPLE_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
