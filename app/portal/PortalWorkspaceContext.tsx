"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type {
  Assessment,
  Attempt,
  DashboardResponse,
  Invitation,
  LearningProgress,
  MeResponse,
  Profile,
} from "@/lib/types";
import { systemText } from "@/lib/presentation";
import { PORTAL_SECTION_PATH, TRIAL_EDITOR_PATH } from "./portal-contract";
import {
  MAX_ATTEMPT_BYTES,
  MAX_ATTEMPT_FILES,
  MAX_FILE_BYTES,
} from "@/lib/upload-limits";
import {
  beginExclusiveAction,
  countAttemptsByStatus,
  countInvitationsByStatus,
  endExclusiveAction,
  filterAttemptsByStatus,
  filterInvitationsByStatus,
  type AttemptStatusFilter,
  type InvitationStatusFilter,
} from "@/lib/candidate-workspace";
import { sessionWorkspaceBlock } from "@/lib/account-presentation";
import { useSession } from "@/app/useSession";
import { useSiteLanguage } from "@/app/useSiteLanguage";
import {
  blankEditableProfile,
  mergeServerProfile,
  type EditableProfile,
} from "./portal-contract";

export type PortalWorkspaceValue = {
  language: "en" | "zh";
  setLanguage: (l: "en" | "zh") => void;
  t: (en: string, zh: string) => string;
  data: DashboardResponse | null;
  development: boolean;
  profile: EditableProfile;
  setProfile: (p: EditableProfile) => void;
  loading: boolean;
  busy: boolean;
  error: string;
  notice: string;
  assessment: Assessment | null;
  attempt: Attempt | null;
  answers: Record<string, string>;
  setAnswers: (a: Record<string, string>) => void;
  conflict: boolean;
  verificationPreview: string;
  syncNeeded: boolean;
  editorFocusRequest: number;
  attemptFilter: AttemptStatusFilter;
  setAttemptFilter: (f: AttemptStatusFilter) => void;
  invitationFilter: InvitationStatusFilter;
  setInvitationFilter: (f: InvitationStatusFilter) => void;
  dirty: boolean;
  profileDirty: boolean;
  hasUnsavedChanges: boolean;
  attemptUploadFull: boolean;
  workspaceFrozen: boolean;
  barrierReason: ReturnType<typeof sessionWorkspaceBlock> | null;
  editorHeadRef: React.RefObject<HTMLHeadingElement | null>;
  action: (work: () => Promise<void>) => Promise<void>;
  reloadForLiveSession: () => Promise<void>;
  retrySync: () => Promise<void>;
  openAssessment: (id: string, invitationId?: string) => Promise<void>;
  viewAttempt: (item: Attempt) => Promise<void>;
  save: () => Promise<void>;
  submit: () => Promise<void>;
  upload: (file: File) => Promise<void>;
  acknowledge: (id: string, version: number) => Promise<void>;
  refresh: () => Promise<DashboardResponse>;
  saveProfile: () => Promise<void>;
  resendVerification: () => Promise<void>;
  attemptCounts: ReturnType<typeof countAttemptsByStatus>;
  filteredAttempts: Attempt[];
  invitationCounts: ReturnType<typeof countInvitationsByStatus>;
  filteredInvitations: Invitation[];
  closeEditor: () => void;
  respondInvitation: (id: string, accept: boolean) => Promise<void>;
  reloadConflictAttempt: () => Promise<void>;
};

const PortalWorkspaceContext = createContext<PortalWorkspaceValue | null>(null);

export function usePortalWorkspace() {
  const ctx = useContext(PortalWorkspaceContext);
  if (!ctx) throw new Error("usePortalWorkspace outside provider");
  return ctx;
}

export function PortalWorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language, setLanguage } = useSiteLanguage("en");
  const { status: sessionStatus, user: sessionUser } = useSession();
  const t = useCallback(
    (en: string, zh: string) => (language === "zh" ? zh : en),
    [language],
  );

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [development, setDevelopment] = useState(false);
  const [profile, setProfile] = useState<EditableProfile>(blankEditableProfile());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [verificationPreview, setVerificationPreview] = useState("");
  const [syncNeeded, setSyncNeeded] = useState(false);
  const [editorFocusRequest, setEditorFocusRequest] = useState(0);
  const [attemptFilter, setAttemptFilter] =
    useState<AttemptStatusFilter>("all");
  const [invitationFilter, setInvitationFilter] =
    useState<InvitationStatusFilter>("all");
  const editorHeadRef = useRef<HTMLHeadingElement | null>(null);
  const busyLock = useRef(false);

  const dirty =
    !!attempt && JSON.stringify(answers) !== JSON.stringify(attempt.answers);
  const profileDirty =
    !!data &&
    JSON.stringify(profile) !==
      JSON.stringify(mergeServerProfile(data.profile ?? null));
  const hasUnsavedChanges = dirty || profileDirty;
  const attemptFileBytes =
    attempt?.files.reduce((sum, file) => sum + (file.size ?? 0), 0) ?? 0;
  const attemptUploadFull =
    !!attempt &&
    (attempt.files.length >= MAX_ATTEMPT_FILES ||
      attemptFileBytes >= MAX_ATTEMPT_BYTES);

  const refresh = useCallback(async () => {
    const result = await api<DashboardResponse>("/dashboard");
    setData(result);
    setSyncNeeded(false);
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await api<MeResponse>("/me");
        if (!active) return;
        if (!me.user) {
          router.replace("/login");
          return;
        }
        if (me.user.role !== "candidate") {
          router.replace("/admin");
          return;
        }
        setDevelopment(me.development);
        const result = await api<DashboardResponse>("/dashboard");
        if (active) {
          setData(result);
          setProfile(mergeServerProfile(result.profile));
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Unable to load");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  // Redirect when /me reports a changed role for the same signed-in user.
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
    if (sessionUser.role !== "candidate") {
      router.replace("/admin");
    }
  }, [sessionStatus, sessionUser, data, router]);

  const sessionBlock = sessionWorkspaceBlock(
    data?.user.id,
    sessionStatus,
    sessionUser,
  );
  const barrierReason = sessionBlock === "none" ? null : sessionBlock;
  const workspaceFrozen = barrierReason !== null;

  async function action(work: () => Promise<void>) {
    if (
      sessionWorkspaceBlock(data?.user.id, sessionStatus, sessionUser) !==
      "none"
    ) {
      return;
    }
    if (!beginExclusiveAction(busyLock)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error
          ? systemText(e.message, language)
          : t("Request failed. Please try again.", "请求失败，请重试。"),
      );
    } finally {
      endExclusiveAction(busyLock);
      setBusy(false);
    }
  }

  async function reloadForLiveSession() {
    if (!beginExclusiveAction(busyLock)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!sessionUser) {
        router.replace("/login");
        return;
      }
      if (sessionUser.role !== "candidate") {
        router.replace("/admin");
        return;
      }
      const result = await refresh();
      setProfile(mergeServerProfile(result.profile));
      setAssessment(null);
      setAttempt(null);
      setAnswers({});
      setConflict(false);
      setVerificationPreview("");
      setSyncNeeded(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? systemText(e.message, language)
          : t("Request failed. Please try again.", "请求失败，请重试。"),
      );
    } finally {
      endExclusiveAction(busyLock);
      setBusy(false);
    }
  }

  function requireSavedProfile(): boolean {
    if (!profileDirty) return true;
    setError(
      t(
        "Save your profile changes before opening an assessment or draft.",
        "请先保存档案修改，再打开测评或草稿。",
      ),
    );
    setNotice("");
    return false;
  }

  async function safeRefreshAfterWrite() {
    try {
      await refresh();
    } catch {
      setSyncNeeded(true);
    }
  }

  async function retrySync() {
    const keepLocal = hasUnsavedChanges;
    if (
      keepLocal &&
      !window.confirm(
        t(
          "You have unsaved changes. Refresh status anyway? Local answers and profile edits stay in this tab until you save or leave.",
          "你有尚未保存的修改。仍要刷新状态吗？本页的答案与档案编辑会保留，直到你保存或离开。",
        ),
      )
    )
      return;
    await action(async () => {
      await refresh();
      setSyncNeeded(false);
      setNotice(
        keepLocal
          ? t(
              "Status refreshed from the server. Unsaved local edits were kept.",
              "已从服务器刷新状态；未保存的本地修改仍保留。",
            )
          : t("Status refreshed from the server.", "已从服务器刷新状态。"),
      );
    });
  }

  function mergeAttempt(next: Attempt) {
    setData((current) =>
      current
        ? {
            ...current,
            basicPassed:
              current.basicPassed ||
              (next.kind === "basic" &&
                next.status === "graded" &&
                next.passed === true),
            attempts: [
              next,
              ...current.attempts.filter((item) => item.id !== next.id),
            ],
          }
        : current,
    );
  }

  function mergeProfile(next: Profile) {
    setData((current) => (current ? { ...current, profile: next } : current));
  }

  function mergeProgress(next: LearningProgress) {
    setData((current) =>
      current
        ? {
            ...current,
            learningProgress: [
              ...current.learningProgress.filter(
                (item) =>
                  !(
                    item.assessmentId === next.assessmentId &&
                    item.version === next.version
                  ),
              ),
              next,
            ],
          }
        : current,
    );
  }

  function mergeInvitation(next: Invitation) {
    setData((current) =>
      current
        ? {
            ...current,
            invitations: current.invitations.map((item) =>
              item.id === next.id ? { ...item, ...next } : item,
            ),
          }
        : current,
    );
  }

  async function openAssessment(id: string, invitationId?: string) {
    if (dirty) {
      setError(
        t(
          "Save your current answers before opening another assessment.",
          "请先保存当前答案，再打开其他测评。",
        ),
      );
      return;
    }
    if (!requireSavedProfile()) return;
    await action(async () => {
      const details = await api<{ assessment: Assessment }>(
        `/assessments/${encodeURIComponent(id)}`,
      );
      const result = await api<{ attempt: Attempt }>("/attempts", {
        assessmentId: id,
        ...(invitationId ? { invitationId } : {}),
      });
      setAssessment(details.assessment);
      setAttempt(result.attempt);
      setAnswers(result.attempt.answers);
      setConflict(false);
      setEditorFocusRequest((value) => value + 1);
      mergeAttempt(result.attempt);
      router.push(
        result.attempt.kind === "trial"
          ? TRIAL_EDITOR_PATH
          : PORTAL_SECTION_PATH.assessments,
      );
      await safeRefreshAfterWrite();
    });
  }

  async function viewAttempt(item: Attempt) {
    if (dirty) {
      setError(
        t(
          "Save your current answers before opening another attempt.",
          "请先保存当前答案，再打开其他记录。",
        ),
      );
      return;
    }
    if (!requireSavedProfile()) return;
    await action(async () => {
      const details = await api<{ assessment: Assessment }>(
        `/assessments/${encodeURIComponent(item.assessmentId)}`,
      );
      setAssessment(details.assessment);
      setAttempt(item);
      setAnswers(item.answers);
      setConflict(false);
      setEditorFocusRequest((value) => value + 1);
      router.push(
        item.kind === "trial"
          ? TRIAL_EDITOR_PATH
          : PORTAL_SECTION_PATH.assessments,
      );
    });
  }

  async function save() {
    if (!attempt) return;
    await action(async () => {
      try {
        const result = await api<{ attempt: Attempt }>(
          `/attempts/${encodeURIComponent(attempt.id)}`,
          { answers, revision: attempt.revision },
          "PATCH",
        );
        setAttempt(result.attempt);
        setAnswers(result.attempt.answers);
        mergeAttempt(result.attempt);
        setNotice(
          t(
            "Answers saved to your account. They have not been submitted.",
            "答案已保存到账户，尚未提交。",
          ),
        );
        await safeRefreshAfterWrite();
      } catch (e) {
        if (e instanceof Error && /revision|conflict|409/i.test(e.message))
          setConflict(true);
        throw e;
      }
    });
  }

  async function submit() {
    if (!attempt || dirty) return;
    await action(async () => {
      const result = await api<{ attempt: Attempt }>(
        `/attempts/${encodeURIComponent(attempt.id)}/submit`,
        {},
      );
      setAttempt(result.attempt);
      setAnswers(result.attempt.answers);
      mergeAttempt(result.attempt);
      setNotice(
        result.attempt.status === "graded"
          ? t(
              "Assessment submitted and graded. See your result below.",
              "测评已提交并评分，请查看下方结果。",
            )
          : t(
              "Assessment submitted. Your answers are awaiting review.",
              "测评已提交，答案等待审核。",
            ),
      );
      await safeRefreshAfterWrite();
    });
  }

  async function upload(file: File) {
    if (!attempt) return;
    await action(async () => {
      if (file.size > MAX_FILE_BYTES)
        throw new Error(
          t("Choose a file smaller than 5 MiB.", "请选择小于 5 MiB 的文件。"),
        );
      const currentBytes = attempt.files.reduce(
        (sum, f) => sum + (f.size ?? 0),
        0,
      );
      if (
        attempt.files.length >= MAX_ATTEMPT_FILES ||
        currentBytes + file.size > MAX_ATTEMPT_BYTES
      )
        throw new Error(
          t(
            "Attachment limit reached for this attempt.",
            "本次测评的附件数量或总大小已达上限。",
          ),
        );
      const form = new FormData();
      form.append("file", file);
      const response = await fetch(
        `/api/platform/attempts/${encodeURIComponent(attempt.id)}/files`,
        { method: "POST", credentials: "same-origin", body: form },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || t("Upload failed.", "上传失败。"));
      const saved: Attempt = result.attempt;
      setAttempt(saved);
      setAnswers(saved.answers);
      mergeAttempt(saved);
      setNotice(t("File uploaded to your account.", "文件已上传到账户。"));
      await safeRefreshAfterWrite();
    });
  }

  function acknowledge(id: string, version: number) {
    return action(async () => {
      const result = await api<{ progress: LearningProgress }>(
        `/learning/${encodeURIComponent(id)}/complete`,
        { version },
      );
      mergeProgress(result.progress);
      setNotice(
        t(
          "Reading acknowledgment recorded. It is not a score or a qualification.",
          "已记录阅读确认。这不构成分数，也不构成资格。",
        ),
      );
      await safeRefreshAfterWrite();
    });
  }

  async function saveProfile() {
    await action(async () => {
      const result = await api<{ profile: Profile }>(
        "/profile",
        { ...profile, currentStatus: profile.currentStatus ?? null, experienceStatus: profile.experienceStatus ?? null },
        "PATCH",
      );
      const merged = mergeServerProfile(result.profile);
      setProfile(merged);
      mergeProfile(result.profile);
      setNotice(t("Profile saved.", "档案已保存。"));
      await safeRefreshAfterWrite();
    });
  }

  async function resendVerification() {
    await action(async () => {
      setVerificationPreview("");
      const result = await api<{
        message: string;
        verificationUrl?: string;
      }>("/auth/resend", {});
      setNotice(systemText(result.message, language));
      setVerificationPreview(result.verificationUrl || "");
    });
  }

  function closeEditor() {
    if (attempt?.kind === "trial" && pathname === PORTAL_SECTION_PATH.projects) {
      router.replace(PORTAL_SECTION_PATH.projects);
    }
    setAttempt(null);
    setAssessment(null);
    setAnswers({});
    setConflict(false);
  }

  async function reloadConflictAttempt() {
    if (!attempt) return;
    await action(async () => {
      const latest = await refresh();
      const next = latest.attempts.find((item) => item.id === attempt.id);
      if (!next) throw new Error(t("Draft not found.", "未找到草稿。"));
      setAttempt(next);
      setAnswers(next.answers);
      setConflict(false);
    });
  }

  async function respondInvitation(id: string, accept: boolean) {
    await action(async () => {
      const result = await api<{ invitation: Invitation }>(
        `/invitations/${encodeURIComponent(id)}/respond`,
        { accept },
      );
      mergeInvitation(result.invitation);
      setNotice(
        accept
          ? t(
              "Invitation accepted. You can now start the project trial.",
              "已接受邀请，可以开始项目试标。",
            )
          : t("Invitation declined.", "已拒绝邀请。"),
      );
      await safeRefreshAfterWrite();
    });
  }

  const attemptCounts = countAttemptsByStatus(data?.attempts ?? []);
  const filteredAttempts = filterAttemptsByStatus(
    data?.attempts ?? [],
    attemptFilter,
  );
  const invitationCounts = countInvitationsByStatus(data?.invitations ?? []);
  const filteredInvitations = filterInvitationsByStatus(
    data?.invitations ?? [],
    invitationFilter,
  );

  const value: PortalWorkspaceValue = {
    language,
    setLanguage,
    t,
    data,
    development,
    profile,
    setProfile,
    loading,
    busy,
    error,
    notice,
    assessment,
    attempt,
    answers,
    setAnswers,
    conflict,
    verificationPreview,
    syncNeeded,
    editorFocusRequest,
    attemptFilter,
    setAttemptFilter,
    invitationFilter,
    setInvitationFilter,
    dirty,
    profileDirty,
    hasUnsavedChanges,
    attemptUploadFull,
    workspaceFrozen,
    barrierReason,
    editorHeadRef,
    action,
    reloadForLiveSession,
    retrySync,
    openAssessment,
    viewAttempt,
    save,
    submit,
    upload,
    acknowledge,
    refresh,
    saveProfile,
    resendVerification,
    attemptCounts,
    filteredAttempts,
    invitationCounts,
    filteredInvitations,
    closeEditor,
    respondInvitation,
    reloadConflictAttempt,
  };

  return (
    <PortalWorkspaceContext.Provider value={value}>
      {children}
    </PortalWorkspaceContext.Provider>
  );
}
