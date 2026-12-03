import blog from "../../site/blog.json";

export type L = { en: string; zh?: string };
export type Block =
  | { type: "p" | "h2"; en: string; zh?: string }
  | { type: "ul"; items: L[] };
export type Post = {
  slug: string;
  title: L;
  date: string;
  readMinutes: number;
  author: string;
  tag: L;
  summary: L;
  body: Block[];
};

export const posts = (blog.posts as unknown as Post[])
  .slice()
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export function getPost(slug: string): Post | undefined {
  return posts.find((p) => p.slug === slug);
}

export function pick(v: L | undefined, language: string): string {
  return v ? (language === "zh" && v.zh ? v.zh : v.en) : "";
}

export function formatDate(iso: string, language: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(language === "zh" ? "zh-CN" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}