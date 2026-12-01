"use client";

import type { ReactNode } from "react";
import PublicNav from "./PublicNav";
import SiteFooter from "./SiteFooter";
import "../candidate.css";
import "../public-pages.css";
import "./info-pages.css";

export default function InfoShell({ children }: { children: ReactNode }) {
  return (
    <div className="rb-public-page">
      <PublicNav variant="talent" />
      <main className="nc-candidate ip-main">{children}</main>
      <SiteFooter />
    </div>
  );
}