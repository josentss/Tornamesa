import { ImageResponse } from "next/og";

export const alt = "A year in records on Tornamesa";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const ring = (diameter, color) => ({
  display: "flex", alignItems: "center", justifyContent: "center",
  width: diameter, height: diameter, borderRadius: diameter, background: color,
});

export default async function Image({ params }) {
  const { username } = await params;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 80px", background: "#0a0f16", color: "#f0f9ff" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 620 }}>
          <div style={{ display: "flex", fontSize: 30, color: "#7cc7e8", letterSpacing: 6 }}>LINER NOTES</div>
          <div style={{ display: "flex", fontSize: 58, marginTop: 24 }}>{"@" + String(username).slice(0, 30)}</div>
          <div style={{ display: "flex", fontSize: 72 }}>Year in records</div>
          <div style={{ display: "flex", fontSize: 30, marginTop: 32, color: "#a8a29e" }}>tornamesa.app</div>
        </div>
        <div style={ring(400, "#1f2b3a")}>
          <div style={ring(372, "#05080c")}>
            <div style={ring(270, "#1f2b3a")}>
              <div style={ring(262, "#05080c")}>
                <div style={ring(150, "#7cc7e8")}><div style={ring(18, "#0a0f16")} /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    size
  );
}
