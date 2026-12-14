import { SiteMessage } from "@/components/site/SiteMessage";

// Unknown and unpublished addresses both land here, so nothing on it can tell them apart.
export default function WeddingSiteNotAvailable() {
  return <SiteMessage>This wedding site isn&apos;t available right now.</SiteMessage>;
}
