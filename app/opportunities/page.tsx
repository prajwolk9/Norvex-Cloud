"use client";

import SiteFooter from "../components/SiteFooter";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { systemText, skillLabel } from "@/lib/presentation";
import type { DashboardResponse, MyApplication, Opportunity } from "@/lib/types";
import { useSession } from "../useSession";
import { useSiteBrand } from "../SiteBrandProvider";
import WorkspaceLinks from "../components/WorkspaceLinks";
import PublicNav from "../components/PublicNav";
import LoadingState from "@/app/components/LoadingState";
import { useSiteLanguage } from "../useSiteLanguage";
import "../candidate.css";
import "../public-pages.css";
import "./opportunities-meta.css";

type Loaded<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error" } | { state: "idle" };

export default function OpportunitiesPage() {
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const brand = useSiteBrand();

  const session = useSession();
  const { status: sessionStatus, user, refresh: refreshSession } = session;

  const [list, setList] = useState<Loaded<Opportunity[]>>({ state: "loading" });
  const [dash, setDash] = useState<Loaded<DashboardResponse>>({ state: "idle" });
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const [stage, setStage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [applyError, setApplyError] = useState("");
  const focusedOpportunity = useRef("");
  const [detail, setDetail] = useState<Opportunity | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Open or close the native dialog, and stop the page behind it from scrolling.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (detail && !dialog.open) dialog.showModal();
    if (!detail && dialog.open) dialog.close();
    document.body.style.overflow = detail ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [detail]);

  useEffect(() => {
    if (list.state !== "ready") return;
    const target = window.location.hash.slice(1);
    if (!target.startsWith("opportunity-") || focusedOpportunity.current === target) return;
    const frame = requestAnimationFrame(() => {
      const card = document.getElementById(target);
      if (card) {
        card.scrollIntoView({ block: "start" });
        focusedOpportunity.current = target;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [list]);

  // Load opportunities when session confirms a signed-in user without calling setState synchronously in effect body
  useEffect(() => {
    let active = true;
    if (sessionStatus === "ready") {
      api<{ opportunities: Opportunity[] }>("/opportunities/all")
        .then((r) => {
          if (active) setList({ state: "ready", data: r.opportunities });
        })
        .catch(() => {
          if (active) setList({ state: "error" });
        });
    }
    return () => {
      active = false;
    };
  }, [sessionStatus, user]);

  // Load / invalidate candidate applications when session user/role changes without calling setState synchronously in effect body
  useEffect(() => {
    let active = true;
    if (sessionStatus === "ready" && user?.role === "candidate") {
      api<DashboardResponse>("/dashboard")
        .then((d) => {
          if (active) setDash({ state: "ready", data: d });
        })
        .catch(() => {
          if (active) setDash({ state: "error" });
        });
    } else {
      queueMicrotask(() => {
        if (active) setDash({ state: "idle" });
      });
    }
    return () => {
      active = false;
    };
  }, [sessionStatus, user]);

  const refreshList = useCallback(() => {
    setList({ state: "loading" });
    api<{ opportunities: Opportunity[] }>("/opportunities/all")
      .then((r) => setList({ state: "ready", data: r.opportunities }))
      .catch(() => setList({ state: "error" }));
  }, []);

  const refreshDash = useCallback(() => {
    setDash({ state: "loading" });
    api<DashboardResponse>("/dashboard")
      .then((d) => setDash({ state: "ready", data: d }))
      .catch(() => setDash({ state: "error" }));
  }, []);

  function apply(opportunity: Opportunity) {
    setBusy(opportunity.id);
    setApplyError("");
    api<{ application: MyApplication }>(`/opportunities/${opportunity.id}/apply`, {})
      .then(() => {
        setBusy(null);
        refreshList();
        refreshDash();
      })
      .catch((error) => {
        setBusy(null);
        setApplyError(error instanceof Error ? error.message : String(error));
        refreshList();
        refreshDash();
      });
  }

  const stageLabels: Record<string, string> = {
    ongoing: t("Ongoing", "进行中"),
    upcoming: t("Upcoming", "即将开始"),
    on_hold: t("On hold", "暂停中"),
    completed: t("Completed", "已完成"),
    open: t("Open", "开放中"),
    closed: t("Closed", "已关闭"),
  };
  const stageOrder: Record<string, number> = { ongoing: 0, open: 0, upcoming: 1, on_hold: 2, completed: 3, closed: 3 };
  const stageKey = (o: Opportunity) => o.phase ?? o.status;
  const opportunities = (list.state === "ready" ? [...list.data] : []).sort(
    (a, b) => (stageOrder[stageKey(a)] ?? 3) - (stageOrder[stageKey(b)] ?? 3)
  );
  const skills = Array.from(new Set(opportunities.map((o) => o.skill))).sort();
  const needle = query.trim().toLowerCase();
  const filtered = opportunities.filter(
    (o) =>
      (!needle || `${o.title} ${o.summary} ${o.location}`.toLowerCase().includes(needle)) &&
      (!skill || o.skill === skill) &&
      (!stage || stageKey(o) === stage)
  );
  const applications =
    dash.state === "ready"
      ? new Map(dash.data.applications.map((a) => [a.opportunityId, a]))
      : new Map<string, MyApplication>();
  const hasApplied = applications.size > 0;

  function metaList(o: Opportunity) {
    return (
        <dl className="nc-opp-meta">
          <div>
            <dt>{t("Skill", "技能")}</dt>
            <dd>{skillLabel(o.skill, language)}</dd>
          </div>
          <div>
            <dt>{t("Location", "地点")}</dt>
            <dd>{o.location}</dd>
          </div>
          <div>
            <dt>{t("Languages", "语言")}</dt>
            <dd>{o.languages}</dd>
          </div>
          <div>
            <dt>{t("Commitment", "投入")}</dt>
            <dd>{o.commitment}</dd>
          </div>
          <div>
            <dt>{t("Compensation", "报酬说明")}</dt>
            <dd>{o.compensation}</dd>
          </div>
        </dl>
    );
  }

  function controls(o: Opportunity) {
    if (o.status !== "open")
      return (
        <small className="nc-stage-note">
          {stageKey(o) === "on_hold"
            ? t("This project is on hold and not accepting applications right now.", "该项目目前暂停，暂不接受报名。")
            : stageKey(o) === "completed"
              ? t("This project has been completed.", "该项目已完成。")
              : t("This project is not accepting applications.", "该项目暂不接受报名。")}
        </small>
      );
    if (sessionStatus === "loading") return <small>{t("Loading…", "加载中…")}</small>;
    if (sessionStatus === "error")
      return (
        <>
          <small>{t("Could not load your session.", "无法获取登录状态。")}</small>
          <button
            type="button"
            className="nc-button nc-button-secondary"
            onClick={() => {
              void refreshSession();
            }}
          >
            {t("Retry", "重试")}
          </button>
        </>
      );
    if (!user)
      return (
        <Link
          className="nc-button"
          href={"/login?mode=register&returnTo=" + encodeURIComponent("/opportunities#opportunity-" + o.id)}
        >
          {t("Create an account to apply", "注册后报名")} ↗
        </Link>
      );
    if (user.role !== "candidate")
      return (
        <Link className="nc-button nc-button-secondary" href="/admin">
          {user.role === "qa"
            ? t("Go to QA review workspace", "前往 QA 审核工作台")
            : t("Go to administration", "前往管理后台")}
        </Link>
      );
    if (dash.state === "loading") return <small>{t("Loading your applications…", "正在加载你的报名记录…")}</small>;
    if (dash.state === "error")
      return (
        <>
          <small>{t("Could not load your applications.", "无法加载你的报名记录。")}</small>
          <button type="button" className="nc-button nc-button-secondary" onClick={refreshDash}>
            {t("Retry", "重试")}
          </button>
        </>
      );
    if (dash.state !== "ready") return <small>{t("Loading your applications…", "正在加载你的报名记录…")}</small>;

    const mine = applications.get(o.id);
    if (mine)
      return (
        <span className="nc-applied">
          {t("Applied", "已报名")} · {new Date(mine.createdAt).toLocaleString(language === "zh" ? "zh-CN" : "en")}
        </span>
      );
    if (!user.emailVerified)
      return (
        <Link className="nc-button nc-button-secondary" href="/portal/profile">
          {t("Verify your email to apply", "验证邮箱后报名")} ↗
        </Link>
      );
    if (!dash.data.profileComplete)
      return (
        <Link className="nc-button nc-button-secondary" href="/portal/profile">
          {t("Complete your profile to apply", "完善档案后报名")} ↗
        </Link>
      );
    return (
      <button className="nc-button" disabled={busy !== null} onClick={() => apply(o)}>
        {busy === o.id ? t("Submitting…", "提交中…") : t("Submit interest", "报名意向")}
      </button>
    );
  }

  return (
    <div className="rb-public-page rb-opportunities-page">
      <PublicNav variant="talent" />

      <main className="nc-candidate nc-opportunities rb-opportunities-container">
        <section className="nc-hero">
          <p className="nc-eyebrow">{t("Recruitment", "项目招募")}</p>
          <h1>{t("Our projects", "我们的项目")}</h1>
          <p>
            {t(
              "Browse our current, upcoming and past data collection and annotation projects. To join a project, candidates complete training and a trial task first.",
              "浏览我们当前、即将开始和已完成的数据采集与标注项目。加入项目前，候选人需先完成培训和试做任务。"
            )}
          </p>
          <p>
            <Link href="/learn">{t("New to AI annotation? Take our free beginner lesson and practice quiz", "刚接触 AI 标注？试试我们的免费入门课程和练习题")} →</Link>
          </p>
          {hasApplied ? (
            <p>
              <Link href="/portal/messages#applications">{t("View your applications", "查看你的报名记录")} ↗</Link>
            </p>
          ) : null}
        </section>

        {applyError ? (
          <p className="nc-error" role="alert">
            {systemText(applyError, language)}
          </p>
        ) : null}

        {/* Loading state: never flash login gate */}
        {sessionStatus === "loading" ? <LoadingState embedded/> : null}

        {/* Error state: retry session without flashing login gate */}
        {sessionStatus === "error" ? (
          <section className="nc-card nc-note" role="alert">
            <h2>{t("Could not verify session", "无法验证登录状态")}</h2>
            <p>{t("A connection issue occurred while checking your account session.", "检查登录状态时发生网络异常，请重试。")}</p>
            <button
              type="button"
              className="nc-button"
              onClick={() => {
                void refreshSession();
              }}
            >
              {t("Retry", "重试")}
            </button>
          </section>
        ) : null}

        {/* Anyone can browse open opportunities; applying needs an account */}
        {sessionStatus === "ready" ? (
          list.state === "loading" ? (
            <LoadingState embedded/>
          ) : list.state === "error" ? (
            <section className="nc-card nc-note">
              <p>{t("We could not load the opportunities.", "我们无法加载招募机会列表。")}</p>
              <button type="button" className="nc-button" onClick={refreshList}>
                {t("Retry", "重试")}
              </button>
            </section>
          ) : opportunities.length === 0 ? (
            <section className="nc-card nc-note">
              <h2>{t("No open opportunities right now", "当前没有开放的招募机会")}</h2>
              <p>
                {t(
                  "New roles are posted as client needs arise. You can join the talent pool to prepare.",
                  "新的机会会随客户需求发布。你可以先加入人才库做准备。"
                )}
              </p>
              <Link
                className="nc-button"
                href={user ? (user.role === "candidate" ? "/portal" : "/admin") : "/login?mode=register"}
              >
                {user ? t("Open your workspace", "进入工作台") : t("Create an account", "创建账户")} ↗
              </Link>
            </section>
          ) : (
            <>
              <div className="nc-filter-bar">
                <input
                  type="search"
                  value={query}
                  placeholder={t("Search opportunities", "搜索招募机会")}
                  aria-label={t("Search opportunities", "搜索招募机会")}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <select
                  value={skill}
                  aria-label={t("Filter by skill", "按技能筛选")}
                  onChange={(event) => setSkill(event.target.value)}
                >
                  <option value="">{t("All skills", "全部技能")}</option>
                  {skills.map((item) => (
                    <option key={item} value={item}>
                      {skillLabel(item, language)}
                    </option>
                  ))}
                </select>
                <select value={stage} aria-label={t("Filter by stage", "按阶段筛选")} onChange={(event) => setStage(event.target.value)}>
                  <option value="">{t("All stages", "全部阶段")}</option>
                  <option value="ongoing">{stageLabels.ongoing}</option>
                  <option value="upcoming">{stageLabels.upcoming}</option>
                  <option value="on_hold">{stageLabels.on_hold}</option>
                  <option value="completed">{stageLabels.completed}</option>
                </select>
                {query || skill || stage ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setSkill("");
                      setStage("");
                    }}
                  >
                    {t("Clear", "清除")}
                  </button>
                ) : null}
              </div>

              {filtered.length === 0 ? (
                <div className="nc-card" role="status">
                  <p>{t("No opportunities match your filters.", "没有符合筛选条件的招募机会。")}</p>
                  <button type="button" className="nc-button nc-button-secondary" onClick={()=>{setQuery("");setSkill("");setStage("");}}>{t("Reset filters","重置筛选")}</button>
                </div>
              ) : null}

              <div className="nc-opp-cards">
                {filtered.map((o) => (
                  <article className="nc-card" key={o.id} id={"opportunity-" + o.id}>
                    <span className={"nc-stage nc-stage--" + stageKey(o)}>{stageLabels[stageKey(o)] ?? stageKey(o)}</span>
                    <h2>{o.title}</h2>
                    <p className="nc-prewrap">{o.summary}</p>
                    {metaList(o)}
                    <button type="button" className="nc-detail-btn" onClick={() => setDetail(o)}>
                      {t("View details", "查看详情")} →
                    </button>
                    <div className="nc-apply-row">{controls(o)}</div>
                  </article>
                ))}
              </div>
            </>
          )
        ) : null}

        <dialog
          ref={dialogRef}
          className="nc-modal"
          aria-labelledby="nc-modal-title"
          onClose={() => setDetail(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setDetail(null);
          }}
        >
          {detail ? (
            <>
              <header className="nc-modal-head">
                <div>
                  <span className={"nc-stage nc-stage--" + stageKey(detail)}>{stageLabels[stageKey(detail)] ?? stageKey(detail)}</span>
                  <h2 id="nc-modal-title">{detail.title}</h2>
                </div>
                <button type="button" className="nc-modal-close" autoFocus aria-label={t("Close", "关闭")} onClick={() => setDetail(null)}>
                  ×
                </button>
              </header>
              <div className="nc-modal-body">
                <p className="nc-prewrap nc-modal-summary">{detail.summary}</p>
                {metaList(detail)}
                <h3>{t("Description", "描述")}</h3>
                <p className="nc-prewrap">{detail.description}</p>
                <h3>{t("Requirements", "要求")}</h3>
                <p className="nc-prewrap">{detail.requirements}</p>
              </div>
              <footer className="nc-modal-foot">
                <div className="nc-apply-row">{controls(detail)}</div>
                <button type="button" className="nc-button nc-button-secondary" onClick={() => setDetail(null)}>
                  {t("Close", "关闭")}
                </button>
              </footer>
            </>
          ) : null}
        </dialog>
      </main>
      <SiteFooter />
    </div>
  );
}