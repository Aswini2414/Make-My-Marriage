import type { Metadata } from "next";
import { VendorsView } from "@/components/vendors/VendorsView";
import { pageMember } from "@/lib/page-access";
import { listEvents } from "@/modules/events/service";
import { NO_FILTERS, parseVendorFilters } from "@/modules/vendors/format";
import { vendorFilters } from "@/modules/vendors/schema";
import { listVendors, vendorOptions, vendorSummary } from "@/modules/vendors/service";

export const metadata: Metadata = { title: "Vendors" };

export default async function VendorsPage({ searchParams }: PageProps<"/vendors">) {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding. Admins and Managers are
  // the only members there are, the same two roles the Vendors API allows.
  const { wedding } = member!;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  // parseVendorFilters only keeps values these rules accept; if one ever slips through, the
  // whole list is shown with no filters rather than an error page.
  const parsed = parseVendorFilters(params);
  const checked = vendorFilters.safeParse({
    q: parsed.q,
    status: parsed.status,
    category: parsed.category,
    city: parsed.city,
  });
  const asked = checked.success ? parsed : NO_FILTERS;
  const query = checked.success ? checked.data : vendorFilters.parse({});

  const [events, summary, options, list] = await Promise.all([
    listEvents(wedding.id),
    vendorSummary(wedding.id),
    vendorOptions(wedding.id),
    listVendors(wedding.id, query),
  ]);

  return (
    <VendorsView
      initial={{ list, filters: asked }}
      summary={summary}
      options={options}
      events={events.map((e) => ({ id: e.id, name: e.name }))}
    />
  );
}
