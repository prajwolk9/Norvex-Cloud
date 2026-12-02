"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { OpportunityPhase, Profile, Qualification } from "@/lib/types";
import { skillLabel, statusLabel, systemText } from "@/lib/presentation";
import { useSiteLanguage } from "../useSiteLanguage";
import "../recruitment-panel.css";
import {
  filterOpportunities,
  filterApplicants,
  generateApplicantsCsv,
  type EnrichedApplicant,
  type PositionStatusFilter,
  type QualificationFilter,
} from "@/lib/recruitment-filter";

type Person = { id:string; name:string; email:string; role:string; emailVerified:boolean; profile:Profile|null; qualifications:Qualification[] };
type Status = "draft"|"open"|"closed";
type Opportunity = { id:string; title:string; summary:string; description:string; requirements:string; skill:string; location:string; languages:string; commitment:string; compensation:string; status:Status; phase?:OpportunityPhase; createdAt:string; updatedAt:string };
type Application = { id:string; userId:string; opportunityId:string; createdAt:string };
type FormState = { title:string; summary:string; description:string; requirements:string; skill:string; location:string; languages:string; commitment:string; compensation:string; status:Status; phase:string };

const emptyForm = ():FormState => ({title:"",summary:"",description:"",requirements:"",skill:"",location:"",languages:"",commitment:"",compensation:"",status:"draft",phase:""});
const toForm = (o:Opportunity):FormState => ({title:o.title,summary:o.summary,description:o.description,requirements:o.requirements,skill:o.skill,location:o.location,languages:o.languages,commitment:o.commitment,compensation:o.compensation,status:o.status,phase:o.phase??""});
const sameForm = (a:FormState,b:FormState) => Object.keys(a).every(k=>a[k as keyof FormState]===b[k as keyof FormState]);
const limits:Record<string,number> = {title:180,summary:500,description:6000,requirements:6000,skill:100,location:200,languages:200,commitment:500,compensation:1000};

export default function RecruitmentPanel({people,onViewPerson}:{people:Person[];onViewPerson:(id:string)=>void}) {
  const {language} = useSiteLanguage("en");
  const zh = language === "zh";
  const t = (en:string, cn:string) => zh ? cn : en;
  const [jobs,setJobs] = useState<Opportunity[]|null>(null);
  const [apps,setApps] = useState<Application[]>([]);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [stale,setStale] = useState(false);
  const [editingId,setEditingId] = useState("");
  const [editorOpen,setEditorOpen] = useState(false);
  const [form,setForm] = useState<FormState>(emptyForm());
  const [baseline,setBaseline] = useState<FormState>(emptyForm());
  const dirty = !sameForm(form,baseline);

  // Position filters
  const [jobSearch, setJobSearch] = useState("");
  const [jobStatus, setJobStatus] = useState<PositionStatusFilter>("all");

  // Selected position & applicant filters
  const [selectedJobId, setSelectedJobId] = useState("");
  const [applicantSearch, setApplicantSearch] = useState("");
  const [applicantQual, setApplicantQual] = useState<QualificationFilter>("all");

  useEffect(()=>{
    if(!dirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);

  const load = useCallback(async () => {
    const data = await api<{opportunities:Opportunity[];applications:Application[]}>("/admin/opportunities");
    setJobs(data.opportunities);
    setApps(data.applications);
    setStale(false);
  },[]);
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const data = await api<{opportunities:Opportunity[];applications:Application[]}>("/admin/opportunities");
        if (!active) return;
        setJobs(data.opportunities);
        setApps(data.applications);
        setStale(false);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      }
    }
    void boot();
    return () => {
      active = false;
    };
  }, []);

  const statusText = (s:Status) => s==="open"?t("Open","开放中"):s==="closed"?t("Closed","已关闭"):t("Draft","草稿");

  function focusEditor() {
    requestAnimationFrame(() => document.getElementById("nc-position-editor-title")?.focus());
  }

  function closeEditor() {
    if (dirty && !window.confirm(t("Discard unsaved changes in the editor?","放弃编辑器中未保存的更改？"))) return;
    setEditorOpen(false);
    setEditingId("");
    setForm(emptyForm());
    setBaseline(emptyForm());
    setError("");
    requestAnimationFrame(() => document.getElementById("nc-new-position")?.focus());
  }

  function startEdit(o:Opportunity) {
    if (editorOpen && editingId === o.id) { focusEditor(); return; }
    if (dirty && !window.confirm(t("Discard unsaved changes in the editor?","放弃编辑器中未保存的更改？"))) return;
    setEditorOpen(true);
    setEditingId(o.id);
    focusEditor();
    setSelectedJobId(o.id);
    setForm(toForm(o));
    setBaseline(toForm(o));
    setError(""); setNotice("");
  }
  function startCreate() {
    if (editorOpen && !editingId) { focusEditor(); return; }
    if (dirty && !window.confirm(t("Discard unsaved changes in the editor?","放弃编辑器中未保存的更改？"))) return;
    setEditorOpen(true);
    setEditingId("");
    setForm(emptyForm());
    setBaseline(emptyForm());
    setError(""); setNotice("");
    focusEditor();
  }
  const set = (field:keyof FormState, value:string) => setForm(f=>({...f,[field]:value}));

  function exportMatchingCsv(o: Opportunity, matchingApplicants: EnrichedApplicant[]) {
    const csvContent = generateApplicantsCsv(matchingApplicants, o.title, { locale: language });
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeTitle = o.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "applicants";
    a.download = `applicants-${safeTitle}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(""); setNotice(""); setBusy(true);
    try {
      const saved = await api<{opportunity:Opportunity}>(editingId?"/admin/opportunities/"+encodeURIComponent(editingId):"/admin/opportunities",form,editingId?"PATCH":"POST");
      setEditingId(saved.opportunity.id);
      setSelectedJobId(saved.opportunity.id);
      setForm(toForm(saved.opportunity));
      setBaseline(toForm(saved.opportunity));
      setJobs(js=>js?.some(o=>o.id===saved.opportunity.id)?js.map(o=>o.id===saved.opportunity.id?saved.opportunity:o):[saved.opportunity,...(js??[])]);
      setNotice(editingId?t("Position updated.","职位已更新。"):t("Position created.","职位已创建。"));
      try { await load(); } catch { setStale(true); }
    } catch(e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function changeStatus(o:Opportunity, status:Status) {
    if (busy) return;
    if (editingId===o.id && dirty) {
      setError(t("Save or discard your edits before changing the position status.","请先保存或放弃修改，再调整职位状态。"));
      return;
    }
    setError(""); setNotice(""); setBusy(true);
    try {
      const saved = await api<{opportunity:Opportunity}>("/admin/opportunities/"+encodeURIComponent(o.id)+"/state",{status},"POST");
      setJobs(js=>js?js.map(j=>j.id===saved.opportunity.id?saved.opportunity:j):[saved.opportunity]);
      if (editingId===o.id) { setForm(toForm(saved.opportunity)); setBaseline(toForm(saved.opportunity)); }
      setNotice(status==="open"?t("Position published; it is now visible to candidates.","职位已发布，候选人可见。"):t("Position closed; submitted applications are kept.","职位已关闭；已提交的意向保留不变。"));
      try { await load(); } catch { setStale(true); }
    } catch(e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function retryLoad() {
    setError(""); setBusy(true);
    try { await load(); setStale(false); }
    catch(e) { setStale(true); setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const fields:[keyof FormState,string,"input"|"textarea"][] = [
    ["title",t("Title","标题"),"input"],
    ["summary",t("Summary","摘要"),"textarea"],
    ["description",t("Description","职位描述"),"textarea"],
    ["requirements",t("Requirements","任职要求"),"textarea"],
    ["skill",t("Skill","技能"),"input"],
    ["location",t("Location","地点"),"input"],
    ["languages",t("Languages","语言"),"input"],
    ["commitment",t("Commitment","投入时间"),"textarea"],
    ["compensation",t("Compensation","报酬说明"),"textarea"],
  ];

  if (!jobs) return error ? <div className="rbp-card"><p role="alert">{systemText(error,language)}</p><button type="button" className="rbp-btn" onClick={()=>{setError("");load().catch(e=>setError(e instanceof Error ? e.message : String(e)));}}>{t("Try again","重试")}</button></div> : <p role="status">{t("Loading recruitment…","正在加载招募……")}</p>;

  const filteredJobs = filterOpportunities(jobs, { search: jobSearch, status: jobStatus });
  const activeJob = filteredJobs.find(j => j.id === selectedJobId) ?? filteredJobs[0];
  const boardStatuses = (["draft", "open", "closed"] as const).filter(status => jobStatus === "all" || jobStatus === status);

  return <div className="rbp-recruitment">
    {error && <div className="rbp-status-line rbp-status-line--danger" role="alert">{systemText(error, language)}</div>}
    {notice && <div className="rbp-status-line rbp-status-line--ok" role="status">{systemText(notice, language)}</div>}
    {stale && <div className="rbp-status-line rbp-status-line--ok" role="status">{t("Saved, but refreshing the latest positions failed.","已保存，但刷新最新职位数据失败。")} <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={retryLoad}>{t("Retry refresh","重试刷新")}</button></div>}
    <section className="rbp-card nc-admin-toolbar-panel">
        <div className="rbp-recruitment-head">
          <h2>{t("Positions","职位")}</h2>
          <button type="button" id="nc-new-position" className="rbp-btn rbp-btn-primary" aria-expanded={editorOpen && !editingId} disabled={busy} onClick={startCreate}>{t("New position","新建职位")}</button>
        </div>

        <div className="rbp-recruitment-filters" role="group" aria-label={t("Filter positions", "筛选职位")}>
          <label className="rbp-field">
            <span>{t("Search positions", "搜索职位")}</span>
            <input
              type="search"
              maxLength={200}
              value={jobSearch}
              onChange={e => setJobSearch(e.target.value)}
              placeholder={t("Title, skill, summary…", "标题、技能、摘要…")}
            />
          </label>
          <label className="rbp-field">
            <span>{t("Status", "状态")}</span>
            <select
              value={jobStatus}
              onChange={e => setJobStatus(e.target.value as PositionStatusFilter)}
            >
              <option value="all">{t("All statuses", "全部状态")}</option>
              <option value="draft">{statusText("draft")}</option>
              <option value="open">{statusText("open")}</option>
              <option value="closed">{statusText("closed")}</option>
            </select>
          </label>
          {(jobSearch || jobStatus !== "all") && (
            <button
              type="button"
              className="rbp-btn rbp-btn-sm rbp-recruitment-clear"
              onClick={() => { setJobSearch(""); setJobStatus("all"); }}
            >
              {t("Clear filters", "清除筛选")}
            </button>
          )}
        </div>

        <p className="rbp-muted">
          {t("Showing", "显示")} {filteredJobs.length} / {jobs.length} {t("positions", "个职位")}
        </p>

    </section>
      {editorOpen && <form className="rbp-card rbp-recruitment-editor nc-admin-editor" onSubmit={submit}>
        <header className="nc-admin-section-head">
          <h2 id="nc-position-editor-title" tabIndex={-1}>{editingId?t("Edit position","编辑职位"):t("Create position","创建职位")}</h2>
          <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={closeEditor}>{t("Close editor","关闭编辑器")}</button>
        </header>
        <fieldset disabled={busy} className="rbp-recruitment-fields">
          {fields.map(([field,label,kind])=>(
            <label key={field} className={`rbp-field ${kind==="textarea"?"rbp-recruitment-wide":""}`}>
              <span>{label}</span>
              {kind==="textarea"
                ? <textarea required maxLength={limits[field]} value={form[field]} onChange={e=>set(field,e.target.value)} placeholder={field==="compensation"?t("Describe terms if applicable; no guaranteed work or income.","如有请注明条款；不保证任何工作或收入。"):undefined}/>
                : <input required maxLength={limits[field]} value={form[field]} onChange={e=>set(field,e.target.value)}/>}
            </label>
          ))}
          <label className="rbp-field">
            <span>{t("Stage (shown on the public page)","阶段（在公开页面显示）")}</span>
            <select value={form.phase} onChange={e=>set("phase",e.target.value)}>
              <option value="">{t("Not set","未设置")}</option>
              <option value="upcoming">{t("Upcoming","即将开始")}</option>
              <option value="ongoing">{t("Ongoing","进行中")}</option>
              <option value="on_hold">{t("On hold","暂停中")}</option>
              <option value="completed">{t("Completed","已完成")}</option>
            </select>
          </label>
          <label className="rbp-field">
            <span>{t("Status","状态")}</span>
            <select value={form.status} onChange={e=>set("status",e.target.value)}>
              <option value="draft">{statusText("draft")}</option>
              <option value="open">{statusText("open")}</option>
              <option value="closed">{statusText("closed")}</option>
            </select>
          </label>
        </fieldset>
        <div className="rbp-row rbp-recruitment-actions">
          <button type="submit" className="rbp-btn rbp-btn-primary" disabled={busy}>{editingId?t("Save changes","保存更改"):t("Create","创建")}</button>
          {dirty && <button type="button" className="rbp-btn" disabled={busy} onClick={()=>{setForm(baseline);setError("");setNotice("");}}>{t("Discard changes","放弃修改")}</button>}
        </div>
      </form>}
    <div className="nc-admin-position-board">
      {boardStatuses.map(status => {
        const positions = filteredJobs.filter(o => o.status === status);
        return <section className="nc-admin-board-column" aria-label={statusText(status)} key={status}>
          <header className="nc-admin-section-head"><h2>{statusText(status)}</h2><span className="nc-admin-status" data-status={status}>{positions.length}</span></header>
          {positions.length === 0 ? <p className="nc-hint">{t("No matching positions.","没有符合条件的职位。")}</p> :
            <ul className="rbp-recruitment-list">
              {positions.map(o => {
                const isSelected = o.id === activeJob?.id;
                const applications = apps.filter(a => a.opportunityId === o.id);
                return <li className={`rbp-recruitment-item ${isSelected ? "is-selected" : ""}`} key={o.id}>
                  <button type="button" className="rbp-recruitment-select" aria-pressed={isSelected} disabled={busy} onClick={() => {
                    setSelectedJobId(o.id);
                    requestAnimationFrame(() => document.getElementById("nc-position-detail")?.focus());
                  }}>
                    <strong>{o.title}</strong>
                    <span>{skillLabel(o.skill, language)} · {applications.length} {t("applications","份意向")}</span>
                  </button>
                </li>;
              })}
            </ul>}
        </section>;
      })}
    </div>
    {activeJob && <section className="rbp-card nc-admin-position-detail" id="nc-position-detail" tabIndex={-1} aria-label={activeJob.title}>
      <header className="nc-admin-section-head">
        <h2>{activeJob.title}</h2>
        <div className="nc-admin-toolbar">
          <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => startEdit(activeJob)}>{t("Edit position","编辑职位")}</button>
          <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => changeStatus(activeJob, activeJob.status === "open" ? "closed" : "open")}>{activeJob.status === "open" ? t("Close position","关闭职位") : t("Publish position","发布职位")}</button>
        </div>
      </header>
      <p>{activeJob.summary}</p>
      <dl className="nc-admin-position-fields">
        <div><dt>{t("Location","地点")}</dt><dd>{activeJob.location}</dd></div>
        <div><dt>{t("Languages","语言")}</dt><dd>{activeJob.languages}</dd></div>
        <div><dt>{t("Commitment","投入时间")}</dt><dd>{activeJob.commitment}</dd></div>
        <div><dt>{t("Compensation","报酬说明")}</dt><dd>{activeJob.compensation}</dd></div>
      </dl>
      <details>
        <summary>{t("Description and requirements","职位描述与任职要求")}</summary>
        <p className="nc-admin-multiline">{activeJob.description}</p>
        <p className="nc-admin-multiline">{activeJob.requirements}</p>
      </details>
        {(() => {
          const positionApps = apps.filter(a => a.opportunityId === activeJob.id);
          const matchingApplicants = filterApplicants(positionApps, people, activeJob.skill, { search: applicantSearch, qualification: applicantQual });
          return (
            <div className="rbp-recruitment-applicants" aria-label={t("Interested people","有意向的人才")}>
              <h3>{t("Interested people","有意向的人才")}</h3>
              {positionApps.length === 0 ? (
                <p className="rbp-muted">{t("No applications yet.","暂无意向申请。")}</p>
              ) : (
                <>
                  <div className="rbp-recruitment-filters" role="group" aria-label={t("Filter applicants", "筛选报名者")}>
                    <label className="rbp-field">
                      <span>{t("Search applicant", "查找报名者")}</span>
                      <input
                        type="search"
                        maxLength={200}
                        value={applicantSearch}
                        onChange={e => setApplicantSearch(e.target.value)}
                        placeholder={t("Name or email", "姓名或邮箱")}
                      />
                    </label>
                    <label className="rbp-field">
                      <span>{t("Skill qualification", "技能资格")}</span>
                      <select
                        value={applicantQual}
                        onChange={e => setApplicantQual(e.target.value as QualificationFilter)}
                      >
                        <option value="all">{t("All qualifications", "全部资格")}</option>
                        <option value="qualified">{t("Qualified", "已具备")}</option>
                        <option value="needs_improvement">{t("Needs improvement", "需提升")}</option>
                        <option value="unassessed">{t("No record / unassessed", "无资质记录 / 未测评")}</option>
                      </select>
                    </label>
                    <div className="rbp-recruitment-filter-actions">
                      {(applicantSearch || applicantQual !== "all") && (
                        <button
                          type="button"
                          className="rbp-btn rbp-btn-sm rbp-recruitment-clear"
                          onClick={() => { setApplicantSearch(""); setApplicantQual("all"); }}
                        >
                          {t("Clear filters", "清除筛选")}
                        </button>
                      )}
                      <button
                        type="button"
                        className="rbp-btn rbp-btn-sm"
                        disabled={busy || matchingApplicants.length === 0}
                        onClick={() => exportMatchingCsv(activeJob, matchingApplicants)}
                      >
                        {t("Export matching CSV", "导出匹配报名者 CSV")}
                      </button>
                    </div>
                  </div>
                  <p className="rbp-muted">
                    {t("Showing", "显示")} {matchingApplicants.length} / {positionApps.length} {t("applicants", "位报名者")}
                  </p>
                  <ul className="rbp-recruitment-applicant-list">
                    {matchingApplicants.length === 0 ? (
                      <li className="rbp-muted">{t("No applicants match the filter.", "没有符合条件的意向人选。")}</li>
                    ) : (
                      matchingApplicants.map(({ application: a, person, qualification: qual }) => (
                        <li className="rbp-recruitment-person" key={a.id}>
                          <span>
                            {person?.name || t("Account unavailable","账户暂不可用")}
                            {person?.email ? ` (${person.email})` : ""} ·{" "}
                            {qual ? `${skillLabel(qual.skill, language)} (${statusLabel(qual.status, language)})` : t("No qualification record for this skill","该技能暂无资质记录")} ·{" "}
                            {new Date(a.createdAt).toLocaleDateString(zh ? "zh-CN" : "en-US")}
                          </span>
                          {person?.role === 'candidate' && (
                            <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => onViewPerson(person.id)}>
                              {t("View profile","查看资料")}
                            </button>
                          )}
                        </li>
                      ))
                    )}
                  </ul>
                </>
              )}
            </div>
          );
        })()}

        <p className="rbp-muted rbp-boundary-note">{t("Expressing interest is separate from assessments and project invitations; no skill, assignment or income is granted.","表达意向与测评、项目邀请相互独立，不会授予技能、任务或收入。")}</p>
    </section>}
  </div>;
}