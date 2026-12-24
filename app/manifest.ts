import type { MetadataRoute } from "next";
import { asset } from "@/lib/format";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Travel Book",
    short_name: "Travel Book",
    description: "Plan trips, keep bookings and budgets together, and remember everywhere you've been.",
    start_url: asset("/"),
    scope: asset("/"),
    display: "standalone",
    background_color: "#f4efe6",
    theme_color: "#f4efe6",
    icons: [
      { src: asset("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
