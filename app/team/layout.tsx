import type { Metadata } from "next";
import { cookies } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get("site-language")?.value === "zh";
  return {
    title: zh ? "我们的团队" : "Our team",
    description: zh
      ? "认识 Norvex Cloud 背后负责培训、指导和支持贡献者的团队。"
      : "Meet the people at Norvex Cloud who train, guide and support our contributors.",
  };
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}