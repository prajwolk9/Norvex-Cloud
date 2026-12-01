"use client";

import Link from "next/link";
import { displayContent, skillLabel } from "@/lib/presentation";
import { PORTAL_SECTION_PATH, trainingPath } from "../portal-contract";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import { trainingState } from "../portal-view";
import PortalMaterials from "./PortalMaterials";

export default function PortalLearningSection() {
  const { data, busy, language, t, acknowledge } = usePortalWorkspace();
  if (!data) return null;

  const materials = data.assessments
    .filter((a) => a.kind !== "trial" && a.materials.length > 0);
  const learningDone = (id: string, version: number) =>
    data.learningProgress.find(
      (p) => p.assessmentId === id && p.version === version,
    );

  const assigned = data.invitations.filter((item) => item.directAssigned && trainingState(item, data).available);

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Learning center", "学习中心")}</h2>
        <p className="rbp-muted">
          {t(
            "Read materials from published skills assessments. Project-specific materials are available in each training assignment.",
            "在这里查阅已发布能力测评的学习材料。项目专项资料在对应培训中查看。",
          )}
        </p>
      </header>

      {assigned.length > 0 && (
        <section className="rbp-card">
          <h3>{t("My training materials", "我的培训材料")}</h3>
          <ul className="rbp-work-list">
            {assigned.map((item) => (
              <li key={item.id}>
                <strong>{displayContent(item.projectTitle, language)}</strong>
                <Link className="rbp-btn rbp-btn-sm" href={trainingPath(item.id)}>{t("Open training materials", "打开培训材料")}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {materials.length === 0 ? (
        <section className="rbp-card">
          <p className="rbp-muted">
            {t(
              "No learning materials are available yet. They appear when assessments with materials are published.",
              "暂无学习材料；测评发布并附带材料后会显示在此。",
            )}
          </p>
        </section>
      ) : (
        <div className="rbp-assessment-grid">
          {materials.map((a) => {
            const done = learningDone(a.id, a.version);
            return (
              <article key={a.id} className="rbp-card">
                <span className="rbp-tag">{skillLabel(a.skill, language)}</span>
                <h3>{displayContent(a.title, language)}</h3>
                <PortalMaterials materials={a.materials} />
                <div className="rbp-row">
                  {data.user.emailVerified && (
                    <button
                      type="button"
                      className="rbp-btn rbp-btn-primary"
                      disabled={busy || !!done}
                      onClick={() => acknowledge(a.id, a.version)}
                    >
                      {done
                        ? t("Materials acknowledged", "已确认阅读")
                        : t("I have read the materials", "我已阅读学习材料")}
                    </button>
                  )}
                  <Link className="rbp-btn" href={PORTAL_SECTION_PATH.assessments}>
                    {t("Go to assessments", "前往能力测评")}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}