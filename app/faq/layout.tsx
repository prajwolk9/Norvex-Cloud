import type { Metadata } from "next";
import { cookies } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get("site-language")?.value === "zh";
  return {
    title: zh ? "常见问题" : "FAQ",
    description: zh ? "关于加入、项目、付款和数据的常见问题。" : "Answers about joining, projects, payment and your data.",
  };
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}