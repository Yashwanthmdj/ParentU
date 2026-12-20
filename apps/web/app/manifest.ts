import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ParentOS",
    short_name: "ParentOS",
    start_url: "/app",
    display: "standalone",
    background_color: "#F7F8F6",
    theme_color: "#315C53",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
