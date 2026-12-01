"use client";

import { systemText } from "@/lib/presentation";
import { usePortalWorkspace } from "../PortalWorkspaceContext";

export default function PortalAlerts() {
  const { error, notice, syncNeeded, busy, retrySync, language, t } =
    usePortalWorkspace();
  if (!error && !notice && !syncNeeded) return null;
  return (
    <div className="rbp-alerts">
      {error && (
        <p className="rbp-status-line rbp-status-line--danger" role="alert">
          {systemText(error, language)}
        </p>
      )}
      {notice && (
        <p className="rbp-status-line rbp-status-line--ok" role="status">
          {systemText(notice, language)}
        </p>
      )}
      {syncNeeded && (
        <p className="rbp-status-line rbp-status-line--warn" role="status">
          {t(
            "Your change was saved, but the latest lists could not be reloaded. Some sections may be out of date; retrying only reloads and does not repeat the saved change.",
            "修改已保存，但最新列表加载失败，部分区域可能未更新；“重试”仅重新加载，不会重复已保存的操作。",
          )}{" "}
          <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => void retrySync()}>
            {t("Retry", "重试")}
          </button>
        </p>
      )}
    </div>
  );
}