import type { Metadata } from "next";
import { cookies } from "next/headers";
import SiteHomePage from "@/site/HomePage";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get("site-language")?.value === "zh";
  const title = zh ? "Norvex Cloud｜远程 AI 数据采集与标注工作" : "Norvex Cloud | Remote AI data collection and annotation work";
  const description = zh
    ? "加入 Norvex Cloud，远程参与 AI 数据采集与标注项目。提供培训，时间灵活，无需技术背景。"
    : "Join Norvex Cloud to work remotely on AI data collection and annotation projects. Training provided, flexible hours, no technical background needed.";
  return { title: { absolute: title }, description, openGraph: { title, description }, twitter: { title, description } };
}

export default function HomePage() {
  return <SiteHomePage />;
}