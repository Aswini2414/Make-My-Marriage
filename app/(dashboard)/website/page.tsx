import type { Metadata } from "next";
import { WebsiteView } from "@/components/website/WebsiteView";
import { pageMember } from "@/lib/page-access";

export const metadata: Metadata = { title: "Website" };

export default async function WebsitePage() {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding.
  const { wedding, role } = member!;
  return (
    <WebsiteView
      couple={{
        brideName: wedding.brideName,
        groomName: wedding.groomName,
        weddingDate: wedding.weddingDate,
      }}
      isAdmin={role === "admin"}
    />
  );
}
