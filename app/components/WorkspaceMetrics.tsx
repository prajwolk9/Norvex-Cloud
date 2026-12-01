"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function WorkspaceMetrics() {
  const pathname = usePathname();

  useEffect(() => {
    let workspace: HTMLElement | null = null;
    let header: HTMLElement | null = null;
    const update = () => {
      if (!workspace || !header) return;
      const height = `${Math.ceil(header.getBoundingClientRect().height)}px`;
      if (workspace.style.getPropertyValue("--ws-header-offset") !== height) {
        workspace.style.setProperty("--ws-header-offset", height);
      }
    };
    const resize = new ResizeObserver(update);
    const attach = () => {
      const next = document.querySelector<HTMLElement>(".nc-workspace-portal > .nc-admin-header, .nc-workspace-admin > .nc-admin-header");
      if (next === header) return;
      resize.disconnect();
      workspace?.style.removeProperty("--ws-header-offset");
      header = next;
      workspace = next?.closest<HTMLElement>("main") || null;
      if (header) resize.observe(header);
      update();
    };
    attach();
    const changes = new MutationObserver(attach);
    changes.observe(document.body, { childList: true, subtree: true });
    return () => {
      changes.disconnect();
      resize.disconnect();
      workspace?.style.removeProperty("--ws-header-offset");
    };
  }, [pathname]);

  return null;
}
