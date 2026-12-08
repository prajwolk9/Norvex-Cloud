"use client";

import { type FormEvent, Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import type { User } from "@/lib/types";
import { systemText } from "@/lib/presentation";
import { useSession } from "../useSession";
import FormError, { clearValidField, markInvalidField } from "../components/FormError";
import { useSiteBrand } from "../SiteBrandProvider";
import { siteHomeHref, safeReturnPath } from "../../lib/public-site";
import SiteFooter from "../components/SiteFooter";
import PublicNav from "../components/PublicNav";
import LoadingState from "@/app/components/LoadingState";
import { useSiteLanguage } from "../useSiteLanguage";
import "../candidate.css";
import "../public-pages.css";

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const session = useSession();
  const { status: sessionStatus, user: sessionUser, refresh: refreshSession } = session;

  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const copy = (value: string) => systemText(value, language);

  const verify = params.get("verify");
  const reset = params.get("reset");
  const returnTo = safeReturnPath(params.get("returnTo"));
  const isTokenFlow = Boolean(verify || reset);
  const paramMode = params.get("mode");

  const [mode, setMode] = useState(paramMode === "register" ? "register" : "login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [policiesRead, setPoliciesRead] = useState(false);
  const [completedVerification, setCompletedVerification] = useState<string | null>(null);
  const [completedReset, setCompletedReset] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [previewCode, setPreviewCode] = useState("");
  const busyRef = useRef(false);
  const prevParamMode = useRef(paramMode);

  const verificationDone = !!verify && completedVerification === verify;
  const resetDone = !!reset && completedReset === reset;
  const brandInfo = useSiteBrand();
  const brand = brandInfo.name;

  useEffect(() => {
    if (isTokenFlow) return;
    if (prevParamMode.current !== paramMode) {
      prevParamMode.current = paramMode;
      setMode(paramMode === "register" ? "register" : "login");
      setError("");
      setMessage("");
      setPreview("");
      setPreviewCode("");
      setCodeSent(false);
      setCode("");
    }
  }, [isTokenFlow, paramMode]);

  // Normal auth: redirect already logged-in users using replace to prevent back-looping
  useEffect(() => {
    if (isTokenFlow) return;
    if (sessionStatus === "ready" && sessionUser) {
      let destination = returnTo;
      try {
        destination = destination || safeReturnPath(sessionStorage.getItem("talent-return-to"));
      } catch {}
      const target = sessionUser.role === "candidate" ? (destination || "/portal") : "/admin";
      router.replace(target);
    }
  }, [isTokenFlow, sessionStatus, sessionUser, returnTo, router]);

  const sourceParts = [params.get("utm_source"), params.get("campaign") || params.get("utm_campaign")].filter(
    (value): value is string => !!value && /^[a-zA-Z0-9._-]{1,40}$/.test(value)
  );
  const source = sourceParts.length ? "talent:" + sourceParts.join(":") : "talent";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setPreview("");

    try {
      if (verify) {
        await api("/auth/verify", { token: verify, password, name });
        setMessage("Email verified. You can sign in.");
        setPassword("");
        setCompletedVerification(verify);
      } else if (reset) {
        await api("/auth/reset", { token: reset, password });
        setMessage("Password updated. Return to sign in.");
        setPassword("");
        setCompletedReset(reset);
      } else if (mode === "forgot") {
        const r = await api<{ message: string; resetUrl?: string }>("/auth/forgot", { email });
        setMessage(r.message);
        setPreview(r.resetUrl || "");
      } else if (mode === "register" && !codeSent) {
        if (returnTo) {
          try {
            sessionStorage.setItem("talent-return-to", returnTo);
          } catch {}
        }
        const r = await api<{ message: string; previewCode?: string }>("/auth/send-code", { email });
        setCodeSent(true);
        setMessage(r.message);
        setPreviewCode(r.previewCode || "");
      } else if (mode === "register") {
        await api<{ user: User }>("/auth/verify-code", { name, email, password, code, consent, policiesAccepted: policiesRead, source });
        let destination = returnTo;
        try {
          destination = destination || safeReturnPath(sessionStorage.getItem("talent-return-to"));
          sessionStorage.removeItem("talent-return-to");
        } catch {}
        router.replace(destination || "/portal");
      } else {
        const result = await api<{ user: User }>("/auth/login", { email, password });
        let destination = returnTo;
        try {
          destination = destination || safeReturnPath(sessionStorage.getItem("talent-return-to"));
          sessionStorage.removeItem("talent-return-to");
        } catch {}
        router.replace(result.user.role === "candidate" ? destination || "/portal" : "/admin");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setPreviewCode("");
    try {
      const r = await api<{ message: string; previewCode?: string }>("/auth/send-code", { email });
      setMessage(r.message);
      setPreviewCode(r.previewCode || "");
      setCode("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function changeEmail() {
    setCodeSent(false);
    setCode("");
    setPreviewCode("");
    setError("");
    setMessage("");
  }

  // Normal auth handles loading, error, and redirecting states before rendering form
  if (!isTokenFlow) {
    if (sessionStatus === "loading") {
      return (
        <div className="rb-public-page rb-auth-page">
          <PublicNav variant="talent" />
          <main className="nc-candidate nc-auth rb-auth-container">
            <section className="nc-card rb-auth-card" aria-busy="true" role="status">
              <div className="rb-auth-skeleton-title" />
              <div className="rb-auth-skeleton-subtitle" />
              <div className="rb-auth-skeleton-form">
                <div className="rb-auth-skeleton-field" />
                <div className="rb-auth-skeleton-field" />
                <div className="rb-auth-skeleton-button" />
              </div>
              <p className="nc-muted" style={{ fontSize: 13, textAlign: "center", marginTop: 20 }}>
                {t("Checking account session…", "正在检查登录状态…")}
              </p>
            </section>
          </main>
          <SiteFooter />
        </div>
      );
    }

    if (sessionStatus === "error") {
      return (
        <div className="rb-public-page rb-auth-page">
          <PublicNav variant="talent" />
          <main className="nc-candidate nc-auth rb-auth-container">
            <section className="nc-card rb-auth-card" role="alert">
              <h1>{t("Could not verify session", "无法验证登录状态")}</h1>
              <p>{t("A connection issue occurred while checking your session.", "检查登录状态时发生网络异常，请重试。")}</p>
              <button
                type="button"
                className="nc-button"
                onClick={() => {
                  void refreshSession();
                }}
              >
                {t("Retry", "重试")}
              </button>
              <div className="nc-actions nc-auth-links" style={{ marginTop: 24 }}>
                <Link href={siteHomeHref(brandInfo)}>{t("Back to talent overview", "返回人才计划首页")}</Link>
              </div>
            </section>
          </main>
          <SiteFooter />
        </div>
      );
    }

    if (sessionStatus === "ready" && sessionUser) {
      return (
        <div className="rb-public-page rb-auth-page">
          <PublicNav variant="talent" />
          <main className="nc-candidate nc-auth rb-auth-container">
            <section className="nc-card rb-auth-card" aria-busy="true">
              <h1>{t("Redirecting to workspace…", "正在跳转至工作台…")}</h1>
              <p>{t("You are already signed in.", "你已登录。")}</p>
            </section>
          </main>
          <SiteFooter />
        </div>
      );
    }
  }

  const title = verify
    ? t(verificationDone ? "Your account is ready" : "Finish setting up your account", verificationDone ? "账户已设置" : "完成账户设置")
    : reset
    ? t(resetDone ? "Password updated" : "Set a new password", resetDone ? "密码已更新" : "设置新密码")
    : mode === "register"
    ? t("Create your talent account", "创建人才账户")
    : mode === "forgot"
    ? t("Reset your password", "重置密码")
    : t("Sign in to your account", "登录账户");

  const subtitle = verify
    ? verificationDone
      ? t("Sign in using the password you just set.", "请使用刚刚设置的密码登录。")
      : t("Choose your name and password to finish creating your account.", "请设置你的姓名和密码，完成账户创建。")
    : reset
    ? resetDone
      ? t("Sign in using your new password.", "请使用新密码登录账户。")
      : t("Choose a strong password for your account.", "请为你的账户设置一个安全密码。")
    : mode === "register"
    ? t(`Join ${brand} to complete your profile, take assessments, and be considered for projects.`, "加入 " + brand + "，完善档案、完成测评，并有机会参与项目。")
    : mode === "forgot"
    ? t("Enter your email and we will send a reset link if an account exists.", "输入邮箱，若账户存在，我们将发送重置链接。")
    : t("Access your profile, assessments, and project invitations.", "查看你的档案、测评与项目邀请。");

  return (
    <div className="rb-public-page rb-auth-page">
      <PublicNav variant="talent" />

      <main className="nc-candidate nc-auth rb-auth-container">
        <section className="nc-card rb-auth-card">
          <h1>{title}</h1>
          <p>{subtitle}</p>
          {mode === "register" && !verify && !reset && (
            <p><Link href="/learn">{t("New to AI annotation? Learn the basics first", "刚接触 AI 标注？先学习基础知识")} →</Link></p>
          )}
          <FormError message={error ? copy(error) : ""} id="auth-error"/>
          <form onSubmit={submit} className="nc-form" aria-busy={busy} aria-describedby={error ? "auth-error" : undefined} onInvalidCapture={markInvalidField} onInputCapture={clearValidField}>
            <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "grid", gap: 16 }}>
              {verify && !verificationDone && (
                <label>
                  <span>{t("Name", "姓名")}</span>
                  <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
              )}

              {!verify && !reset && mode === "register" && (
                <label>
                  <span>{t("Name", "姓名")}</span>
                  <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
              )}

              {!verify && !reset && (
                <label>
                  <span>{t("Email", "邮箱")}</span>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    readOnly={mode === "register" && codeSent}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              )}

              {!verificationDone && !resetDone && (verify || reset || mode !== "forgot") && (
                <label>
                  <span>{t("Password", "密码")}</span>
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    autoComplete={verify || reset || mode === "register" ? "new-password" : "current-password"}
                    maxLength={1024}
                    minLength={verify || reset || mode === "register" ? 12 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-describedby={verify || reset || mode === "register" ? "password-help" : undefined}
                  />
                  {(verify || reset || mode === "register") && (
                    <small id="password-help">{t("Use at least 12 characters.", "请使用至少 12 个字符。")}</small>
                  )}
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                    style={{ display: "block", marginTop: 6, minHeight: 28, border: 0, background: "transparent", color: "#4c6f57", cursor: "pointer", fontSize: 12, padding: 0 }}
                  >
                    {showPassword ? t("Hide password", "隐藏密码") : t("Show password", "显示密码")}
                  </button>
                </label>
              )}

              {!verify && !reset && mode === "register" && codeSent && (
                <>
                  <label>
                    <span>{t("Verification code", "邮箱验证码")}</span>
                    <input
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                    />
                    <small>{t("Enter the 6-digit code we sent to your email. It expires in 10 minutes.", "请输入邮件中的 6 位验证码，10 分钟内有效。")}</small>
                  </label>
                  <div className="nc-actions">
                    <button type="button" disabled={busy} onClick={resendCode}>
                      {t("Resend code", "重新发送验证码")}
                    </button>
                    <button type="button" disabled={busy} onClick={changeEmail}>
                      {t("Change email", "更改邮箱")}
                    </button>
                  </div>
                </>
              )}

              {!verify && !reset && mode === "register" && (
                <label className="nc-check">
                  <input required type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  <span>
                    {t(
                      "I agree to the processing of my profile, assessment answers, and uploaded files for talent evaluation and project matching. Joining does not guarantee work, a project, or income.",
                      "我同意为人才评估与项目匹配而处理我的档案、测评答案和上传文件。加入不保证工作、项目或收入。"
                    )}
                  </span>
                </label>
              )}

              {!verify && !reset && mode === "register" && (
                <label className="nc-check">
                  <input required type="checkbox" checked={policiesRead} onChange={(e) => setPoliciesRead(e.target.checked)} />
                  <span>
                    {t("I have read and agree to the ", "我已阅读并同意")}
                    <a href="/policies" target="_blank" rel="noopener noreferrer">{t("Contributor Policy", "贡献者政策")}</a>
                    {t(" and the ", "和")}
                    <a href="/code-of-conduct" target="_blank" rel="noopener noreferrer">{t("Code of Conduct", "行为准则")}</a>.
                  </span>
                </label>
              )}
            </fieldset>

            {message && (
              <p className="nc-success" role="status">
                {copy(message)}
              </p>
            )}

            {previewCode && (
              <p className="nc-note" role="status">
                <strong>{t("Development only:", "仅开发环境：")}</strong> {t("verification code", "验证码")}{" "}
                <code>{previewCode}</code>.{" "}
                {t(
                  "This code is shown only with local development mail and is never returned in production or with real email delivery.",
                  "此验证码仅在使用本地开发邮件时显示，生产环境和真实邮件发送时绝不会返回。"
                )}
              </p>
            )}

            {preview && (
              <p className="nc-note" role="status">
                {t("Development email preview only:", "仅开发环境邮件预览：")}{" "}
                <a href={preview}>{t("Open development link", "打开开发预览链接")}</a>
              </p>
            )}

            {!(verify && verificationDone) && !resetDone ? (
              <button className="nc-button" disabled={busy} type="submit">
                {busy
                  ? t("Please wait…", "请稍候…")
                  : verify
                  ? t("Finish setup", "完成设置")
                  : reset
                  ? t("Update password", "更新密码")
                  : mode === "register"
                  ? codeSent
                    ? t("Verify and create account", "验证并创建账户")
                    : t("Send verification code", "发送验证码")
                  : mode === "forgot"
                  ? t("Send reset email", "发送重置邮件")
                  : t("Sign in", "登录")}
              </button>
            ) : resetDone ? (
              <Link className="nc-button" href={returnTo ? "/login?returnTo=" + encodeURIComponent(returnTo) : "/login"}>
                {t("Continue to sign in", "前往登录")}
              </Link>
            ) : null}
          </form>

          <div className="nc-actions nc-auth-links">
            {verify ? (
              <Link href={returnTo ? "/login?returnTo=" + encodeURIComponent(returnTo) : "/login"}>
                {t("Back to sign in", "返回登录")}
              </Link>
            ) : reset ? (
              <Link href="/login">{t("Back to sign in", "返回登录")}</Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode(mode === "register" ? "login" : "register");
                    setError("");
                    setMessage("");
                    setPreview("");
                    setPreviewCode("");
                    setCodeSent(false);
                    setCode("");
                  }}
                >
                  {mode === "register" ? t("Already registered? Sign in", "已有账户？登录") : t("Create an account", "创建账户")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode(mode === "forgot" ? "login" : "forgot");
                    setError("");
                    setMessage("");
                    setPreview("");
                    setPreviewCode("");
                  }}
                >
                  {mode === "forgot" ? t("Back to sign in", "返回登录") : t("Forgot password?", "忘记密码？")}
                </button>
              </>
            )}
          </div>

          <p className="nc-actions" style={{ marginTop: 16 }}>
            <Link href={siteHomeHref(brandInfo)}>{t("Back to talent overview", "返回人才计划首页")}</Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}