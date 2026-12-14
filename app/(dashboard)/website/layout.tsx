import { cormorant, newsreader } from "@/components/site/fonts";

// The theme tiles and the preview draw the themes in their website fonts, so those load for this
// page only. The wrapper adds no box of its own.
export default function WebsiteLayout({ children }: LayoutProps<"/website">) {
  return <div className={`${cormorant.variable} ${newsreader.variable} contents`}>{children}</div>;
}
