import type { MetadataRoute } from "next";
import { posts } from "./blog/posts";

// Public pages only. Private areas (/admin, /portal, /login) are left out on purpose.
const pages: Array<{ path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" | "yearly" }> = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/opportunities", priority: 0.9, changeFrequency: "daily" },
  { path: "/learn", priority: 0.8, changeFrequency: "monthly" },
  { path: "/team", priority: 0.6, changeFrequency: "monthly" },
  { path: "/learn/lab", priority: 0.7, changeFrequency: "monthly" },
  { path: "/about", priority: 0.8, changeFrequency: "monthly" },
  { path: "/how-it-works", priority: 0.8, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.7, changeFrequency: "weekly" },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.6, changeFrequency: "yearly" },
  { path: "/talent", priority: 0.6, changeFrequency: "monthly" },
  { path: "/policies", priority: 0.4, changeFrequency: "yearly" },
  { path: "/code-of-conduct", priority: 0.4, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NC_APP_URL || "http://localhost:3002").replace(/\/+$/, "");
  const fixed = pages.map(p => ({ url: `${base}${p.path === "/" ? "" : p.path}`, changeFrequency: p.changeFrequency, priority: p.priority }));
  const articles = posts.map(p => ({
    url: `${base}/blog/${p.slug}`,
    lastModified: new Date(`${p.date}T00:00:00Z`),
    changeFrequency: "yearly" as const,
    priority: 0.6,
  }));
  return [...fixed, ...articles];
}