import { notFound } from "next/navigation";
import { StorageTest } from "./StorageTest";

// Development only: tries the real upload flow against storage. Answers 404 in production.
export const metadata = { robots: { index: false, follow: false } };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StorageTest />;
}
