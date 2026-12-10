import type { Metadata } from "next";
import { VendorsHeader } from "@/components/vendors/VendorParts";
import { FindVendorsSoon } from "@/components/vendors/VendorStates";

export const metadata: Metadata = { title: "Find vendors" };

export default function FindVendorsPage() {
  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <VendorsHeader active="find" />
      <FindVendorsSoon />
    </main>
  );
}
