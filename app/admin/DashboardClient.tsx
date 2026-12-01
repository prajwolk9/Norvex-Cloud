"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { filterTalent } from "@/lib/talent-filter";
import type { TalentFilters } from "@/lib/talent-filter";
import { ENGAGEMENT_OPTIONS } from "@/lib/profile-catalog";
import type { AdminResponse as Data, Assessment, Attempt, Invitation, Question, Role } from "@/lib/types";
import { displayContent, systemText, statusLabel, skillLabel, feedbackText, roleLabel } from "@/lib/presentation";
import { useSiteLanguage } from "../useSiteLanguage";
import PublicNav from "../components/PublicNav";
import WorkspaceAccount, {
  WorkspaceSessionBarrier,
} from "../components/WorkspaceAccount";
import { sessionWorkspaceBlock } from "../../lib/account-presentation";
import { useSession } from "../useSession";
import RecruitmentPanel from "./RecruitmentPanel";
import StaffWorklist from "./StaffWorklist";
import ProfileDetails, { WorkPreferenceStats } from "./ProfileDetails";
import M034PublishPanel from "./M034PublishPanel";
import M034TrainingFrame from "../components/M034TrainingFrame";
import M034ReviewComments from "../components/M034ReviewComments";
import { isRetiredM034Demo } from "@/lib/m034/protocol";
import OpusAssessmentLibrary, { assessmentStatus, type AssessmentStatus, type AssessmentView } from "./OpusAssessmentLibrary";
import OpusAssessmentEditor, { type AssessmentEditorMode, type EditorForm } from "./OpusAssessmentEditor";
import "../admin.css";
import "../portal-adaptation.css";

type Person = Data["users"][number];
type Tab = "overview"|"access"|"people"|"assessments"|"training"|"marketplace";
type MarketplaceSubTab = "recruitment"|"projects";
type AssessmentsSubTab = AssessmentView;
type TrainingSubTab = "reviews"|"assign"|"library";
type ReviewFilter = "pending" | "mine" | "unassigned" | "graded" | "all";
type Editor = "skill" | "trial" | "m034" | "project";

const EMPTY_PROJECT = {title:"",description:"",skill:"",language:"",slots:1,incentive:"",trialAssessmentId:"",status:"open"};
const EMPTY_ROLES: Record<string, Role> = {};

const ROLE_ORDER: Role[] = ["admin", "manager", "qa", "candidate"];

function canonicalHash(
  nextTab: Tab,
  sub: {
    marketplaceSub: MarketplaceSubTab;
    assessmentsSub: AssessmentsSubTab;
    trainingSub: TrainingSubTab;
    isQa: boolean;
  },
): string {
  if (nextTab === "marketplace") {
    return sub.marketplaceSub === "projects" ? "projects" : "recruitment";
  }
  if (nextTab === "assessments") {
    return sub.isQa || sub.assessmentsSub === "reviews" ? "assessments-reviews" : sub.assessmentsSub === "metrics" ? "assessments-data" : "assessments";
  }
  if (nextTab === "training") {
    if (sub.isQa || sub.trainingSub === "reviews") return "training";
    return sub.trainingSub === "assign" ? "assign" : "training-library";
  }
  return nextTab;
}

const emptyQuestion = ():Question => ({id:crypto.randomUUID(),prompt:"",type:"text",maxPoints:100});
const emptyTrialForm = () => ({title:"",description:"",skill:"",passScore:70,maxAttempts:1,materialTitle:"",materialBody:"",materialUrl:""});

export default function DashboardClient() {
  const router = useRouter();
  const {language} = useSiteLanguage("en");
  const {status: sessionStatus, user: sessionUser} = useSession();
  const zh = language === "zh";
  const t = (en:string, cn:string) => zh ? cn : en;

  const [data,setData] = useState<Data|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);

  const [tab,setTab] = useState<Tab>("overview");
  const [marketplaceSubTab,setMarketplaceSubTab] = useState<MarketplaceSubTab>("recruitment");
  const [assessmentsSubTab,setAssessmentsSubTab] = useState<AssessmentsSubTab>("library");
  const [trainingSubTab,setTrainingSubTab] = useState<TrainingSubTab>("library");
  const [editor,setEditor] = useState<Editor | null>(null);
  const [marketplaceVisited,setMarketplaceVisited] = useState(false);

  const [search,setSearch] = useState("");
  const [countryFilter,setCountryFilter] = useState("");
  const [languageFilter,setLanguageFilter] = useState("");
  const [skillFilter,setSkillFilter] = useState("");
  const [qualificationFilter,setQualificationFilter] = useState<"any"|"qualified"|"needs_improvement"|"unassessed">("any");
  const [profileFilter,setProfileFilter] = useState<"any"|"complete"|"incomplete">("any");
  const [engagementFilter,setEngagementFilter] = useState<NonNullable<TalentFilters["engagement"]> | "">("");
  const [detail,setDetail] = useState("");

  const [accessSearch,setAccessSearch] = useState("");
  const [accessRoleFilter,setAccessRoleFilter] = useState<"all"|Role>("all");

  const [selected,setSelected] = useState("");
  const [reviewFilter,setReviewFilter] = useState<ReviewFilter>("pending");
  const [reviewAssessmentId,setReviewAssessmentId] = useState("");
  const [assessmentSearch,setAssessmentSearch] = useState("");
  const [assessmentKind,setAssessmentKind] = useState<"all"|"basic"|"professional">("all");
  const [assessmentAvailability,setAssessmentAvailability] = useState<AssessmentStatus>("all");
  const [trialSearch,setTrialSearch] = useState("");
  const [trialAvailability,setTrialAvailability] = useState<"all"|"published"|"withdrawn">("all");
  const [expandedTrial,setExpandedTrial] = useState("");
  const [projectSearch,setProjectSearch] = useState("");
  const [expandedProject,setExpandedProject] = useState("");
  const [scores,setScores] = useState<Record<string,string>>({});
  const [feedback,setFeedback] = useState("");
  const [reviewer,setReviewer] = useState("");

  const [skillMode,setSkillMode] = useState<AssessmentEditorMode | null>(null);
  const [skillDirty,setSkillDirty] = useState(false);
  const skillNavigation = useRef({dirty:false, hash:""});
  useEffect(() => {
    skillNavigation.current = {dirty:skillDirty, hash:window.location.hash};
  }, [skillDirty,skillMode]);
  const [trialAssessment,setTrialAssessment] = useState(emptyTrialForm);
  const [trialQuestions,setTrialQuestions] = useState<Question[]>([]);

  const [project,setProject] = useState(EMPTY_PROJECT);
  const [inviteProject,setInviteProject] = useState("");
  const [inviteUser,setInviteUser] = useState("");
  const [directProject,setDirectProject] = useState("");
  const [directUserSearch,setDirectUserSearch] = useState("");
  const [directUser,setDirectUser] = useState("");
  const [roles,setRoles] = useState<Record<string,Role>>(EMPTY_ROLES);
  const [accessVerification,setAccessVerification] = useState<"all"|"verified"|"unverified">("all");
  const [stale,setStale] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevTab = useRef<Tab|null>(null);

  const reviewDirty = Boolean(feedback.trim() || Object.values(scores).some(value => value !== ""));
  const editorDirty = {
    skill: skillDirty,
    trial: trialQuestions.length > 0 || JSON.stringify(trialAssessment) !== JSON.stringify(emptyTrialForm()),
    project: JSON.stringify(project) !== JSON.stringify(EMPTY_PROJECT),
    m034: false,
  };
  const hasEditorChanges = reviewDirty || Object.values(editorDirty).some(Boolean) || Object.keys(roles).length > 0;

  useEffect(()=>{
    if(!hasEditorChanges)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
  },[hasEditorChanges]);

  const applyHash = useCallback(() => {
    const currentHash = window.location.hash;
    if (skillNavigation.current.dirty && currentHash !== skillNavigation.current.hash &&
        !window.confirm(document.documentElement.lang.startsWith("zh")
          ? "修改尚未保存，确定离开编辑页？" : "Leave this editor without saving?")) {
      window.history.replaceState(null, "", skillNavigation.current.hash || "#assessments");
      return;
    }
    if (currentHash !== skillNavigation.current.hash) {
      skillNavigation.current = {dirty:false, hash:currentHash};
      setSkillDirty(false);
    }
    setEditor(null);
    setSkillMode(null);
    setReviewAssessmentId("");
    const hash = currentHash.slice(1).toLowerCase();
    const match = /^assessment-(edit|copy|preview)\/([a-z0-9_-]{1,100})$/.exec(hash);
    if (hash === "assessment-new" || match) {
      setTab("assessments");
      setAssessmentsSubTab("library");
      setEditor("skill");
      setSkillMode(match ? {kind: match[1] as "edit"|"copy"|"preview", id: match[2]} : {kind:"new"});
      return;
    }
    if (hash === "assessments-data") { setTab("assessments"); setAssessmentsSubTab("metrics"); return; }
    if (!hash || hash === "overview") { setTab("overview"); return; }
    if (hash === "access") { setTab("access"); return; }
    if (hash === "people") { setTab("people"); return; }
    if (hash === "assessments") { setTab("assessments"); setAssessmentsSubTab("library"); return; }
    if (hash === "assessments-reviews") { setTab("assessments"); setAssessmentsSubTab("reviews"); return; }
    if (hash === "training") { setTab("training"); setTrainingSubTab("reviews"); return; }
    if (hash === "assign") { setTab("training"); setTrainingSubTab("assign"); return; }
    if (hash === "training-library") { setTab("training"); setTrainingSubTab("library"); return; }
    if (hash === "reviews") { setTab("training"); setTrainingSubTab("reviews"); return; }
    if (hash === "marketplace") { setTab("marketplace"); setMarketplaceSubTab("recruitment"); return; }
    if (hash === "recruitment") { setTab("marketplace"); setMarketplaceSubTab("recruitment"); return; }
    if (hash === "projects") { setTab("marketplace"); setMarketplaceSubTab("projects"); }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) applyHash();
    });
    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
    return () => {
      active = false;
      window.removeEventListener("hashchange", applyHash);
      window.removeEventListener("popstate", applyHash);
    };
  }, [applyHash]);

  const refresh = useCallback(async () => {
    const me = await api<{user:{role:Role}|null;brand:{name:string}}>("/me");
    if (!me.user) { router.replace("/login"); return; }
    if (me.user.role === "candidate") { router.replace("/portal"); return; }
    setData(await api<Data>("/admin"));
    setStale(false);
  },[router]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await api<{user:{role:Role}|null;brand:{name:string}}>("/me");
        if (!me.user) {
          router.replace("/login");
          return;
        }
        if (me.user.role === "candidate") {
          router.replace("/portal");
          return;
        }
        const result = await api<Data>("/admin");
        if (active) {
          setData(result);
          setStale(false);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (prevTab.current === null) { prevTab.current = tab; return; }
    if (prevTab.current !== tab) { prevTab.current = tab; headingRef.current?.focus(); }
  },[tab]);

  // Keep the browser hash truthful when a role cannot access a deep-linked section.
  useEffect(() => {
    if (!data || typeof window === "undefined") return;
    const role = data.user.role;
    const allowed: Tab[] = role === "admin"
      ? ["overview","access","people","assessments","training","marketplace"]
      : role === "manager"
        ? ["overview","people","assessments","training","marketplace"]
        : ["overview","assessments","training"];
    const clampedTab = allowed.includes(tab) ? tab : "overview";
    const hash = window.location.hash.slice(1).toLowerCase();
    const qaForbiddenSubHash = role === "qa" && (hash === "assign" || hash === "training-library" || hash === "assessments-data" || hash.startsWith("assessment-"));
    if (clampedTab !== tab || qaForbiddenSubHash) {
      const nextHash = canonicalHash(clampedTab, {
        marketplaceSub: marketplaceSubTab,
        assessmentsSub: assessmentsSubTab,
        trainingSub: trainingSubTab,
        isQa: role === "qa",
      });
      if (window.location.hash !== "#" + nextHash) {
        window.history.replaceState(null, "", "#" + nextHash);
      }
    }
  }, [data, tab, marketplaceSubTab, assessmentsSubTab, trainingSubTab]);

  // Refresh workspace or redirect when /me reports a changed role for the same signed-in user.
  useEffect(() => {
    if (
      sessionStatus !== "ready" ||
      !sessionUser ||
      !data ||
      sessionUser.id !== data.user.id ||
      sessionUser.role === data.user.role
    ) {
      return;
    }
    if (sessionUser.role === "candidate") {
      router.replace("/portal");
      return;
    }
    let active = true;
    void (async () => {
      try {
        const next = await api<Data>("/admin");
        if (!active) return;
        setData(next);
        setStale(false);
        setSelected("");
        setScores({});
        setFeedback("");
        setReviewer("");
        setReviewFilter("pending");
        setMarketplaceVisited(false);
        setEditor(null);
        setSkillMode(null);
        setSkillDirty(false);
        setRoles(EMPTY_ROLES);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      active = false;
    };
  }, [sessionStatus, sessionUser, data, router]);

  const sessionBlock = sessionWorkspaceBlock(data?.user.id, sessionStatus, sessionUser);
  const barrierReason = sessionBlock === "none" ? null : sessionBlock;
  const workspaceFrozen = barrierReason !== null;

  function pushHash(nextHash: string) {
    if (typeof window === "undefined") return;
    const target = "#" + nextHash;
    if (window.location.hash !== target) {
      window.history.pushState(null, "", target);
    }
  }

  function navigateTab(
    nextTab: Tab,
    options?: {
      marketplaceSub?: MarketplaceSubTab;
      assessmentsSub?: AssessmentsSubTab;
      trainingSub?: TrainingSubTab;
      keepAlerts?: boolean;
      editor?: Editor;
      reviewAssessmentId?: string;
    },
  ) {
    if (!canLeaveSkillEditor()) return;
    setSkillMode(null);
    const isQaRole = data?.user.role === "qa";
    const isManagerRole = data?.user.role === "admin" || data?.user.role === "manager";
    if (isManagerRole && tab === "marketplace" && marketplaceSubTab === "recruitment") {
      setMarketplaceVisited(true);
    }
    const nextMarketplaceSub = options?.marketplaceSub ?? marketplaceSubTab;
    const nextAssessmentsSub = isQaRole ? "reviews" : (options?.assessmentsSub ?? assessmentsSubTab);
    const nextTrainingSub = isQaRole ? "reviews" : (options?.trainingSub ?? trainingSubTab);
    if (isManagerRole && nextTab === "marketplace" && nextMarketplaceSub === "recruitment") {
      setMarketplaceVisited(true);
    }
    setTab(nextTab);
    if (!options?.editor) setEditor(null);
    setReviewAssessmentId(options?.reviewAssessmentId ?? "");
    if (options?.marketplaceSub) setMarketplaceSubTab(options.marketplaceSub);
    if (options?.assessmentsSub) setAssessmentsSubTab(options.assessmentsSub);
    if (options?.trainingSub) setTrainingSubTab(options.trainingSub);
    if (!options?.keepAlerts) {
      setNotice("");
      setError("");
    }
    if (options?.editor === "skill") {
      openSkill({kind:"new"});
      return;
    }
    if (options?.editor) openEditor(options.editor);
    pushHash(canonicalHash(nextTab, {
      marketplaceSub: nextMarketplaceSub,
      assessmentsSub: nextAssessmentsSub,
      trainingSub: nextTrainingSub,
      isQa: isQaRole,
    }));
  }

  async function action(fn:()=>Promise<unknown>, success:string) {
    if (sessionWorkspaceBlock(data?.user.id, sessionStatus, sessionUser) !== "none") return;
    setError(""); setNotice(""); setBusy(true);
    try {
      await fn();
      setNotice(success);
      try { await refresh(); } catch { setStale(true); }
    }
    catch(e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function reloadForLiveSession() {
    setError(""); setNotice(""); setBusy(true);
    try {
      if (!sessionUser) {
        router.replace("/login");
        return;
      }
      if (sessionUser.role === "candidate") {
        router.replace("/portal");
        return;
      }
      await refresh();
      setSelected("");
      setScores({});
      setFeedback("");
      setReviewer("");
      setReviewFilter("pending");
      setSkillMode(null);
      setSkillDirty(false);
      setTrialQuestions([]);
      setTrialAssessment(emptyTrialForm());
      setProject(EMPTY_PROJECT);
      setEditor(null);
      setRoles(EMPTY_ROLES);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function retryRefresh() {
    setError(""); setBusy(true);
    try { await refresh(); setStale(false); }
    catch(e) { setError(e instanceof Error ? e.message : String(e)); setStale(true); }
    finally { setBusy(false); }
  }

  function confirmDiscardReview(): boolean {
    if (!reviewDirty) return true;
    return window.confirm(t("Discard the unsaved review and switch?","评审尚未保存，确定放弃并切换？"));
  }

  function selectAttempt(id:string): boolean {
    if (id === selected) {
      focusSection("nc-admin-review-detail");
      return true;
    }
    if (!confirmDiscardReview()) return false;
    const attempt = data?.attempts.find(a=>a.id===id);
    setSelected(id);
    setScores({});
    setFeedback("");
    setReviewer(attempt?.reviewerId||"");
    focusSection("nc-admin-review-detail");
    return true;
  }

  function changeReviewFilter(next: ReviewFilter) {
    if(next===reviewFilter)return;
    if (!confirmDiscardReview()) return;
    setReviewFilter(next);
    setSelected("");
    setScores({});
    setFeedback("");
    setReviewer("");
  }

  function focusSection(id: string) {
    requestAnimationFrame(() => {
      document.getElementById(id)?.focus();
    });
  }

  function canLeaveSkillEditor() {
    if (editor === "skill" && busy) return false;
    if (skillDirty && !window.confirm(t("Leave this editor without saving?", "修改尚未保存，确定离开编辑页？"))) return false;
    setSkillDirty(false);
    return true;
  }

  function openSkill(mode: AssessmentEditorMode) {
    setSkillMode(mode);
    setEditor("skill");
    setError("");
    setNotice("");
    pushHash(mode.kind === "new" ? "assessment-new" : `assessment-${mode.kind}/${mode.id}`);
  }

  function closeSkill() {
    if (!canLeaveSkillEditor()) return;
    setSkillMode(null);
    setEditor(null);
    setError("");
    pushHash(assessmentsSubTab === "metrics" ? "assessments-data" : assessmentsSubTab === "reviews" ? "assessments-reviews" : "assessments");
    focusSection("nc-admin-page-title");
  }

  function saveSkill(form: EditorForm, published: boolean) {
    if (!skillMode || skillMode.kind === "preview" || busy) return;
    const source = skillMode.kind !== "new" ? data?.assessments.find(a => a.id === skillMode.id) : undefined;
    const path = "/admin/assessment-editor" + (skillMode.kind === "edit" && source ? "/" + encodeURIComponent(source.id) : "");
    const payload = {...form, published, draftRevision:skillMode.kind === "edit" ? source?.draftRevision : undefined,
      copiedFrom:skillMode.kind === "copy" ? source?.id : undefined};
    const activeHash = window.location.hash;
    void action(async () => {
      const {assessment: saved} = await api<{assessment:Assessment}>(path, payload);
      setData(current => current ? {...current, assessments: [...current.assessments.filter(a => a.id !== saved.id), saved]} : current);
      if (window.location.hash !== activeHash) return;
      setSkillDirty(false);
      if (published) {
        setSkillMode(null);
        setEditor(null);
        setAssessmentsSubTab("library");
        pushHash("assessments");
        focusSection("nc-admin-page-title");
      } else {
        setSkillMode({kind:"edit",id:saved.id});
        const hash = `#assessment-edit/${saved.id}`;
        window.history.replaceState(null, "", hash);
      }
    }, published ? t("Assessment published.","测评已发布。") : t("Draft saved.","草稿已保存。"));
  }

  function openEditor(next: Editor) {
    setEditor(next);
    focusSection("nc-admin-editor");
  }

  function finishEditor(savedEditor: Editor) {
    setEditor(current => current === savedEditor ? null : current);
  }

  function closeEditor() {
    if (editor && editorDirty[editor] &&
      !window.confirm(t("Discard the unsaved draft?","确定放弃尚未保存的草稿？"))) return;
    if (editor === "trial") { setTrialAssessment(emptyTrialForm()); setTrialQuestions([]); }
    if (editor === "project") setProject(EMPTY_PROJECT);
    setEditor(null);
    setError("");
    focusSection("nc-admin-page-title");
  }

  function clearPeopleFilters(qualification: typeof qualificationFilter = "any") {
    setSearch("");
    setCountryFilter("");
    setLanguageFilter("");
    setSkillFilter("");
    setQualificationFilter(qualification);
    setProfileFilter("any");
    setEngagementFilter("");
  }

  function togglePersonDetail(id: string) {
    setDetail(detail === id ? "" : id);
    if (detail !== id) focusSection("nc-person-detail-" + id);
  }

  function viewPerson(id: string) {
    clearPeopleFilters();
    setDetail(id);
    navigateTab("people");
    focusSection("nc-person-detail-" + id);
  }

  if (!data) return <main id="admin-workspace" className="rbp-portal nc-admin nc-workspace-admin">
    <PublicNav variant="talent" workspaceTitle={t("Administration", "管理后台")} accountControl={
<WorkspaceAccount
          language={language}
          disabled={busy}
          onSignOut={()=>{
            void (async()=>{
              setError(""); setNotice(""); setBusy(true);
              try {
                await api("/auth/logout",{});
                router.replace("/login");
              } catch(e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            })();
          }}
        />
} />
    <div className="nc-workspace-boot">
      <p role="status">{systemText(error, language) || t("Loading dashboard…","正在加载管理后台……")}</p>
      {error && <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} onClick={retryRefresh}>{t("Try again","重试")}</button>}
    </div>
  </main>;

  const admin = data.user.role === "admin";
  const manager = admin || data.user.role === "manager";
  const isQa = data.user.role === "qa";
  const tabs:Tab[] = admin
    ? ["overview","access","people","assessments","training","marketplace"]
    : manager
      ? ["overview","people","assessments","training","marketplace"]
      : ["overview","assessments","training"];

  const labels:Record<Tab,string> = {
    overview:t("Dashboard","工作台"),
    access:t("Access Control","人员权限"),
    people:t("Talent Pool","人才库"),
    assessments:t("Skills Assessments","能力测评"),
    training:t("Project Simulation Training","项目模拟培训"),
    marketplace:t("Project Board","项目广场"),
  };
  const helpers:Record<Tab,string> = {
    overview:isQa
      ? t("Browse submitted and graded reviews across Skills Assessments and Project Simulation Training. Submissions assigned to you can be scored and annotated.","浏览能力测评与项目模拟培训的已提交及已评分答卷；分配给你的待评审答卷可评分与批注。")
      : t("Review pending submissions and follow project simulation progress.","处理待审答卷，跟进项目模拟培训进度。"),
    access:t("Adjust account roles across Super Administrator, Administrator, QA Reviewer and Annotator; keep at least one Super Administrator.","管理已有账户角色（最高权限管理员、普通管理员、QA 审核员、标注员）；系统须保留至少一名最高权限管理员。"),
    people:t("Find annotators and review their profiles, skills and qualifications.","查找标注员，查看档案、技能与资质。"),
    assessments:isQa
      ? t("Browse submitted and graded general skills assessment submissions; score and submit feedback for submissions assigned to you.","浏览已提交与已评分的能力测评答卷；可对分配给你的待评审答卷进行评分与反馈。")
      : t("Manage general basic and professional assessments. Directly assigned simulations are available independently.","管理常规基础和专业测评。管理员直派的模拟培训独立开放。"),
    training:isQa
      ? t("Browse submitted and graded project simulation training and M034 submissions; score and annotate submissions assigned to you.","浏览已提交与已评分的项目模拟培训与 M034 答卷；可对分配给你的待评审答卷进行评分与批注。")
      : t("Issue project simulations (including M034) directly to verified annotators without prerequisites, manage training materials and trials, and review the training queue.","免前置向已验证邮箱的标注员直接派发项目模拟测试（含 M034）、管理培训材料与试标题库，并独立评审模拟培训答卷队列。"),
    marketplace:t("Publish descriptive project listings, review candidate project interest, and manage project records and skill-based invitations.","发布对外招募职位与项目说明、跟进候选人项目意向，并管理项目立项与常规技能邀请。"),
  };

  const isTrialAttempt = (a: Attempt) =>
    (a.kind ?? data.assessments.find((test) => test.id === a.assessmentId)?.kind) === "trial";

  const visibleAttempts = isQa
    ? data.attempts.filter((a) => a.status === "submitted" || a.status === "graded")
    : data.attempts;

  const skillAssessments = data.assessments.filter((a) => a.kind !== "trial");
  const trialAssessments = data.assessments.filter(a => a.kind === "trial" && (a.published || !a.questions.some(q => isRetiredM034Demo(q.m034?.questionVersionId))));
  const publishedTrials = trialAssessments.filter((a) => a.published);

  const skillAttempts = visibleAttempts.filter((a) => !isTrialAttempt(a));
  const trialAttempts = visibleAttempts.filter((a) => isTrialAttempt(a));
  const skillPendingCount = skillAttempts.filter((a) => a.status === "submitted").length;
  const trialPendingCount = trialAttempts.filter((a) => a.status === "submitted").length;
  const pendingAll = visibleAttempts.filter((a) => a.status === "submitted");

  const candidates = manager ? data.users.filter(p => p.role === "candidate") : [];
  const peopleFilters = {search, country:countryFilter, language:languageFilter, skill:skillFilter, qualification:qualificationFilter, profile:profileFilter, engagement:engagementFilter || undefined};
  const filtered = filterTalent(candidates, peopleFilters);
  const countryOptions = Array.from(new Set(candidates.map(p=>p.profile?.country).filter((c):c is string => !!c))).sort();
  const skillOptions = Array.from(new Set([...candidates.flatMap(p=>p.qualifications.map(q=>q.skill)), ...data.assessments.filter(a=>a.published && a.kind!=="basic").map(a=>a.skill)].filter(Boolean))).sort();
  const exportParams = new URLSearchParams();
  if (search) exportParams.set("search", search);
  if (countryFilter) exportParams.set("country", countryFilter);
  if (languageFilter) exportParams.set("language", languageFilter);
  if (skillFilter) exportParams.set("skill", skillFilter);
  if (qualificationFilter !== "any") exportParams.set("qualification", qualificationFilter);
  if (profileFilter !== "any") exportParams.set("profile", profileFilter);
  if (engagementFilter) exportParams.set("engagement", engagementFilter);
  const exportHref = "/api/platform/admin/export" + (exportParams.toString() ? "?"+exportParams.toString() : "");
  const detailPerson = filtered.find(p=>p.id===detail);

  const accessNeedle = accessSearch.trim().toLowerCase();
  const filteredAccessUsers = admin ? data.users.filter((u) => {
    if (accessRoleFilter !== "all" && u.role !== accessRoleFilter) return false;
    if (accessVerification !== "all" && u.emailVerified !== (accessVerification === "verified")) return false;
    if (!accessNeedle) return true;
    return `${u.name} ${u.email}`.toLowerCase().includes(accessNeedle);
  }) : [];

  const selectedProject = data.projects.find(p=>p.id===inviteProject);
  const eligible = candidates.filter(p=>p.qualifications.some(q=>q.skill===selectedProject?.skill && q.status==="qualified"));
  const openProjects = data.projects.filter(p=>p.status==="open");
  const matchingProjects = data.projects.filter(p =>
    [displayContent(p.title, language), skillLabel(p.skill, language), p.language ?? ""]
      .some(value => value.toLowerCase().includes(projectSearch.trim().toLowerCase())));
  function matchesAssessment(a: Assessment, query: string, availability: AssessmentStatus) {
    return (availability === "all" || assessmentStatus(a) === availability) &&
      [displayContent(a.title, language), a.title, skillLabel(a.skill, language)]
        .some(value => value.toLowerCase().includes(query.trim().toLowerCase()));
  }
  const matchingSkills = skillAssessments.filter(a =>
    (assessmentKind === "all" || assessmentKind === a.kind) && matchesAssessment(a, assessmentSearch, assessmentAvailability));
  const matchingTrials = trialAssessments.filter(a => matchesAssessment(a, trialSearch, trialAvailability));
  const effectiveDirectProject = openProjects.some(p=>p.id===directProject) ? directProject : (openProjects[0]?.id || "");
  const selectedDirectProject = openProjects.find(p=>p.id===effectiveDirectProject);
  const selectedDirectTrial = selectedDirectProject ? data.assessments.find(a=>a.id===selectedDirectProject.trialAssessmentId) : undefined;
  const selectedDirectHasM034 = !!selectedDirectTrial?.questions.some(q => q.type === "m034");
  const directUserNeedle = directUserSearch.trim().toLowerCase();
  const matchingDirectCandidates = candidates.filter(p => !directUserNeedle || `${p.name} ${p.email}`.toLowerCase().includes(directUserNeedle));
  const effectiveDirectUser = matchingDirectCandidates.some(p=>p.id===directUser && p.emailVerified) ? directUser : "";
  const directProjectInvitations = selectedDirectProject ? data.invitations.filter(i=>i.projectId===selectedDirectProject.id) : [];

  // Older attempts may have no invitation ID. Use that fallback only when
  // one invitation can own the attempt, so linked projects never share progress.
  const attemptsByInvitation = new Map<string, Attempt>();
  const legacyAttempts = new Map<string, Attempt>();
  const invitationCounts = new Map<string, number>();
  const invitationsByTrial = new Map<string, Invitation[]>();
  for (const a of trialAttempts) {
    if (a.invitationId) attemptsByInvitation.set(a.invitationId, a);
    else if (a.userId) legacyAttempts.set(JSON.stringify([a.userId, a.assessmentId]), a);
  }
  for (const inv of data.invitations) {
    const key = JSON.stringify([inv.userId, inv.trialAssessmentId]);
    invitationCounts.set(key, (invitationCounts.get(key) ?? 0) + 1);
    if (inv.status === "declined") continue;
    const trialInvitations = invitationsByTrial.get(inv.trialAssessmentId);
    if (trialInvitations) trialInvitations.push(inv);
    else invitationsByTrial.set(inv.trialAssessmentId, [inv]);
  }

  function findAttemptForInvitation(inv: Invitation) {
    const attempt = attemptsByInvitation.get(inv.id);
    if (attempt && (!inv.trialAssessmentId || attempt.assessmentId === inv.trialAssessmentId)) return attempt;
    const key = JSON.stringify([inv.userId, inv.trialAssessmentId]);
    return invitationCounts.get(key) === 1 ? legacyAttempts.get(key) : undefined;
  }

  function simulationProgress(id: string) {
    const invitations = invitationsByTrial.get(id) ?? [];
    const started = invitations.map(findAttemptForInvitation);
    return {
      assigned: invitations.length,
      awaitingStart: started.filter(a => !a).length,
      draft: started.filter(a => a?.status === "draft").length,
      submitted: started.filter(a => a?.status === "submitted").length,
      graded: started.filter(a => a?.status === "graded").length,
    };
  }

  function attemptState(a: Attempt) {
    if (a.status === "draft" && isTrialAttempt(a)) return t("In progress","作答中");
    return statusLabel(a.status, language);
  }

  function invitationState(inv: Invitation, latest: Attempt | undefined) {
    if (latest) return attemptState(latest);
    if (inv.status === "accepted") return t("Ready to start","可开始作答");
    return statusLabel(inv.status, language);
  }

  function openAttemptInTrainingReviews(attempt: Attempt) {
    if (!selectAttempt(attempt.id)) return;
    setReviewFilter(attempt.status === "submitted" ? "pending" : attempt.status === "graded" ? "graded" : "all");
    navigateTab("training", { trainingSub: "reviews" });
  }

  function openDirectIssueInTraining(options?: { projectId?: string; person?: Person }) {
    if (options?.projectId) setDirectProject(options.projectId);
    setDirectUserSearch(options?.person?.email ?? "");
    setDirectUser(options?.person?.emailVerified ? options.person.id : "");
    navigateTab("training", { trainingSub: "assign" });
  }

  function renderDirectAssignPanel() {
    if (!data || !manager) return null;
    return (
      <div className="nc-card" aria-label={t("Direct simulation dispatch", "直接派发项目模拟测试")}>
        <h2>{t("Direct simulation issue (no prerequisites)", "直接派发项目模拟测试（免前置考试）")}</h2>
        <p className="nc-hint">
          {t(
            "Issue an open project's simulation test (including M034) directly to any email-verified annotator. No profile completion, basic assessment, or general skill qualification is required; submissions enter the Project Simulation Training review queue.",
            "将开放中项目的模拟测试题（含 M034）直接派发给任意已验证邮箱的标注员；无需先完善档案或通过基础/通用技能测评，对方登录后即可直接作答，交卷后进入「项目模拟培训」评审队列。",
          )}
        </p>
        {openProjects.length === 0 ? (
          <div className="rbp-status-line rbp-status-line--warn" role="status">
            <span>{t("No open projects are available yet. Create or reopen a project in Project Board first.", "当前暂无开放中的项目，请先在「项目广场」创建或重新开放项目。")}</span>
            <div className="rbp-row">
              <button type="button" className="rbp-btn rbp-btn-sm" onClick={() => navigateTab("marketplace", { marketplaceSub: "projects" })}>
                {t("Go to Project Board", "前往项目广场")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <label>
              {t("Target project & linked simulation", "目标项目与模拟测试题")}
              <select
                value={effectiveDirectProject}
                onChange={e => setDirectProject(e.target.value)}
              >
                {openProjects.map(p => {
                  const linked = data.assessments.find(a => a.id === p.trialAssessmentId);
                  return (
                    <option key={p.id} value={p.id}>
                      {displayContent(p.title, language)}{linked && linked.title !== p.title ? ` — ${displayContent(linked.title, language)}` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            {!selectedDirectTrial && <p className="nc-hint">{t("This project has no available linked simulation.","此项目没有可派发的关联模拟题。")}</p>}
            {selectedDirectTrial && (
              <div className="nc-hint">
                <p style={{ margin: 0 }}>
                  {t("Linked simulation", "当前绑定模拟题")}: <strong>{displayContent(selectedDirectTrial.title, language)}</strong> · {skillLabel(selectedDirectTrial.skill, language)}
                  {selectedDirectHasM034 ? ` · ${t("M034 interactive workspace", "M034 交互实训")}` : ""} · {selectedDirectTrial.published ? t("Available", "已上架") : t("Withdrawn (publish before issuing)", "已下架（请先上架后再派发）")}
                </p>
                {selectedDirectTrial.materials && selectedDirectTrial.materials.length > 0 && (
                  <p style={{ margin: "4px 0 0" }}>
                    {t("Attached training materials", "附带培训材料")}:{" "}
                    {selectedDirectTrial.materials.map((m, idx) => (
                      <span key={idx}>
                        {idx > 0 ? " · " : ""}
                        {m.url ? <a href={m.url} target="_blank" rel="noopener noreferrer">{displayContent(m.title, language)}</a> : displayContent(m.title, language)}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            )}
            <div className="nc-row">
              <label>
                {t("Filter annotator", "筛选标注员（姓名或邮箱）")}
                <input
                  maxLength={200}
                  value={directUserSearch}
                  placeholder={t("Search name or email", "输入姓名或邮箱搜索")}
                  onChange={e => setDirectUserSearch(e.target.value)}
                />
              </label>
              <label>
                {t("Select verified annotator", "选择已验证邮箱的标注员")}
                <select
                  value={effectiveDirectUser}
                  onChange={e => setDirectUser(e.target.value)}
                >
                  <option value="">{t("Choose an annotator", "选择要派题的标注员")}</option>
                  {matchingDirectCandidates.map(person => {
                    const inv = directProjectInvitations.find(item => item.userId === person.id);
                    const latest = inv ? findAttemptForInvitation(inv) : undefined;
                    const badge = !person.emailVerified
                      ? t("Email unverified", "邮箱未验证")
                      : latest?.status === "submitted"
                        ? t("Submitted · awaiting review", "已交卷 · 待评审")
                        : latest?.status === "graded"
                          ? `${t("Graded", "已评分")}${latest.score !== null ? ` (${latest.score})` : ""}`
                          : latest?.status === "draft"
                            ? t("Draft in progress", "草稿作答中")
                            : inv?.directAssigned
                              ? t("Direct assigned · ready", "已直派 · 可直接作答")
                              : inv
                                ? statusLabel(inv.status, language)
                                : t("Not assigned", "未派题");
                    return (
                      <option key={person.id} value={person.id} disabled={!person.emailVerified}>
                        {person.name} ({person.email}) · {badge}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
            {matchingDirectCandidates.length === 0 && (
              <p className="nc-hint">{t("No annotator accounts match your filter.", "没有匹配筛选条件的标注员账号。")}</p>
            )}
            <div className="rbp-row">
              <button
                type="button"
                className="rbp-btn rbp-btn-primary"
                disabled={busy || !effectiveDirectProject || !effectiveDirectUser || !selectedDirectTrial?.published}
                onClick={() => action(async () => {
                  await api("/admin/projects/" + effectiveDirectProject + "/invite", { userId: effectiveDirectUser, directAssign: true });
                  setDirectUser("");
                }, t("Direct trial assigned.", "已直接派发测试题，对方可直接登录作答。"))}
              >
                {t("Issue simulation directly", "直接派发模拟测试")}
              </button>
            </div>
            <div style={{ marginTop: 18 }}>
              <h3>{t("Assigned annotators & submission status", "本项目已派发标注员与作答进度")} ({directProjectInvitations.length})</h3>
              {directProjectInvitations.length === 0 ? (
                <p className="nc-hint">{t("No annotators have been assigned to this project yet.", "本项目暂未向任何标注员派题。")}</p>
              ) : (
                <div className="nc-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("Annotator", "标注员")}</th>
                        <th>{t("Mode", "派题方式")}</th>
                        <th>{t("Status", "当前进度")}</th>
                        <th>{t("Action", "操作")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {directProjectInvitations.map(inv => {
                        const person = data.users.find(u => u.id === inv.userId);
                        const latest = findAttemptForInvitation(inv);
                        return (
                          <tr key={inv.id}>
                            <td>
                              <strong>{person?.name || inv.userId}</strong>
                              {person?.email ? <><br /><small>{person.email}</small></> : null}
                            </td>
                            <td>
                              <span className="rbp-tag">
                                {inv.directAssigned ? t("Direct assigned", "直接派发") : t("Qualified invite", "常规邀请")}
                              </span>
                            </td>
                            <td>
                              <span className="nc-admin-status" data-status={latest?.status ?? inv.status}>{invitationState(inv, latest)}</span>
                              {latest?.score != null && <small> {latest.score} {t("pts", "分")}</small>}
                            </td>
                            <td>
                              {latest && (latest.status === "submitted" || latest.status === "graded") ? (
                                <button
                                  type="button"
                                  className="rbp-btn rbp-btn-sm"
                                  onClick={() => openAttemptInTrainingReviews(latest)}
                                >
                                  {latest.status === "submitted" ? t("Review submission →", "去检查打分 →") : t("View review →", "查看评审 →")}
                                </button>
                              ) : (
                                <span className="rbp-muted">
                                  {inv.status === "declined" ? "—" : latest?.status === "draft"
                                    ? t("Draft saved by annotator", "对方正在作答中")
                                    : t("Awaiting submission", "等待对方作答提交")}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  const trialTotal = trialQuestions.reduce((n,q)=>n+Number(q.maxPoints),0);
  const activeTab = tabs.includes(tab) ? tab : "overview";
  const effectiveAssessmentsSubTab: AssessmentsSubTab = isQa ? "reviews" : assessmentsSubTab;
  const visibleSkillMode = manager && activeTab === "assessments" ? skillMode : null;
  const skillSource = visibleSkillMode && visibleSkillMode.kind !== "new" ? skillAssessments.find(a => a.id === visibleSkillMode.id) : undefined;
  const validSkillMode = visibleSkillMode && (visibleSkillMode.kind === "new" ||
    (skillSource && (visibleSkillMode.kind === "preview" || (visibleSkillMode.kind === "edit") === (skillSource.draftRevision !== undefined))));
  const effectiveTrainingSubTab: TrainingSubTab = isQa ? "reviews" : trainingSubTab;
  const shouldMountRecruitment = manager && (marketplaceVisited || (activeTab === "marketplace" && marketplaceSubTab === "recruitment"));

  function editTrialQuestion(index:number, change:Partial<Question>) { setTrialQuestions(q=>q.map((item,i)=>i===index?{...item,...change}:item)); }

  function openReviewQueue(mode: "skill" | "training", filter: ReviewFilter = "pending", assessmentId = "") {
    const current = visibleAttempts.find(a => a.id === selected);
    const sameQueue = current && isTrialAttempt(current) === (mode === "training") &&
      filter === reviewFilter && assessmentId === reviewAssessmentId;
    if (!sameQueue) {
      if (!confirmDiscardReview()) return;
      setSelected("");
      setScores({});
      setFeedback("");
      setReviewer("");
      setReviewFilter(filter);
    }
    const options = { reviewAssessmentId: assessmentId, keepAlerts: true };
    if (mode === "skill") navigateTab("assessments", { ...options, assessmentsSub: "reviews" });
    else navigateTab("training", { ...options, trainingSub: "reviews" });
  }

  function openAttemptFromOverview(a: Attempt) {
    if (!selectAttempt(a.id)) return;
    setReviewFilter("pending");
    if (isTrialAttempt(a)) {
      navigateTab("training", { trainingSub: "reviews" });
    } else {
      navigateTab("assessments", { assessmentsSub: "reviews" });
    }
  }

  function renderReviewPanel(mode: "skill" | "training") {
    if (!data) return null;
    const pool = mode === "training" ? trialAttempts : skillAttempts;
    const scopedPool = reviewAssessmentId ? pool.filter(a => a.assessmentId === reviewAssessmentId) : pool;
    const scopedAssessment = data.assessments.find(a => a.id === reviewAssessmentId);
    const pending = scopedPool.filter(a => a.status === "submitted");
    const graded = scopedPool.filter(a => a.status === "graded");
    const queues: Record<ReviewFilter, Attempt[]> = {
      pending,
      mine: pending.filter(a => a.reviewerId === data.user.id),
      unassigned: manager ? pending.filter(a => !a.reviewerId) : [],
      graded,
      all: scopedPool,
    };
    const reviewList = queues[isQa && reviewFilter === "unassigned" ? "pending" : reviewFilter];
    const filters: [ReviewFilter, string][] = [
      ["pending", t("Awaiting review","待评审")],
      ["mine", t("Assigned to me","分配给我")],
      ["graded", t("Graded","已评分")],
      ["all", t("All","全部")],
    ];
    if (manager) filters.splice(2, 0, ["unassigned", t("Unassigned","未指派")]);
    const selectedAttempt = reviewList.find(a => a.id === selected);
    const selectedAssessment = data.assessments.find(a => a.id === selectedAttempt?.assessmentId);
    const selfReview = !!selectedAttempt && selectedAttempt.userId === data.user.id;
    const assignedToMe = !!selectedAttempt && selectedAttempt.reviewerId === data.user.id;
    const canGradeSelected = !!selectedAttempt && !selfReview && (manager || (isQa && assignedToMe));
    const assignedReviewerUser = selectedAttempt?.reviewerId
      ? (selectedAttempt.reviewerId === data.user.id
        ? data.user
        : data.users.find(u => u.id === selectedAttempt.reviewerId))
      : undefined;

    return (
      <div className="nc-columns nc-admin-review-layout">
        <div className="nc-card">
          <h2>{mode === "training" ? t("Project simulation attempts", "项目模拟培训答卷") : t("Skills assessment attempts", "能力测评答卷")}</h2>
          <p className="nc-hint">
            {mode === "training"
              ? (isQa
                ? t("Submitted and graded project simulation submissions. Submissions assigned to you can be scored and annotated; others are read-only.", "显示已提交与已评分的项目模拟培训答卷。分配给你的待评审答卷可评分与批注，其余为只读查看。")
                : t("Separate queue for project trials and M034 simulations.", "项目模拟培训与 M034 答卷独立评审队列。"))
              : (isQa
                ? t("Submitted and graded general skills assessment submissions. Submissions assigned to you can be scored; others are read-only.", "显示已提交与已评分的能力测评答卷。分配给你的待评审答卷可评分，其余为只读查看。")
                : t("Separate queue for general basic and professional skills assessments.", "基础与专业能力测评独立评审队列。"))}
          </p>
          {scopedAssessment && <div className="nc-admin-section-head">
            <strong>{displayContent(scopedAssessment.title, language)}</strong>
            <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => openReviewQueue(mode)}>{t("Clear assessment filter","清除题目筛选")}</button>
          </div>}
          <div className="nc-filters" role="group" aria-label={t("Filter attempts","筛选答卷")}>
            {filters.map(([key,label])=>
              <button type="button" disabled={busy} key={key} className={reviewFilter===key?"active":""} aria-pressed={reviewFilter===key} onClick={()=>changeReviewFilter(key)}>{label} ({queues[key].length})</button>
            )}
          </div>
          <div className="nc-admin-review-list">{reviewList.length===0 ? <p>{t("No attempts match this filter.","没有符合该筛选的答卷。")}</p> : reviewList.map(a=>{
            const assignedReviewer = manager && a.reviewerId ? data.users.find(u => u.id === a.reviewerId) : undefined;
            const qaBadge = isQa
              ? (a.reviewerId === data.user.id ? t("Assigned to me", "分配给我") : t("Read-only", "只读查看"))
              : "";
            return (
              <button type="button" disabled={busy} className={"nc-list-button "+(selected===a.id?"selected":"")} aria-pressed={selected===a.id} key={a.id} onClick={()=>selectAttempt(a.id)}>
                <span>
                  {displayContent(a.assessmentTitle, language)}
                  {a.userName ? ` · ${a.userName}` : (!isQa ? ` · ${t("Participant","参与者")}` : "")}
                  {data.assessments.find(test=>test.id===a.assessmentId)?.isSample && ` · ${t("Sample","示例")}`}
                </span>
                <small>
                  {attemptState(a)}
                  {assignedReviewer ? ` · ${assignedReviewer.name}` : ""}
                  {qaBadge ? ` · ${qaBadge}` : ""}
                </small>
              </button>
            );
          })}</div>
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--rbp-line, #e2e8f0)" }}>
            <button
              type="button"
              className="rbp-btn rbp-btn-sm"
              disabled={busy}
              onClick={() => openReviewQueue(mode === "training" ? "skill" : "training", reviewFilter)}
            >
              {mode === "training"
                ? `${t("Skills Assessments queue", "前往能力测评评审队列")} (${skillPendingCount}) →`
                : `${t("Project Simulation Training queue", "前往项目模拟培训评审队列")} (${trialPendingCount}) →`}
            </button>
          </div>
        </div>
        <div className="nc-card" id="nc-admin-review-detail" tabIndex={-1}>
          {!selectedAttempt ? <p>{t("Select an attempt to see its details.","选择一份答卷查看详情。")}</p> : <>
            <h2>{displayContent(selectedAttempt.assessmentTitle, language)}{selectedAssessment?.isSample && ` · ${t("Sample","示例")}`}</h2>
            {(!isQa || selectedAttempt.userName) && <p>{t("Annotator","标注员")}: {selectedAttempt.userName || "—"}</p>}
            <p><span className="nc-admin-status" data-status={selectedAttempt.status}>{attemptState(selectedAttempt)}</span>{selectedAttempt.score!==null && <> · {t("Score","分数")}: {selectedAttempt.score}</>}</p>
            {selectedAttempt.reviewerId && (
              <p>
                {t("Assigned reviewer","当前评审员")}:{" "}
                {assignedReviewerUser
                  ? `${assignedReviewerUser.name} (${roleLabel(assignedReviewerUser.role, language)})`
                  : selectedAttempt.reviewerId}
              </p>
            )}
            {isQa && !assignedToMe && selectedAttempt.status==="submitted" && (
              <p className="nc-hint" role="status">
                {t("Read-only view: this submission is not assigned to you. Official scores, feedback, and annotations are restricted to the assigned reviewer.", "只读查看：该答卷未分配给你，正式评分、反馈与批注仅限已指派的评审员提交。")}
              </p>
            )}
            {selfReview && selectedAttempt.status==="submitted" && <div className="nc-alert" role="alert">{t("Independent assessment: this is your own submission. Assign a different reviewer to grade it.","独立评审：这是你自己提交的作业，请指定其他评审员评分。")}</div>}
            {manager && selectedAttempt.status==="submitted" && <div className="nc-row">
              <label>{t("Assign reviewer (QA or Administrator)","指派评审员（QA 审核员或管理员）")}<select value={reviewer} onChange={e=>setReviewer(e.target.value)}>
                <option value="">{t("Select reviewer","选择评审员")}</option>
                {data.users.filter(p=>(p.role==="qa"||p.role==="manager"||p.role==="admin")&&p.emailVerified&&p.id!==selectedAttempt.userId).map(p=><option key={p.id} value={p.id}>{p.name} ({roleLabel(p.role, language)})</option>)}
              </select></label>
              <button type="button" className="rbp-btn" disabled={!reviewer||busy} onClick={()=>action(()=>api("/admin/attempts/"+selectedAttempt.id+"/assign",{reviewerId:reviewer}),t("Reviewer assigned.","已指定评审员。"))}>{t("Assign","指派")}</button>
            </div>}
            {selectedAssessment?.materials && selectedAssessment.materials.length > 0 && (
              <div className="nc-item" aria-label={t("Reference materials","评审参考材料")}>
                <h3>{t("Reference materials","评审参考材料")}</h3>
                {selectedAssessment.materials.map((m, i) => (
                  <details key={i}>
                    <summary>{displayContent(m.title, language)}</summary>
                    <p>{displayContent(m.body, language)}</p>
                    {m.url && (
                      <p>
                        <a href={m.url} target="_blank" rel="noopener noreferrer">
                          {t("Open material","打开材料")}
                        </a>
                      </p>
                    )}
                  </details>
                ))}
              </div>
            )}
            {selectedAssessment?.questions.map(q=><div className="nc-question" key={q.id}>
              <h3>{displayContent(q.prompt, language)}</h3>
              {q.scoringGuide && <details className="opus-review-guide"><summary>{t("Scoring reference","评分参考")}</summary><p>{q.scoringGuide}</p></details>}
              <p>{t("Maximum points","最高分")}: {q.maxPoints}
                {selectedAttempt.status === "graded" && selectedAttempt.scores?.[q.id] != null &&
                  <> · {t("Awarded points","得分")}: {selectedAttempt.scores[q.id]}</>}
              </p>
              {q.type === "m034" && q.m034 ? <M034TrainingFrame spec={q.m034} assessmentId={selectedAttempt.assessmentId} attemptId={selectedAttempt.id} value={selectedAttempt.answers?.[q.id] || ""} readOnly /> : <p className="nc-answer">{q.type === "choice" ? displayContent(selectedAttempt.answers?.[q.id] || "—", language) : (selectedAttempt.answers?.[q.id] || "—")}</p>}
              {q.type === "m034" && q.m034 && selectedAttempt.status !== "draft" && (
                <M034ReviewComments key={selectedAttempt.id} spec={q.m034} attemptId={selectedAttempt.id}
                  language={language} comments={selectedAttempt.m034Comments ?? []}
                  editable={canGradeSelected && selectedAttempt.status === "submitted"} disabled={busy || workspaceFrozen}
                  onSaved={comments => setData(current => current ? {
                    ...current, attempts: current.attempts.map(item => item.id === selectedAttempt.id ? { ...item, m034Comments: comments } : item),
                  } : current)} />
              )}
              {(q.type==="text" || q.type==="m034") && canGradeSelected && selectedAttempt.status==="submitted" && <label>{t("Score","评分")}<input type="number" min="0" max={q.maxPoints} step="1" disabled={busy} value={scores[q.id]??""} onChange={e=>setScores({...scores,[q.id]:e.target.value})}/></label>}
            </div>)}
            {selectedAttempt.files && selectedAttempt.files.length > 0 && (
              <div className="nc-item">
                <h3>{t("Supporting files","补充文件")}</h3>
                {selectedAttempt.files.map(f=><p key={f.id}><a href={"/api/platform/files/"+f.id}>{f.name}</a></p>)}
              </div>
            )}
            {selectedAttempt.feedback && (
              <div className={selectedAttempt.passed === false ? "rbp-status-line rbp-status-line--warn" : "rbp-status-line rbp-status-line--ok"}>
                <strong>{t("Feedback","反馈")}:</strong> {feedbackText(selectedAttempt.feedback, language)}
              </div>
            )}
            {canGradeSelected && selectedAttempt.status==="submitted" && selectedAssessment?.questions.some(q=>q.type!=="choice") && <>
              <label>{t("Feedback (required)","反馈（必填）")}<textarea maxLength={3000} disabled={busy} value={feedback} onChange={e=>setFeedback(e.target.value)}/></label>
              <div className="rbp-row">
                <button
                  type="button"
                  className="rbp-btn rbp-btn-primary"
                  disabled={busy||!canGradeSelected||!feedback.trim()||selectedAssessment.questions.filter(q=>q.type!=="choice").some(q=>scores[q.id]===undefined||scores[q.id]===""||!Number.isInteger(Number(scores[q.id]))||Number(scores[q.id])<0||Number(scores[q.id])>q.maxPoints)}
                  onClick={()=>action(async()=>{await api("/admin/attempts/"+selectedAttempt.id+"/review",{scores:Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,Number(v)])),feedback});setSelected("");setScores({});setFeedback("");setReviewer("");},t("Review submitted.","评审已提交。"))}
                >
                  {t("Submit review","提交评审")}
                </button>
              </div>
            </>}
          </>}
        </div>
      </div>
    );
  }

  return <main id="admin-workspace" className="rbp-portal nc-admin nc-workspace-admin">
    <PublicNav variant="talent" workspaceTitle={t("Administration", "管理后台")} accountControl={
<WorkspaceAccount
          language={language}
          disabled={busy}
          onSignOut={()=>{
            if(hasEditorChanges&&!window.confirm(t("You have unsaved changes. Sign out anyway?","修改尚未保存，确定退出登录？")))return;
            void (async()=>{
              setError(""); setNotice(""); setBusy(true);
              try {
                await api("/auth/logout",{});
                router.replace("/login");
              } catch(e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            })();
          }}
        />
} />
    {barrierReason && (
      <WorkspaceSessionBarrier
        reason={barrierReason}
        language={language}
        busy={busy}
        onReload={()=>{ void reloadForLiveSession(); }}
      />
    )}
    <div
      className={workspaceFrozen ? "rbp-body rbp-body--frozen" : "rbp-body"}
      aria-hidden={workspaceFrozen || undefined}
      inert={workspaceFrozen || undefined}
    >
      <nav className="rbp-nav-col" aria-label={isQa ? t("QA review sections","QA 审核栏目") : t("Dashboard sections","后台栏目")}>
        <ul className="rbp-nav opus-nav">
          
          {tabs.map(item => {
            const pendingCount = item === "assessments" ? skillPendingCount : item === "training" ? trialPendingCount : item === "overview" ? pendingAll.length : 0;
            const group = item === "overview" ? t("Daily work", "日常")
              : (item === "access" || (item === "people" && !admin)) ? t("People", "人员")
              : item === "assessments" ? t("Assessment & training", "测评与培训")
              : item === "marketplace" ? t("Projects", "项目") : "";
            const secondary: Record<Tab,string> = {
              overview:"Dashboard", access:"Access", people:"Talent Pool",
              assessments:"Assessments", training:"Project Simulation", marketplace:"Project Board",
            };
            return <li key={item} data-has-pending={pendingCount > 0}>
              {group && <p className="opus-nav-group">{group}</p>}
              <div className="opus-nav-item">
              <button type="button" className="rbp-nav-link" aria-current={activeTab===item?"page":undefined}
                aria-label={labels[item]}
                aria-describedby={pendingCount > 0 ? `nc-${item}-pending-count` : undefined} onClick={() => {
                  if (item === activeTab && isQa) return;
                  if (item === "assessments" && isQa) openReviewQueue("skill");
                  else if (item === "training" && isQa) openReviewQueue("training");
                  else if (item === "assessments") navigateTab(item, { assessmentsSub: "library" });
                  else if (item === "training") navigateTab(item, { trainingSub: "library" });
                  else if (item === "marketplace") navigateTab(item, { marketplaceSub: "recruitment" });
                  else navigateTab(item);
                }}>
                <span>{labels[item]}</span>
                {zh && <small aria-hidden="true" lang="en">{secondary[item]}</small>}
              </button>
              {pendingCount > 0 && <>
                <span className="nc-admin-nav-count" aria-hidden="true">{pendingCount}</span>
                <span className="rbp-visually-hidden" id={`nc-${item}-pending-count`}>{t("Pending reviews","待评审")}: {pendingCount}</span>
              </>}
              </div>
            </li>;
          })}
        </ul>
        <div className="rbp-nav-help">
          <strong>{data.user.name} · {roleLabel(data.user.role, language)}</strong>
          <p className="rbp-muted">{admin ? t("Full administration and access control", "全部功能，含人员权限与审计记录")
            : manager ? t("Assessments, training and project operations", "负责测评、培训与项目运营")
            : t("Review assigned submissions", "评审已指派的答卷")}</p>
        </div>
      </nav>
      <div className="rbp-main">
        {!visibleSkillMode && <header className={activeTab === "assessments" ? "opus-page-head" : activeTab === "overview" ? "opus-page-head staff-page-head" : "rbp-page-head nc-admin-section-head"}>
          <div>
            {activeTab === "assessments" && <p className="opus-eyebrow">{t("Administration", "管理后台")}</p>}
            <h1 id="nc-admin-page-title" tabIndex={-1} ref={headingRef}>{labels[activeTab]}</h1>
            {activeTab !== "overview" && <p className="rbp-muted">{helpers[activeTab]}</p>}
          </div>
          {activeTab === "overview" && <div className="nc-admin-toolbar staff-page-actions">
            <span className="staff-role">{data.user.role === "manager" ? t("Administrator · Operations", "普通管理员 · 运营") : roleLabel(data.user.role, language)}</span>
            {manager && <button type="button" className={admin ? "rbp-btn" : "rbp-btn rbp-btn-primary"} disabled={busy} onClick={() => openDirectIssueInTraining()}>{t("Dispatch simulation","派发模拟培训")}</button>}
            {admin && <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} onClick={() => navigateTab("access")}>{t("Manage access","管理人员权限")}</button>}
          </div>}
          {manager && activeTab === "assessments" && effectiveAssessmentsSubTab !== "reviews" && <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} onClick={() => openSkill({kind:"new"})}>{t("＋ New assessment","＋ 新建测评")}</button>}
        </header>}
        {error && <div className="rbp-status-line rbp-status-line--danger" role="alert">{systemText(error, language)}</div>}
        {notice && <div className="rbp-status-line rbp-status-line--ok" role="status">{systemText(notice, language)}</div>}
        {stale && <div className="rbp-status-line rbp-status-line--warn" role="status">{t("Changes saved, but refreshing the latest data failed.","更改已保存，但刷新最新数据失败。")} <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={retryRefresh}>{t("Retry refresh","重试刷新")}</button></div>}

        {activeTab === "overview" && <StaffWorklist
          key={data.user.role}
          qa={isQa}
          busy={busy}
          language={language}
          t={t}
          tasks={pendingAll.map(a => {
            const simulation=isTrialAttempt(a);
            const assigned=a.reviewerId===data.user.id;
            const canScore=a.userId!==data.user.id && (manager||assigned);
            const reviewerName=manager ? data.users.find(person=>person.id===a.reviewerId)?.name : undefined;
            return {
              id:a.id, simulation, assigned, unassigned:manager&&!a.reviewerId,
              title:displayContent(a.assessmentTitle,language)+(a.userName?` · ${a.userName}`:""),
              type:simulation?t("Simulation","模拟培训"):t("Skills assessment","能力测评"),
              detail:assigned?t("Assigned to me","分配给我"):isQa?t("Read-only","只读查看"):
                reviewerName?t(`Reviewer: ${reviewerName}`,`评审员：${reviewerName}`):
                a.reviewerId?t("Reviewer assigned","已指派评审员"):t("Reviewer unassigned","未指派评审员"),
              date:a.submittedAt,
              actionable:canScore||(manager&&!a.reviewerId),
              action:manager&&!a.reviewerId?t("Open to assign","打开并指派"):canScore?t("Review","去评审"):t("View submission","查看答卷"),
            };
          })}
          onOpen={key => {const attempt=pendingAll.find(a=>a.id===key);if(attempt)openAttemptFromOverview(attempt);}}
          references={<>
            <section className="nc-card">
              <h2>{t("Review queues","答卷队列")}</h2>
              <div className="staff-shortcuts">
                <button type="button" className="rbp-btn" onClick={() => openReviewQueue("skill")}>
                  {t("Skills assessments","能力测评")}<span>{skillPendingCount} {t("pending","待审")}</span>
                </button>
                <button type="button" className="rbp-btn" onClick={() => openReviewQueue("training")}>
                  {t("Project simulations","项目模拟培训")}<span>{trialPendingCount} {t("pending","待审")}</span>
                </button>
              </div>
            </section>
            {manager ? <section className="nc-card">
              <h2>{t("Operations","日常运营")}</h2>
              <div className="staff-shortcuts">
                <button type="button" className="rbp-btn" onClick={() => navigateTab("assessments", {assessmentsSub:"library",editor:"skill"})}>{t("New assessment","新建测评")}<span aria-hidden="true">→</span></button>
                <button type="button" className="rbp-btn" onClick={() => {clearPeopleFilters();navigateTab("people");}}>
                  {t("Talent pool","人才库")}<span>{data.stats.participants} {t("people","人")}</span>
                </button>
                <button type="button" className="rbp-btn" onClick={() => navigateTab("marketplace",{marketplaceSub:"recruitment"})}>
                  {t("Project board","项目广场")}<span aria-hidden="true">→</span>
                </button>
              </div>
              {publishedTrials.length > 0 && <div className="staff-simulation-status">
                <h3>{t("Training in progress","培训进度")}</h3>
                <ul>{publishedTrials.slice(0,3).map(a => {
                  const progress=simulationProgress(a.id);
                  return <li key={a.id}>
                    <strong>{displayContent(a.title,language)}</strong>
                    <span>{t(`${progress.assigned} invitations · ${progress.graded} graded`,`${progress.assigned} 份有效邀请 · ${progress.graded} 份已评分`)}</span>
                  </li>;
                })}</ul>
                <button type="button" className="rbp-btn rbp-btn-sm" onClick={() => navigateTab("training",{trainingSub:"library"})}>{t("Browse simulations","查看模拟培训")}</button>
              </div>}
            </section> : <section className="nc-card">
              <h2>{t("Completed reviews","已完成评审")}</h2>
              <div className="staff-shortcuts">
                <button type="button" className="rbp-btn" onClick={() => openReviewQueue("skill","graded")}>{t("Graded skills assessments","已评分能力测评")}<span>{skillAttempts.filter(a=>a.status==="graded").length}</span></button>
                <button type="button" className="rbp-btn" onClick={() => openReviewQueue("training","graded")}>{t("Graded simulations","已评分模拟培训")}<span>{trialAttempts.filter(a=>a.status==="graded").length}</span></button>
              </div>
            </section>}
          </>}
        />}

        {activeTab==="people" && manager && <>
          <section className="nc-card nc-admin-filter-card">
          <div className="nc-people-filters" role="group" aria-label={t("Filter people","筛选人才")}>
            <label>{t("Search","搜索")}<input maxLength={200} value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("Name or email","姓名或邮箱")} /></label>
            <label>{t("Country","国家")}<select value={countryFilter} onChange={e=>setCountryFilter(e.target.value)}>
              <option value="">{t("All countries","全部国家")}</option>
              {countryOptions.map(c=><option key={c} value={c}>{c}</option>)}
            </select></label>
            <label>{t("Language contains","语言包含")}<input maxLength={200} value={languageFilter} onChange={e=>setLanguageFilter(e.target.value)} /></label>
            <label>{t("Skill","技能")}<select value={skillFilter} onChange={e=>setSkillFilter(e.target.value)}>
              <option value="">{t("All skills","全部技能")}</option>
              {skillOptions.map(s=><option key={s} value={s}>{skillLabel(s, language)}</option>)}
            </select></label>
            <label>{t("Qualification","资质")}<select value={qualificationFilter} onChange={e=>setQualificationFilter(e.target.value as "any"|"qualified"|"needs_improvement"|"unassessed")}>
              <option value="any">{t("Any","不限")}</option>
              <option value="qualified">{t("Qualified","已通过")}</option>
              <option value="needs_improvement">{t("Needs improvement","需提升")}</option>
              <option value="unassessed">{t("Unassessed","未测评")}</option>
            </select></label>
            <label>{t("Profile","资料")}<select value={profileFilter} onChange={e=>setProfileFilter(e.target.value as "any"|"complete"|"incomplete")}>
              <option value="any">{t("Any","不限")}</option>
              <option value="complete">{t("Complete","已完善")}</option>
              <option value="incomplete">{t("Incomplete","未完善")}</option>
            </select></label>
            <label>{t("Work preference","工作意向")}<select value={engagementFilter} onChange={event=>setEngagementFilter(event.target.value as typeof engagementFilter)}>
              <option value="">{t("All preferences","全部意向")}</option>
              {ENGAGEMENT_OPTIONS.map(option=><option key={option.value} value={option.value}>{option[language]}</option>)}
              <option value="unspecified">{t("Not specified","未填写")}</option>
            </select></label>
            <div className="nc-people-actions">
              <button type="button" className="rbp-btn" onClick={()=>clearPeopleFilters()}>{t("Clear filters","清除筛选")}</button>
              <a className="rbp-btn rbp-btn-primary" href={exportHref}>{t("Export filtered list","导出筛选名单")}</a>
            </div>
          </div>
          <p className="nc-hint">{t("Showing","显示")} {filtered.length} / {candidates.length} {t("annotators","名标注员")}</p>
          </section>
          <div className={detailPerson ? "nc-admin-talent-layout has-detail" : "nc-admin-talent-layout"}>
          <section className="nc-card nc-admin-talent-list">
          <h2>{t("Annotators","标注员名单")}</h2>
          {filtered.length===0 ? <div className="nc-empty-msg" role="status">
            <p>{t("No people match your search.","没有符合条件的人才。")}</p>
            <button type="button" className="rbp-btn" onClick={()=>clearPeopleFilters()}>{t("Reset filters","重置筛选")}</button>
          </div> : <div className="nc-table-wrap"><table>
            <thead><tr>
              <th>{t("Name","姓名")}</th>
              <th>{t("Country","国家")}</th>
              <th>{t("Languages","语言")}</th>
              <th>{t("Skills","技能")}</th>
              <th>{t("Work preference","工作意向")}</th>
            </tr></thead>
            <tbody>{filtered.map(p=><tr key={p.id} data-selected={detail===p.id}>
              <td><button type="button" className="nc-admin-text-button" aria-expanded={detail===p.id} aria-controls={detail===p.id ? "nc-person-detail-"+p.id : undefined} onClick={()=>togglePersonDetail(p.id)}>{p.name}</button><small className="nc-admin-cell-subtitle">{p.email}</small></td>
              <td>{p.profile?.country || "—"}</td>
              <td>{p.profile?.languages || "—"}</td>
              <td>{p.qualifications.map(q=>skillLabel(q.skill, language)+" ("+statusLabel(q.status, language)+")").join(", ") || "—"}</td>
              <td>{ENGAGEMENT_OPTIONS.find(option => option.value === p.profile?.workPreferences?.engagement)?.[language] ?? "—"}</td>
            </tr>)}</tbody>
          </table></div>}
          </section>
          {detailPerson && <aside className="nc-card nc-detail" id={"nc-person-detail-"+detailPerson.id} tabIndex={-1} aria-label={t("Person details: ","人才详情：")+detailPerson.name}>
            <div className="nc-row">
              <h3>{detailPerson.name}</h3>
              <button type="button" className="rbp-btn rbp-btn-sm" onClick={()=>{
                const returnTo = document.querySelector<HTMLButtonElement>('.nc-admin-talent-list tr[data-selected="true"] button');
                setDetail("");
                requestAnimationFrame(() => returnTo?.focus());
              }}>{t("Close","关闭")}</button>
            </div>
            <dl>
              <div><dt>{t("Email","邮箱")}</dt><dd>{detailPerson.email || "—"}</dd></div>
              <div><dt>{t("Email verification","邮箱验证")}</dt><dd>{detailPerson.emailVerified?t("Verified","已验证"):t("Not verified","未验证")}</dd></div>
              <div><dt>{t("Country","国家")}</dt><dd>{detailPerson.profile?.country || "—"}</dd></div>
              <div><dt>{t("City","城市")}</dt><dd>{detailPerson.profile?.city || "—"}</dd></div>
              <div><dt>{t("Languages","语言")}</dt><dd>{detailPerson.profile?.languages || "—"}</dd></div>
              <div><dt>{t("Timezone","时区")}</dt><dd>{detailPerson.profile?.timezone || "—"}</dd></div>
              <div><dt>{t("Device","设备")}</dt><dd>{detailPerson.profile?.device || "—"}</dd></div>
              <div><dt>{t("Availability","可用时间")}</dt><dd>{detailPerson.profile?.availability || "—"}</dd></div>
              <div><dt>{t("Experience","经验")}</dt><dd>{detailPerson.profile?.experience || "—"}</dd></div>
            </dl>
            <ProfileDetails profile={detailPerson.profile} language={language} />
            <h4>{t("Skill qualifications","技能资质")}</h4>
            {detailPerson.qualifications.length===0 ? <p>{t("No qualifications yet.","暂无资质记录。")}</p> : <dl>
              {detailPerson.qualifications.map(q=><div key={q.attemptId}><dt>{skillLabel(q.skill, language)} · {statusLabel(q.status, language)}</dt><dd>{t("Score","分数")}: {q.score}</dd></div>)}
            </dl>}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--rbp-line, #e2e8f0)" }}>
              <h4>{t("Project simulation training", "项目模拟培训")}</h4>
              {!detailPerson.emailVerified ? (
                <p className="nc-hint">{t("Email verification is required before issuing a project simulation directly.", "该标注员尚未验证邮箱，验证后即可在「项目模拟培训」直接派发模拟测试。")}</p>
              ) : (
                <div className="rbp-row">
                  <button
                    type="button"
                    className="rbp-btn rbp-btn-primary rbp-btn-sm"
                    disabled={busy}
                    onClick={() => openDirectIssueInTraining({ person: detailPerson })}
                  >
                    {t("Issue simulation in Project Simulation Training →", "前往「项目模拟培训」直接派题 →")}
                  </button>
                </div>
              )}
            </div>
          </aside>}
          </div>
          <WorkPreferenceStats people={filtered} language={language} />
        </>}

        {activeTab === "access" && admin && <>
          <div className="nc-stats nc-admin-role-stats" role="group" aria-label={t("Filter by role","按角色筛选")}>
            {ROLE_ORDER.map(role => <button type="button" className="nc-card" key={role} aria-pressed={accessRoleFilter === role} onClick={() => setAccessRoleFilter(accessRoleFilter === role ? "all" : role)}>
              <span>{roleLabel(role, language)}</span><strong>{data.users.filter(person => person.role === role).length}</strong>
              <small>{{
                admin: t("Change roles and manage operations","变更权限与管理运营"),
                manager: t("Manage assessments, simulations and projects","管理测评、模拟培训与项目"),
                qa: t("Review and score assigned submissions","查看答卷并评分已指派答卷"),
                candidate: t("Manage profile and complete assigned work","维护档案与完成获派任务"),
              }[role]}</small>
            </button>)}
          </div>
          <section className="nc-card">
            <h2>{t("Accounts","人员账户")}</h2>
            <div className="nc-people-filters" role="group" aria-label={t("Filter accounts","筛选账户")}>
              <label>{t("Search account","搜索账户")}<input maxLength={200} value={accessSearch} onChange={e=>setAccessSearch(e.target.value)} placeholder={t("Name or email","姓名或邮箱")} /></label>
              <label>{t("Role","角色")}<select value={accessRoleFilter} onChange={e=>setAccessRoleFilter(e.target.value as typeof accessRoleFilter)}>
                <option value="all">{t("All roles","全部角色")}</option>
                {ROLE_ORDER.map(role => <option key={role} value={role}>{roleLabel(role, language)}</option>)}
              </select></label>
              <label>{t("Email verification","邮箱验证")}<select value={accessVerification} onChange={e=>setAccessVerification(e.target.value as typeof accessVerification)}>
                <option value="all">{t("All verification states","全部验证状态")}</option>
                <option value="verified">{t("Verified","已验证")}</option>
                <option value="unverified">{t("Unverified","未验证")}</option>
              </select></label>
              {(accessSearch || accessRoleFilter !== "all" || accessVerification !== "all") &&
                <button type="button" className="rbp-btn" onClick={() => { setAccessSearch(""); setAccessRoleFilter("all"); setAccessVerification("all"); }}>{t("Clear filters","清除筛选")}</button>}
            </div>
            <p className="nc-hint">{t("Showing","显示")} {filteredAccessUsers.length} / {data.users.length} {t("accounts","个账户")}</p>
            {filteredAccessUsers.length === 0 ? <p role="status">{t("No accounts match your filter.","没有符合筛选条件的账户。")}</p> :
              <div className="nc-table-wrap"><table className="nc-admin-account-table">
                <thead><tr><th scope="col">{t("Account","账户")}</th><th scope="col">{t("Current role","当前角色")}</th><th scope="col">{t("Email verification","邮箱验证")}</th><th scope="col">{t("Change role","更改角色")}</th></tr></thead>
                <tbody>{filteredAccessUsers.map(person => {
                  const nextRole = roles[person.id] ?? person.role;
                  return <tr key={person.id}>
                    <td><strong>{person.name}</strong>{person.id === data.user.id && <small> · {t("You","你")}</small>}<small className="nc-admin-cell-subtitle">{person.email}</small></td>
                    <td><span className="nc-admin-status" data-status={person.role}>{roleLabel(person.role, language)}</span></td>
                    <td>{person.emailVerified ? t("Verified","已验证") : t("Unverified","未验证")}</td>
                    <td><div className="nc-admin-toolbar">
                      <select aria-label={t(`New role for ${person.name}`, `${person.name} 的新角色`)} disabled={busy} value={nextRole} onChange={e=>setRoles(current => {
                        const updated = {...current};
                        const role = e.target.value as Role;
                        if (role === person.role) delete updated[person.id]; else updated[person.id] = role;
                        return updated;
                      })}>
                        {ROLE_ORDER.map(role=><option key={role} value={role}>{roleLabel(role, language)}</option>)}
                      </select>
                      <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy || nextRole === person.role} onClick={() => {
                        if (!window.confirm(t(`Change ${person.name}’s role to ${roleLabel(nextRole, language)}?`, `确定将 ${person.name} 的角色改为「${roleLabel(nextRole, language)}」？`))) return;
                        void action(async () => {
                          await api("/admin/users/"+person.id+"/role",{role:nextRole});
                          setRoles(current => { const updated = {...current}; delete updated[person.id]; return updated; });
                        }, t("Access updated.","权限已更新。"));
                      }}>{t("Save role","保存角色")}</button>
                    </div></td>
                  </tr>;
                })}</tbody>
              </table></div>}
          </section>
        </>}

        {activeTab==="marketplace" && manager && (
          <div className="rbp-tabs" role="tablist" aria-label={t("Project Board sections","项目广场子栏目")}>
            <button
              type="button"
              role="tab"
              className="rbp-tab"
              aria-selected={marketplaceSubTab==="recruitment"}
              onClick={()=>navigateTab("marketplace", { marketplaceSub: "recruitment", keepAlerts: true })}
            >
              {t("Positions & project interest","招募职位与项目意向")}
            </button>
            <button
              type="button"
              role="tab"
              className="rbp-tab"
              aria-selected={marketplaceSubTab==="projects"}
              onClick={()=>navigateTab("marketplace", { marketplaceSub: "projects", keepAlerts: true })}
            >
              {t("Projects & invitations","项目立项与邀请")} ({data.projects.length})
            </button>
          </div>
        )}

        {shouldMountRecruitment && <div hidden={activeTab!=="marketplace" || marketplaceSubTab!=="recruitment"}><RecruitmentPanel people={data.users} onViewPerson={viewPerson} /></div>}

        {activeTab === "marketplace" && marketplaceSubTab === "projects" && manager && <>
          <div className="nc-card nc-admin-section-head nc-admin-toolbar-panel">
            <label>{t("Search projects","搜索项目")}<input type="search" value={projectSearch} onChange={e => setProjectSearch(e.target.value)} placeholder={t("Project name, skill or language","项目名称、技能或语言")}/></label>
            <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} aria-expanded={editor === "project"} onClick={() => openEditor("project")}>{t("New project","创建项目")}</button>
          </div>
          {editor === "project" && <form className="nc-card nc-admin-editor" onSubmit={e=>{e.preventDefault();if(busy)return;action(async()=>{await api("/admin/projects",project);setProject(EMPTY_PROJECT);finishEditor("project");},t("Project created.","项目已创建。"));}}>
            <div className="nc-admin-section-head">
              <h2 id="nc-admin-editor" tabIndex={-1}>{t("Create project","创建项目")}</h2>
              <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={closeEditor}>{t("Close editor","关闭编辑器")}</button>
            </div>
            {publishedTrials.length === 0 && (
              <div className="rbp-status-line rbp-status-line--warn" role="status">
                <span>
                  {t(
                    "No published simulation trial is available yet. Publish a trial in Project Simulation Training first.",
                    "当前暂无已发布的模拟试标测评，请先在「项目模拟培训」发布试标测评。",
                  )}
                </span>
                <div className="rbp-row">
                  <button type="button" className="rbp-btn rbp-btn-sm" onClick={() => navigateTab("training", { trainingSub: "library" })}>
                    {t("Go to Project Simulation Training", "前往项目模拟培训")}
                  </button>
                </div>
              </div>
            )}
            <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
            {(["title","description","language","incentive"] as const).map(field=><label key={field}>
              {({title:t("Title","标题"),description:t("Description","说明"),language:t("Language","语言"),incentive:t("Incentive","报酬")})[field]}
              {field==="description"?<textarea required value={project[field]} onChange={e=>setProject({...project,[field]:e.target.value})}/>:<input required value={project[field]} onChange={e=>setProject({...project,[field]:e.target.value})}/>}
            </label>)}
            <label>{t("Slots","名额")}<input type="number" required min="1" max="10000" step="1" value={project.slots} onChange={e=>setProject({...project,slots:Number(e.target.value)})}/></label>
            <label>{t("Trial assessment","模拟试标测评")}<select required value={project.trialAssessmentId} onChange={e=>{const trial=data.assessments.find(a=>a.id===e.target.value);setProject({...project,trialAssessmentId:e.target.value,skill:trial?.skill||""});}}>
              <option value="">{t("Select trial assessment","选择模拟试标测评")}</option>
              {publishedTrials.map(a=><option key={a.id} value={a.id}>{displayContent(a.title, language)} · {skillLabel(a.skill, language)}</option>)}
            </select></label>
            <label>{t("Required skill (from trial assessment)","所需技能（由试标测评确定）")}<input readOnly value={skillLabel(project.skill, language)}/></label>
            <div className="rbp-row">
              <button type="submit" className="rbp-btn rbp-btn-primary" disabled={busy}>{t("Create project","创建项目")}</button>
            </div>
            </fieldset>
          </form>}
          <div className="nc-admin-project-board">
            {(["open", "closed"] as const).map(status => {
              const projects = matchingProjects.filter(p => p.status === status);
              return <section key={status} className="nc-admin-board-column" aria-label={statusLabel(status, language)}>
                <header className="nc-admin-section-head"><h2>{statusLabel(status, language)}</h2><span className="nc-admin-status" data-status={status}>{projects.length}</span></header>
                {projects.length === 0 && <p className="nc-hint">{t("No matching projects.","没有符合条件的项目。")}</p>}
                {projects.map(p => {
                  const invitations = data.invitations.filter(i => i.projectId === p.id);
                  const linkedTrial = data.assessments.find(a => a.id === p.trialAssessmentId);
                  const expanded = expandedProject === p.id;
                  return <article className="nc-card nc-admin-board-card" key={p.id}>
                    <h3>{displayContent(p.title, language)}</h3>
                    <p>{skillLabel(p.skill, language)}{p.language ? ` · ${p.language}` : ""}</p>
                    <p>{p.slots} {t("slots","名额")} · {invitations.length} {t("invitations","份邀请")}</p>
                    <button type="button" className="rbp-btn rbp-btn-sm" aria-expanded={expanded} onClick={() => setExpandedProject(expanded ? "" : p.id)}>{expanded ? t("Hide details","收起详情") : t("View project","查看项目")}</button>
                    {expanded && <div className="nc-item">
                      <p className="nc-admin-multiline">{displayContent(p.description, language)}</p>
                      <p>{t("Incentive","报酬")} · {p.incentive}</p>
                      {linkedTrial && <p>{t("Linked simulation","关联模拟题")} · {displayContent(linkedTrial.title, language)}</p>}
                      <h4>{t("Invitations","邀请记录")}</h4>
                      {invitations.length ? <ul className="nc-admin-invitations">
                        {invitations.map(i => <li key={i.id}>{data.users.find(u => u.id === i.userId)?.name || i.userId} · {i.directAssigned && `${t("Direct dispatch","直接派发")} · `}{statusLabel(i.status, language)}</li>)}
                      </ul> : <p>{t("No invitations yet.","暂无邀请。")}</p>}
                      <div className="nc-admin-toolbar">
                        <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => action(
                          () => api("/admin/projects/"+p.id+"/state",{status:p.status==="open"?"closed":"open"}),
                          p.status==="open" ? t("Project closed. Existing invitations remain.","项目已关闭，已有邀请仍可查看。") : t("Project reopened.","项目已重新开放。")
                        )}>{p.status==="open" ? t("Close project","关闭项目") : t("Reopen project","重新开放项目")}</button>
                        {p.status === "open" && <>
                          <button type="button" className="rbp-btn rbp-btn-sm" onClick={() => { setInviteProject(p.id); setInviteUser(""); focusSection("nc-admin-project-invite"); }}>{t("Invite qualified talent","邀请具备资质的人才")}</button>
                          <button type="button" className="rbp-btn rbp-btn-sm" onClick={() => openDirectIssueInTraining({projectId:p.id})}>{t("Open simulation dispatch","前往模拟题派发")}</button>
                        </>}
                      </div>
                    </div>}
                  </article>;
                })}
              </section>;
            })}
          </div>
          <section className="nc-card" id="nc-admin-project-invite" tabIndex={-1}>
            <h2>{t("Invite qualified talent","邀请符合条件的人才")}</h2>
            <label>{t("Project","项目")}<select value={selectedProject?.status === "open" ? inviteProject : ""} onChange={e=>{setInviteProject(e.target.value);setInviteUser("");}}>
              <option value="">{t("Select project","选择项目")}</option>
              {data.projects.filter(p=>p.status==="open").map(p=><option value={p.id} key={p.id}>{displayContent(p.title, language)}</option>)}
            </select></label>
            <label>{t("Qualified person","已通过该技能的人才")}<select value={inviteUser} onChange={e=>setInviteUser(e.target.value)}>
              <option value="">{t("Select person","选择人才")}</option>
              {eligible.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
            </select></label>
            {selectedProject?.status === "open" && !eligible.length && <p>{t("No qualified people are available for this skill.","该技能暂无符合条件的人才。")}</p>}
            <div className="rbp-row">
              <button type="button" className="rbp-btn" disabled={selectedProject?.status !== "open" || !inviteUser || busy} onClick={()=>action(()=>api("/admin/projects/"+inviteProject+"/invite",{userId:inviteUser}),t("Invitation recorded.","邀请已记录。"))}>{t("Send invitation","发出邀请")}</button>
              <button type="button" className="rbp-btn rbp-btn-primary" onClick={() => openDirectIssueInTraining({ projectId: inviteProject || undefined })}>{t("Direct issue in Project Simulation Training →", "前往「项目模拟培训」直接派题 →")}</button>
            </div>
          </section>
        </>}

        {activeTab==="assessments" && (visibleSkillMode
          ? validSkillMode
            ? <OpusAssessmentEditor key={visibleSkillMode.kind === "new" ? "new" : `${visibleSkillMode.kind}:${visibleSkillMode.id}:${skillSource?.draftRevision ?? ""}`}
                mode={visibleSkillMode} source={skillSource} t={t} language={language} busy={busy}
                onDirty={setSkillDirty} onExit={closeSkill} onSave={saveSkill} />
            : <section className="opus-empty"><p>{t("This assessment or draft is no longer available.","该测评或草稿已不可用。")}</p>
                <button type="button" className="rbp-btn" onClick={closeSkill}>{t("Back to assessment library","返回题库")}</button></section>
          : <>
            {manager && <nav className="opus-tabs" aria-label={t("Skills Assessments sections","能力测评子栏目")}>
              <button type="button" className="rbp-btn" aria-current={effectiveAssessmentsSubTab === "library" ? "page" : undefined}
                onClick={() => navigateTab("assessments", {assessmentsSub:"library",keepAlerts:true})}>
                {t("Assessment library","测评题库")} {skillAssessments.length}
              </button>
              <button type="button" className="rbp-btn" aria-current={effectiveAssessmentsSubTab === "reviews" ? "page" : undefined}
                onClick={() => openReviewQueue("skill")}>
                {t("Assessment reviews","答卷评审")}{skillPendingCount > 0 && <span className="opus-badge">{skillPendingCount}</span>}
              </button>
              <button type="button" className="rbp-btn" aria-current={effectiveAssessmentsSubTab === "metrics" ? "page" : undefined}
                onClick={() => navigateTab("assessments", {assessmentsSub:"metrics",keepAlerts:true})}>
                {t("Assessment data","测评数据")}
              </button>
            </nav>}
            {manager && effectiveAssessmentsSubTab !== "reviews" ? <OpusAssessmentLibrary
              assessments={matchingSkills} allCount={skillAssessments.length} attempts={skillAttempts}
              view={effectiveAssessmentsSubTab} search={assessmentSearch} setSearch={setAssessmentSearch}
              status={assessmentAvailability} setStatus={setAssessmentAvailability} kind={assessmentKind} setKind={setAssessmentKind}
              language={language} t={t} busy={busy}
              onAction={(intent, item) => {
                if (intent === "reviews") openReviewQueue("skill", "all", item.id);
                else if (intent === "toggle") void action(
                  () => api("/admin/assessments/"+encodeURIComponent(item.id)+"/state",{published:!item.published}),
                  item.published ? t("Assessment withdrawn; existing drafts and results are kept.","测评已下架，已有草稿与结果仍可查看。") : t("Assessment available again for new attempts.","测评已重新上架，可发起新的尝试。"));
                else openSkill({kind:intent,id:item.id});
              }} /> : renderReviewPanel("skill")}
          </>)}

        {activeTab === "training" && <>
          {manager && (
            <div className="rbp-tabs" role="tablist" aria-label={t("Project Simulation Training sections","项目模拟培训子栏目")}>
              <button type="button" role="tab" className="rbp-tab" aria-selected={effectiveTrainingSubTab === "library"} onClick={() => navigateTab("training", { trainingSub: "library", keepAlerts: true })}>
                {t("Simulation catalog","模拟培训列表")} ({trialAssessments.length})
              </button>
              <button type="button" role="tab" className="rbp-tab" aria-selected={effectiveTrainingSubTab === "assign"} onClick={() => navigateTab("training", { trainingSub: "assign", keepAlerts: true })}>
                {t("Direct issue","直接派发")}
              </button>
              <button type="button" role="tab" className="rbp-tab" aria-selected={effectiveTrainingSubTab === "reviews"} onClick={() => openReviewQueue("training")}>
                {t("Submission reviews","答卷评审")} ({trialPendingCount})
              </button>
            </div>
          )}
          {!manager || effectiveTrainingSubTab === "reviews" ? (
            renderReviewPanel("training")
          ) : effectiveTrainingSubTab === "assign" ? (
            renderDirectAssignPanel()
          ) : (
            <>
              <div className="nc-card nc-admin-toolbar-panel">
                <div className="nc-admin-section-head">
                  <h2>{t("Simulation trials and materials","模拟试标与培训材料")}</h2>
                  <div className="nc-admin-toolbar">
                    <button type="button" className="rbp-btn" disabled={busy} aria-expanded={editor === "m034"} onClick={() => openEditor("m034")}>{t("Import M034","导入 M034")}</button>
                    <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} aria-expanded={editor === "trial"} onClick={() => openEditor("trial")}>{t("New simulation trial","新建模拟试标")}</button>
                  </div>
                </div>
                <div className="nc-people-filters" role="group" aria-label={t("Filter simulation trials","筛选模拟试标")}>
                  <label>{t("Search simulations","搜索模拟培训")}<input type="search" value={trialSearch} onChange={e => setTrialSearch(e.target.value)} placeholder={t("Title or skill","标题或技能")} /></label>
                  <label>{t("Availability","上架状态")}<select value={trialAvailability} onChange={e => setTrialAvailability(e.target.value as typeof trialAvailability)}>
                    <option value="all">{t("All statuses","全部状态")}</option>
                    <option value="published">{t("Available","已上架")}</option>
                    <option value="withdrawn">{t("Withdrawn","已下架")}</option>
                  </select></label>
                </div>
              </div>
              <section hidden={editor !== "m034"} className="nc-admin-m034-editor">
                {editor === "m034" && <header className="nc-admin-section-head">
                  <h2 id="nc-admin-editor" tabIndex={-1}>{t("Import M034","导入 M034")}</h2>
                  <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={closeEditor}>{t("Close editor","关闭编辑器")}</button>
                </header>}
                <M034PublishPanel
                  projects={data.projects}
                  disabled={busy || workspaceFrozen || editor !== "m034"}
                  onPublished={() => action(async () => {}, t("M034 project simulation training published.","M034 项目模拟培训题已发布。"))}
                  onOpenProjects={() => navigateTab("marketplace", { marketplaceSub: "projects" })}
                />
              </section>
                {editor === "trial" && <form className="nc-card nc-admin-editor" onSubmit={e=>{
                  e.preventDefault();
                  if (busy) return;
                  if(trialTotal!==100){setError(t("Question points must total 100.","题目总分必须为 100 分。"));return;}
                  action(async()=>{await api("/admin/assessments",{...trialAssessment,kind:"trial",materials:trialAssessment.materialTitle||trialAssessment.materialBody||trialAssessment.materialUrl?[{title:trialAssessment.materialTitle,body:trialAssessment.materialBody,...(trialAssessment.materialUrl.trim()?{url:trialAssessment.materialUrl.trim()}:{})}]:[],questions:trialQuestions,published:true});setTrialAssessment(emptyTrialForm());setTrialQuestions([]);finishEditor("trial");},t("Assessment published.","项目模拟试标题已发布。"));
                }}>
                  <div className="nc-admin-section-head">
                    <h2 id="nc-admin-editor" tabIndex={-1}>{t("Create simulation trial & materials","创建项目模拟试标与培训材料")}</h2>
                    <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={closeEditor}>{t("Close editor","关闭编辑器")}</button>
                  </div>
                  <p>{t("Create a written or single-choice project trial with optional training materials. Use Import M034 to publish an interactive package.","创建文字或单选类项目模拟试标题及可选培训材料；M034 交互模拟题请使用「导入 M034」发布。")}</p>
                  <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
                  <label>{t("Title","标题")}<input required value={trialAssessment.title} onChange={e=>setTrialAssessment({...trialAssessment,title:e.target.value})}/></label>
                  <label>{t("Description","说明")}<textarea required value={trialAssessment.description} onChange={e=>setTrialAssessment({...trialAssessment,description:e.target.value})}/></label>
                  <label>{t("Skill","技能")}<input required value={trialAssessment.skill} onChange={e=>setTrialAssessment({...trialAssessment,skill:e.target.value})}/></label>
                  <div className="nc-row">
                    <label>{t("Passing score","通过分数")}<input type="number" min="1" max="100" step="1" required value={trialAssessment.passScore} onChange={e=>setTrialAssessment({...trialAssessment,passScore:Number(e.target.value)})}/></label>
                    <label>{t("Maximum attempts","最多尝试次数")}<input type="number" min="1" max="10" step="1" required value={trialAssessment.maxAttempts} onChange={e=>setTrialAssessment({...trialAssessment,maxAttempts:Number(e.target.value)})}/></label>
                  </div>
                  <label>{t("Training material title (optional)","培训材料标题（可选）")}<input maxLength={200} required={!!trialAssessment.materialBody.trim()||!!trialAssessment.materialUrl.trim()} value={trialAssessment.materialTitle} onChange={e=>setTrialAssessment({...trialAssessment,materialTitle:e.target.value})}/></label>
                  <label>{t("Training instructions or material","培训说明或材料内容")}<textarea maxLength={20000} value={trialAssessment.materialBody} onChange={e=>setTrialAssessment({...trialAssessment,materialBody:e.target.value})}/></label>
                  <label>{t("Training material link (optional)","培训材料链接（可选）")}<input type="url" maxLength={2000} placeholder="https://…" value={trialAssessment.materialUrl} onChange={e=>setTrialAssessment({...trialAssessment,materialUrl:e.target.value})}/></label>
                  <h3>{t("Questions","题目")} · {trialTotal}/100</h3>
                  <p className="nc-hint">{t("Points across all questions must total exactly 100 to publish.","所有题目的分值合计必须正好为 100 分才能发布。")}</p>
                  {trialQuestions.map((q,i)=><div className="nc-question" key={q.id}>
                    <div className="nc-row">
                      <strong>{t("Question","题目")} {i+1}</strong>
                      <button type="button" className="rbp-btn rbp-btn-sm" onClick={()=>setTrialQuestions(trialQuestions.filter((_,j)=>j!==i))}>{t("Remove","删除")}</button>
                    </div>
                    <label>{t("Prompt","题目内容")}<textarea required value={q.prompt} onChange={e=>editTrialQuestion(i,{prompt:e.target.value})}/></label>
                    <div className="nc-row">
                      <label>{t("Answer type","回答类型")}<select value={q.type} onChange={e=>editTrialQuestion(i,{type:e.target.value as Question["type"],options:[],answerKey:""})}>
                        <option value="text">{t("Written answer","文字回答")}</option>
                        <option value="choice">{t("Single choice","单选")}</option>
                      </select></label>
                      <label>{t("Points","分值")}<input type="number" required min="1" max="100" value={q.maxPoints} onChange={e=>editTrialQuestion(i,{maxPoints:Number(e.target.value)})}/></label>
                    </div>
                    {q.type==="choice" && <>
                      <label>{t("Options, one per line","选项，每行一个")}<textarea required value={(q.options||[]).join("\n")} onChange={e=>editTrialQuestion(i,{options:e.target.value.split("\n")})}/></label>
                      <label>{t("Correct answer (must match an option)","正确答案（须与选项完全一致）")}<input required value={q.answerKey||""} onChange={e=>editTrialQuestion(i,{answerKey:e.target.value})}/></label>
                    </>}
                  </div>)}
                  <div className="nc-actions">
                    <button type="button" className="rbp-btn" onClick={()=>setTrialQuestions([...trialQuestions,emptyQuestion()])}>{t("Add question","添加题目")}</button>
                    <button type="submit" className="rbp-btn rbp-btn-primary" disabled={busy||!trialQuestions.length||trialQuestions.some(q=>q.type==="choice" && (!q.options?.includes(q.answerKey||"")||q.options.filter(Boolean).length<2))}>{t("Publish simulation trial","发布项目模拟试标题")}</button>
                  </div>
                  </fieldset>
                </form>}
              {matchingTrials.length === 0 && <div className="nc-card"><p>{t("No simulation trials match these filters.","没有符合筛选条件的模拟试标。")}</p></div>}
              <div className="nc-admin-project-board">
                {matchingTrials.map(a => {
                  const linked = data.projects.filter(p => p.trialAssessmentId === a.id);
                  const openLinked = linked.filter(p => p.status === "open");
                  const progress = simulationProgress(a.id);
                  const pending = trialAttempts.filter(attempt => attempt.assessmentId === a.id && attempt.status === "submitted").length;
                  const expanded = expandedTrial === a.id;
                  return <article className="nc-card nc-admin-training-card" key={a.id}>
                    <header className="nc-admin-section-head">
                      <h3>{displayContent(a.title, language)}{a.isSample && ` · ${t("Sample","示例")}`}</h3>
                      <span className="nc-admin-status" data-status={a.published ? "published" : "withdrawn"}>{a.published ? t("Available","已上架") : t("Withdrawn","已下架")}</span>
                    </header>
                    <p>{skillLabel(a.skill, language)} · {a.questions.length} {t("questions","道题")}{a.questions.some(q => q.type === "m034") && " · M034"}</p>
                    {linked.length > 0 && <p>{t("Linked projects","关联项目")} · {linked.map(p => displayContent(p.title, language)).join(" · ")}</p>}
                    <dl className="nc-admin-progress">
                      <div><dt>{t("Active invitations","有效邀请")}</dt><dd>{progress.assigned}</dd></div>
                      <div><dt>{t("No attempt","尚无作答")}</dt><dd>{progress.awaitingStart}</dd></div>
                      <div><dt>{t("In progress","作答中")}</dt><dd>{progress.draft}</dd></div>
                      <div><dt>{t("Awaiting review","待评审")}</dt><dd>{progress.submitted}</dd></div>
                      <div><dt>{t("Graded","已评分")}</dt><dd>{progress.graded}</dd></div>
                    </dl>
                    <div className="nc-admin-toolbar">
                      <button type="button" className="rbp-btn rbp-btn-sm" aria-expanded={expanded} onClick={() => setExpandedTrial(expanded ? "" : a.id)}>{expanded ? t("Hide details","收起详情") : t("View materials","查看材料")}</button>
                      <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => openReviewQueue("training", pending ? "pending" : "all", a.id)}>{t("Reviews","评审")} ({pending})</button>
                      {a.published && openLinked.length > 0 && <button type="button" className="rbp-btn rbp-btn-sm rbp-btn-primary" onClick={() => openDirectIssueInTraining({projectId: openLinked[0].id})}>{t("Dispatch","派发")}</button>}
                    </div>
                    {expanded && <div className="nc-item">
                      <p className="nc-admin-multiline">{displayContent(a.description, language)}</p>
                      {a.materials?.map((m,i)=><p key={i}>
                        <strong>{displayContent(m.title, language)}</strong> {displayContent(m.body, language)}
                        {m.url && <> · <a href={m.url} target="_blank" rel="noopener noreferrer">{t("Open material","打开材料")}</a></>}
                      </p>)}
                      <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => action(
                        () => api("/admin/assessments/"+encodeURIComponent(a.id)+"/state",{published:!a.published}),
                        a.published ? t("Trial withdrawn; submissions and results are kept.","试标已下架，提交与结果仍可查看。") : t("Trial available again for new attempts.","试标已重新上架，可发起新的尝试。")
                      )}>{a.published ? t("Withdraw","下架") : t("Make available","上架")}</button>
                    </div>}
                  </article>;
                })}
              </div>
            </>
          )}
        </>}
      </div>
    </div>
  </main>;
}
