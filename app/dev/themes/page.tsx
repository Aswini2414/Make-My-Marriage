import { notFound } from "next/navigation";
import { GALLERY_COVERS } from "@/modules/website/sample";
import { THEMES } from "@/modules/weddings/schema";

// Development only: every theme side by side, drawn in frames of real width (iframes, so the
// page's own breakpoints apply). 404 in production, before anything else.
// `?symbol=off`, `?countdown=off` and `?motion=off` switch those off in every frame.
export const dynamic = "force-dynamic";

const WIDTHS = [360, 1440] as const;

export default async function ThemeGallery(props: PageProps<"/dev/themes">) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await props.searchParams;
  const extra = [
    q.symbol === "off" && "symbol=off",
    q.countdown === "off" && "countdown=off",
    q.motion === "off" && "motion=off",
  ]
    .filter(Boolean)
    .join("&");
  return (
    <main style={{ fontFamily: "Arial, sans-serif", padding: 24 }}>
      <h1>Theme gallery</h1>
      <p>
        Made-up data. <a href="?">All on</a> · <a href="?symbol=off">symbol off</a> ·{" "}
        <a href="?countdown=off">countdown off</a> ·{" "}
        <a href="?motion=off">motion off (as under reduced motion)</a>
      </p>
      {THEMES.map((theme) => (
        <section key={theme} id={theme} style={{ marginBottom: 48 }}>
          <h2>{theme}</h2>
          {GALLERY_COVERS.map((cover) => (
            <div key={cover} style={{ marginBottom: 24 }}>
              <h3>{cover}</h3>
              <div
                style={{ display: "flex", gap: 16, alignItems: "flex-start", overflowX: "auto" }}
              >
                {WIDTHS.map((width) => (
                  <iframe
                    key={width}
                    title={`${theme} ${cover} ${width}`}
                    loading="lazy"
                    src={`/dev/themes/${theme}?cover=${cover}${extra ? `&${extra}` : ""}`}
                    style={{
                      width,
                      height: width === 360 ? 780 : 900,
                      border: "1px solid #ccc",
                      flex: "none",
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
