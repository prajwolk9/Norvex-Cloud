import type { Metadata } from "next";
import { cookies } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get("site-language")?.value === "zh";
  return {
    title: zh ? "学习中心" : "Learn AI annotation",
    description: zh
      ? "了解什么是 AI 数据标注、工作如何进行，并通过练习题自己试一试。无需经验。"
      : "New to AI annotation? Learn what it is, how the work goes, and try a practice quiz. No experience needed.",
  };
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}