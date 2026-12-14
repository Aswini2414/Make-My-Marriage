import localFont from "next/font/local";

// The theme tiles and the preview draw some themes in Cormorant Garamond, so its files load for
// this page only (the same files the landing page uses). The wrapper adds no box of its own.
const cormorant = localFont({
  variable: "--font-cormorant",
  display: "swap",
  src: [
    {
      path: "../../../assets/fonts/cormorant-garamond-variable.woff2",
      weight: "300 700",
      style: "normal",
    },
    {
      path: "../../../assets/fonts/cormorant-garamond-italic-variable.woff2",
      weight: "300 700",
      style: "italic",
    },
  ],
});

export default function WebsiteLayout({ children }: LayoutProps<"/website">) {
  return <div className={`${cormorant.variable} contents`}>{children}</div>;
}
