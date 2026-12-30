import type { Metadata } from "next";
import { PhotosView } from "@/components/photos/PhotosView";
import { pageMember } from "@/lib/page-access";

export const metadata: Metadata = { title: "Photos" };

export default async function PhotosPage() {
  const { member } = await pageMember();
  // The layout has already sent anyone without a wedding to onboarding. Admin and Manager see
  // the same page; the photo routes check the session and the wedding on every call.
  const { brideName, groomName } = member!.wedding;
  return <PhotosView couple={{ bride: brideName, groom: groomName }} />;
}
