import { ImageResponse } from "next/og";
export const size = { width: 1200, height: 630 },
  contentType = "image/png",
  alt = "ParentOS: every part of your child's world, together";
export default function Og() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", background: "#315C53", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80 }}>
      <svg width="130" height="130" viewBox="0 0 64 64">
        <path d="M13 43V33a19 19 0 0 1 38 0v10" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M23.5 43v-9a8.5 8.5 0 0 1 17 0v9" fill="none" stroke="#D8EDE4" strokeWidth="5.5" strokeLinecap="round" />
        <circle cx="32" cy="44.5" r="4" fill="#F5C78E" />
      </svg>
      <div style={{ display: "flex", fontSize: 84, lineHeight: 1.1, letterSpacing: -2 }}>Every part of your child’s world, together.</div>
      <div style={{ fontSize: 36, color: "#D8EDE4" }}>ParentOS</div>
    </div>,
    size,
  );
}
