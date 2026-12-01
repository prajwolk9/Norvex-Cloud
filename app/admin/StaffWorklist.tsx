"use client";

import { useState, type ReactNode } from "react";

export type StaffTask = {
  id: string;
  title: string;
  type: string;
  detail: string;
  date?: string;
  simulation: boolean;
  assigned: boolean;
  unassigned: boolean;
  actionable: boolean;
  action: string;
};
type Scope = "all" | "mine" | "unassigned";
type Props = {
  tasks: StaffTask[];
  qa: boolean;
  busy: boolean;
  t: (en: string, zh: string) => string;
  language: "en" | "zh";
  onOpen: (key: string) => void;
  references: ReactNode;
};

export default function StaffWorklist({tasks,qa,busy,t,language,onOpen,references}:Props) {
  const [scope,setScope] = useState<Scope>(qa ? "mine" : "all");
  const [expanded,setExpanded] = useState(false);
  const ordered = [...tasks].sort((a,b) => {
    const priority = qa ? Number(b.assigned) - Number(a.assigned) : Number(b.unassigned) - Number(a.unassigned);
    return priority || (a.date ?? "\uffff").localeCompare(b.date ?? "\uffff");
  });
  const own=ordered.filter(task=>task.assigned);
  const unassigned=ordered.filter(task=>task.unassigned);
  const visible=scope==="mine" ? own : scope==="unassigned" ? unassigned : ordered;
  const filters:Array<{key:Scope;text:string;total:number}> = qa ? [
    {key:"mine",text:t("Assigned to me","分配给我"),total:own.length},
    {key:"all",text:t("All pending","全部待审"),total:ordered.length},
  ] : [
    {key:"all",text:t("All pending","全部待审"),total:ordered.length},
    {key:"unassigned",text:t("Unassigned","未指派"),total:unassigned.length},
    {key:"mine",text:t("Assigned to me","分配给我"),total:own.length},
  ];
  const dateFormat = new Intl.DateTimeFormat(language==="zh"?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
  return <div className="nc-admin-dashboard staff-workspace">
    <section className="nc-card staff-worklist" aria-labelledby="staff-list-heading">
      <div className="staff-section-title">
        <h2 id="staff-list-heading">{qa ? t("Review worklist","审核待办") : t("Pending work","待办事项")}</h2>
        <span>{t(`${visible.length} submissions`,`${visible.length} 份答卷`)}</span>
      </div>
      <div className="staff-filters" role="group" aria-label={t("Filter worklist","筛选待办")}>
        {filters.map(filter=><button type="button" className="rbp-btn" key={filter.key} aria-pressed={scope===filter.key}
          onClick={()=>{setScope(filter.key);setExpanded(false);}}>{filter.text} <span>{filter.total}</span></button>)}
      </div>
      {qa && scope === "all" && <p className="staff-queue-note">{t("You can score submissions assigned to you and view the others.", "已指派给你的答卷可以评分，其余答卷可查看。")}</p>}
      {visible.length===0 ? <div className="staff-empty" role="status">
        <strong>{scope==="mine" ? t("Nothing assigned to you yet","目前没有分配给你的待审答卷") :
          scope==="unassigned" ? t("All pending submissions have a reviewer","待审答卷均已指派") :
          t("No pending submissions","目前没有待评审答卷")}</strong>
        {scope!=="all" && ordered.length>0 && <button type="button" className="rbp-btn rbp-btn-sm" onClick={()=>setScope("all")}>{t("See all pending submissions","查看全部待审答卷")}</button>}
      </div> : <ul className="staff-task-list">
        {visible.slice(0,expanded ? visible.length : 6).map(task=>{
          const date=task.date ? new Date(task.date) : null;
          return <li key={task.id}>
            <div className="staff-task-body">
              <span className="opus-tag" data-tone={task.simulation?"purple":"blue"}>{task.type}</span>
              <div><strong>{task.title}</strong><small>{task.detail}{date && !Number.isNaN(date.valueOf()) && <> · <time dateTime={task.date}>{dateFormat.format(date)}</time></>}</small></div>
            </div>
            <button type="button" className={`rbp-btn rbp-btn-sm${task.id===visible[0].id&&task.actionable?" rbp-btn-primary":""}`} disabled={busy}
              onClick={()=>onOpen(task.id)}>{task.action}</button>
          </li>;
        })}
      </ul>}
      {visible.length>6 && <button type="button" className="rbp-btn rbp-btn-sm staff-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? t("Show fewer","收起") : t(`Show ${visible.length-6} more`,`再显示 ${visible.length-6} 份`)}
      </button>}
    </section>
    <aside className="staff-reference" aria-label={qa?t("Review queues","审核队列"):t("Operations shortcuts","运营入口")}>{references}</aside>
  </div>;
}
