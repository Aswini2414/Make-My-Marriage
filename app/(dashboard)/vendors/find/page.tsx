import type { Metadata } from "next";
import { FindVendorsView } from "@/components/vendors/find/FindVendorsView";
import { pageMember } from "@/lib/page-access";
import { listEvents } from "@/modules/events/service";
import { sharedCities } from "@/modules/vendors/directory";
import { topVendorCity } from "@/modules/vendors/service";

export const metadata: Metadata = { title: "Find vendors" };

export default async function FindVendorsPage() {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding.
  const { wedding } = member!;
  const [events, city, cities] = await Promise.all([
    listEvents(wedding.id),
    topVendorCity(wedding.id),
    sharedCities(),
  ]);
  return (
    <FindVendorsView
      defaultCity={city ?? ""}
      directoryCities={cities}
      events={events.map((e) => ({ id: e.id, name: e.name }))}
    />
  );
}
