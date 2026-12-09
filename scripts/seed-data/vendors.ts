// Sample vendors for `npm run db:seed` (development database only). Plain data, so a test can
// check every row against the real vendor schemas. All names, numbers and addresses are made up.
import type { VendorCategory, VendorStatus } from "@/modules/vendors/schema";

/** A Google Maps search that works without any key: the business's name and its city. */
export const mapsSearch = (name: string, city: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city}`)}`;

export type SampleVendor = {
  name: string;
  category: VendorCategory;
  city: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  websiteLink?: string;
  status: VendorStatus;
  quoteRupees?: number;
  quoteNote?: string;
  notes?: string;
  /** Names of the sample wedding's events this vendor serves. */
  events?: string[];
  /** Publish to the directory (needs a phone or a maps link, which every row here has). */
  share?: boolean;
};

export const SAMPLE_VENDORS: SampleVendor[] = [
  {
    name: "Lens & Light Studio",
    category: "photography",
    city: "Hyderabad",
    contactPerson: "Suresh",
    phone: "+91 90000 10001",
    email: "hello@lensandlight.example.com",
    websiteLink: "https://lensandlight.example.com",
    status: "booked",
    quoteRupees: 120000,
    quoteNote: "for all five events",
    notes: "Includes drone. Album in 6 weeks.",
    events: ["Engagement", "Haldi", "Mehendi", "Muhurtham", "Reception"],
    share: true,
  },
  {
    name: "Frame Story Films",
    category: "videography",
    city: "Hyderabad",
    contactPerson: "Naveen",
    phone: "+91 90000 10002",
    status: "contacted",
    quoteRupees: 90000,
    quoteNote: "cinematic film, 8 minutes",
    notes: "Waiting for the sample reel.",
  },
  {
    name: "Petal & Pillar Decor",
    category: "decoration",
    city: "Hyderabad",
    contactPerson: "Kavitha",
    phone: "+91 90000 10003",
    websiteLink: "https://petalandpillar.example.com",
    status: "booked",
    quoteRupees: 300000,
    quoteNote: "mandap, stage and the Haldi backdrop",
    events: ["Haldi", "Muhurtham", "Reception"],
    share: true,
  },
  {
    name: "Annapurna Caterers",
    category: "catering",
    city: "Hyderabad",
    contactPerson: "Ramana",
    phone: "+91 90000 10004",
    status: "booked",
    quoteRupees: 650000,
    quoteNote: "about 500 guests at the Muhurtham and Reception",
    notes: "Tasting done. Final menu to confirm a month before.",
    events: ["Muhurtham", "Reception"],
    share: true,
  },
  {
    name: "Shubhalagna Mandapam",
    category: "venue",
    city: "Hyderabad",
    contactPerson: "Manager's office",
    phone: "+91 90000 10005",
    status: "booked",
    quoteRupees: 700000,
    quoteNote: "hall for two days, with rooms",
    events: ["Muhurtham", "Reception"],
  },
  {
    name: "Rang Mehendi Artists",
    category: "mehendi_artist",
    city: "Hyderabad",
    contactPerson: "Farah",
    phone: "+91 90000 10006",
    status: "booked",
    quoteRupees: 45000,
    quoteNote: "bride plus 20 guests",
    events: ["Mehendi"],
  },
  {
    name: "Glow by Anjali",
    category: "bridal_makeup",
    city: "Hyderabad",
    contactPerson: "Anjali",
    phone: "+91 90000 10007",
    status: "shortlisted",
    quoteRupees: 35000,
    quoteNote: "bridal look and a trial",
  },
  {
    name: "Pandit Sharma Ji",
    category: "priest",
    city: "Hyderabad",
    contactPerson: "Sharma Ji",
    phone: "+91 90000 10008",
    status: "booked",
    quoteRupees: 15000,
    quoteNote: "all ceremonies",
    events: ["Muhurtham"],
  },
  {
    name: "Beats & Bass DJ",
    category: "music_dj",
    city: "Hyderabad",
    contactPerson: "Rohit",
    phone: "+91 90000 10009",
    status: "booked",
    quoteRupees: 80000,
    quoteNote: "sound and lights for the evening",
    events: ["Reception"],
  },
  {
    name: "Royal Tent House",
    category: "tent_house",
    city: "Hyderabad",
    contactPerson: "Imran",
    phone: "+91 90000 10010",
    status: "rejected",
    quoteRupees: 150000,
    quoteNote: "tents and seating",
    notes: "Too expensive for what is included.",
  },
  {
    name: "Print Pavilion",
    category: "invitations_printing",
    city: "Hyderabad",
    contactPerson: "Lalitha",
    phone: "+91 90000 10011",
    status: "contacted",
    quoteRupees: 40000,
    quoteNote: "300 printed cards",
  },
  {
    name: "City Cabs & Travels",
    category: "transport",
    city: "Hyderabad",
    phone: "+91 90000 10012",
    status: "shortlisted",
    notes: "Ask about two 12-seaters for the Muhurtham day.",
  },
];

/** The sample expenses (by their note) that were paid to a vendor (by name). */
export const EXPENSE_VENDOR_LINKS: Record<string, string> = {
  "Photographer booking": "Lens & Light Studio",
  "Drone shots": "Lens & Light Studio",
  "Mandap decoration": "Petal & Pillar Decor",
  "Haldi floral backdrop": "Petal & Pillar Decor",
  "Stage and lighting": "Petal & Pillar Decor",
  "Catering advance": "Annapurna Caterers",
  "Reception dinner advance": "Annapurna Caterers",
  "Venue advance": "Shubhalagna Mandapam",
  "Mandapam hall deposit": "Shubhalagna Mandapam",
  "Hall booking, balance": "Shubhalagna Mandapam",
  "Mehendi artists": "Rang Mehendi Artists",
  "Priest, advance": "Pandit Sharma Ji",
  "DJ and sound": "Beats & Bass DJ",
  "Printed cards, first batch": "Print Pavilion",
  "Taxi for site visits": "City Cabs & Travels",
};

export type SampleDirectoryEntry = {
  name: string;
  category: VendorCategory;
  city: string;
  phone: string;
  websiteLink?: string;
  useCount: number;
};

/**
 * Other couples' listings in the shared directory. (The sample wedding's own shared vendors above
 * are listed too, as the entries they publish.) Four cities, 12 entries here.
 */
export const DIRECTORY_ENTRIES: SampleDirectoryEntry[] = [
  {
    name: "Silk Route Weddings",
    category: "venue",
    city: "Hyderabad",
    phone: "+91 90000 20001",
    useCount: 9,
  },
  {
    name: "Henna House",
    category: "mehendi_artist",
    city: "Hyderabad",
    phone: "+91 90000 20002",
    useCount: 5,
  },
  {
    name: "Krishna Photo Works",
    category: "photography",
    city: "Vijayawada",
    phone: "+91 90000 20003",
    websiteLink: "https://krishnaphotoworks.example.com",
    useCount: 7,
  },
  {
    name: "Bezawada Banquets",
    category: "venue",
    city: "Vijayawada",
    phone: "+91 90000 20004",
    useCount: 4,
  },
  {
    name: "Kanaka Durga Pandits",
    category: "priest",
    city: "Vijayawada",
    phone: "+91 90000 20005",
    useCount: 3,
  },
  {
    name: "Lotus Bridal Studio",
    category: "bridal_makeup",
    city: "Bengaluru",
    phone: "+91 90000 20006",
    websiteLink: "https://lotusbridal.example.com",
    useCount: 12,
  },
  {
    name: "Garden Glass Events",
    category: "decoration",
    city: "Bengaluru",
    phone: "+91 90000 20007",
    useCount: 6,
  },
  {
    name: "Namma Catering Co",
    category: "catering",
    city: "Bengaluru",
    phone: "+91 90000 20008",
    useCount: 8,
  },
  {
    name: "Bangalore Beats DJ",
    category: "music_dj",
    city: "Bengaluru",
    phone: "+91 90000 20009",
    useCount: 2,
  },
  {
    name: "Marina Moments",
    category: "photography",
    city: "Chennai",
    phone: "+91 90000 20010",
    websiteLink: "https://marinamoments.example.com",
    useCount: 10,
  },
  {
    name: "Kalyana Mandapam Rentals",
    category: "tent_house",
    city: "Chennai",
    phone: "+91 90000 20011",
    useCount: 3,
  },
  {
    name: "Mylapore Mehendi",
    category: "mehendi_artist",
    city: "Chennai",
    phone: "+91 90000 20012",
    useCount: 5,
  },
];
