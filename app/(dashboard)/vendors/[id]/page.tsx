import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VendorDetailView } from "@/components/vendors/VendorDetailView";
import { ApiError } from "@/lib/errors";
import { pageMember } from "@/lib/page-access";
import { listEvents } from "@/modules/events/service";
import { getVendor } from "@/modules/vendors/service";

export const metadata: Metadata = { title: "Vendor" };

export default async function VendorPage({ params }: PageProps<"/vendors/[id]">) {
  const { member } = await pageMember();
  const { wedding } = member!;
  const { id } = await params;
  // A vendor that does not exist and one that belongs to another wedding look the same.
  const vendor = await getVendor(wedding.id, id).catch((err) => {
    if (err instanceof ApiError && err.code === "NOT_FOUND") return null;
    throw err;
  });
  if (!vendor) notFound();
  const events = await listEvents(wedding.id);
  return (
    <VendorDetailView vendor={vendor} events={events.map((e) => ({ id: e.id, name: e.name }))} />
  );
}
