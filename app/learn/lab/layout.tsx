import type { Metadata } from "next";
import { cookies } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get("site-language")?.value === "zh";
  return {
    title: zh ? "可视化练习实验室" : "Visual practice lab",
    description: zh
      ? "通过画框、点选、找错和判断情绪，动手体验 AI 数据标注。无需经验。"
      : "Try AI annotation hands-on: draw boxes, tap to label, spot mistakes and read the feeling of text. No experience needed.",
  };
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}