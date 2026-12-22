import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SHOPSEE", short_name: "SHOPSEE", start_url: "/", display: "standalone",
    background_color: "#ffffff", theme_color: "#17211d",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}