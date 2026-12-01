import { cookies } from "next/headers";
import PortalWorkspace from "./PortalWorkspace";
import "../candidate.css";
import "../admin.css";
import "../portal-adaptation.css";
import "../portal-workspace-ui.css";
import "../opus-workspace.css";

export async function generateMetadata() {
  const lang = (await cookies()).get("site-language")?.value;
  return {
    title: lang === "zh" ? "人员中心" : "My workspace",
  };
}

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalWorkspace>{children}</PortalWorkspace>;
}
