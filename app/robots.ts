import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NC_APP_URL || "http://localhost:3002").replace(/\/+$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/portal", "/login"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}