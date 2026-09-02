import { ImageResponse } from "next/og";

export const alt = "luuprs: deploy mini agents for your defi tasks";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Shared by opengraph-image and twitter-image (which re-exports this).
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "90px 96px",
          background: "#0a0a0a",
          color: "#fafafa",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 620 }}>
          <div style={{ fontSize: 88, fontWeight: 700, letterSpacing: "-0.03em" }}>
            luuprs
          </div>
          <div style={{ fontSize: 40, fontWeight: 600, marginTop: 12 }}>
            Deploy mini agents for your defi tasks.
          </div>
          <div style={{ fontSize: 26, color: "#a1a1aa", marginTop: 20 }}>
            Named luupers that watch a condition and run your defi workflows:
            chained actions across chains, no repeated sign-offs.
          </div>
        </div>

        <div
          style={{
            position: "relative",
            width: 340,
            height: 340,
            borderRadius: "50%",
            display: "flex",
            background:
              "radial-gradient(circle at 34% 30%, #ffffff 0%, #f4f4f5 55%, #d0d0d5 100%)",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 116,
              top: 131,
              width: 36,
              height: 78,
              borderRadius: "50%",
              background: "#0a0a0a",
              transform: "rotate(14deg)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 188,
              top: 131,
              width: 36,
              height: 78,
              borderRadius: "50%",
              background: "#0a0a0a",
              transform: "rotate(-14deg)",
            }}
          />
        </div>
      </div>
    ),
    { ...size }
  );
}
