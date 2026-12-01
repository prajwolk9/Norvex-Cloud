import { notFound } from "next/navigation";
import { PORTAL_SECTIONS } from "../portal-contract";

export const dynamicParams = false;

export function generateStaticParams() {
  return PORTAL_SECTIONS.map((section) => ({ section }));
}

export default async function PortalSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!(PORTAL_SECTIONS as readonly string[]).includes(section)) notFound();
  return null;
}
