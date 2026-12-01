import nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { resolveBrand } from '../brand';
import { resolvePublicSiteId } from '../public-site';
import { SITE_BRAND } from '../../site/config';

type AuthMessage = { to: string; purpose: 'verify' | 'reset'; url: string };
type CodeMessage = { to: string; code: string };
type MailClient = { sendMail(message: { from: string; to: string; subject: string; text: string; html?: string; disableFileAccess: boolean; disableUrlAccess: boolean }): Promise<{ accepted?: unknown[]; rejected?: unknown[] }>; close(): void };
type MailFactory = (options: SMTPTransport.Options) => MailClient;
const missing = 'Email delivery is not configured. Contact the site administrator.';

export function mailConfiguration() {
  if (process.env.NC_DEV_MAIL === '1' && process.env.NODE_ENV !== 'production') return { mode: 'local' as const };
  const appUrl = process.env.NC_APP_URL;
  const from = process.env.NC_MAIL_FROM?.trim();
  if (!appUrl || !from || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)) throw new Error(missing);
  if (process.env.NODE_ENV === 'production' && new URL(appUrl).protocol !== 'https:') throw new Error('Email delivery requires a secure application URL.');
  const mode = process.env.NC_MAIL_PROVIDER || 'http';
  if (mode === 'smtp') {
    const host = process.env.NC_SMTP_HOST?.trim();
    const user = process.env.NC_SMTP_USER?.trim();
    const pass = process.env.NC_SMTP_PASSWORD;
    const port = Number(process.env.NC_SMTP_PORT || '465');
    if (!host || /[\s/:]/.test(host) || !user || /[\r\n]/.test(user) || !pass || ![465, 587].includes(port)) throw new Error(missing);
    return { mode: 'smtp' as const, from, options: {
      host, port, secure: port === 465, requireTLS: true,
      auth: { user, pass }, tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
      connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
      disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
    } satisfies SMTPTransport.Options };
  }
  if (mode !== 'http' || !process.env.NC_MAIL_TRANSPORT_URL || !process.env.NC_MAIL_TRANSPORT_TOKEN) throw new Error(missing);
  const endpoint = new URL(process.env.NC_MAIL_TRANSPORT_URL);
  if (process.env.NODE_ENV === 'production' && endpoint.protocol !== 'https:') throw new Error('Email delivery requires a secure transport.');
  return { mode: 'http' as const, from, endpoint: endpoint.toString(), token: process.env.NC_MAIL_TRANSPORT_TOKEN };
}

export function authMailContent(message: AuthMessage) {
  const brand = resolveBrand(resolvePublicSiteId(process.env.NC_SITE_ID, process.env.NC_PUBLIC_SITE_ID), { name: process.env.NC_BRAND_NAME, locale: process.env.NC_DEFAULT_LOCALE });
  const zh = brand.locale === 'zh';
  const verify = message.purpose === 'verify';
  const action = zh ? (verify ? '完成账户设置并验证邮箱' : '重置密码') : (verify ? 'Verify your email and finish account setup' : 'Reset your password');
  const subject = `${brand.name} · ${zh ? (verify ? '验证邮箱' : '重置密码') : (verify ? 'Verify your email' : 'Reset your password')}`;
  const duration = zh ? (verify ? '24 小时' : '1 小时') : (verify ? '24 hours' : '1 hour');
  const text = zh
    ? `${brand.name}\n\n请打开以下链接${action}：\n${message.url}\n\n链接有效期为${duration}，请勿转发。若不是你本人操作，请忽略此邮件。`
    : `${brand.name}\n\n${action}:\n${message.url}\n\nThis link expires in ${duration}. Do not forward it. If you did not request this email, you can ignore it.`;
  return { subject, text };
}

export async function sendAuthMail(message: AuthMessage, factory: MailFactory = options => nodemailer.createTransport(options)) {
  const config = mailConfiguration();
  if (config.mode === 'local') return message.url;
  const content = authMailContent(message);
  if (config.mode === 'http') {
    const response = await fetch(config.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
      body: JSON.stringify({ to: message.to, from: config.from, ...content }), signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!response.ok) throw new Error('Email delivery failed. Please try again later.');
    return;
  }
  const client = factory(config.options);
  try {
    const result = await client.sendMail({ from: config.from, to: message.to, ...content, disableFileAccess: true, disableUrlAccess: true });
    if (!result.accepted?.length || result.rejected?.length) throw new Error('Rejected recipient');
  } catch {
    throw new Error('Email delivery failed. Please try again later.');
  } finally {
    client.close();
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHexColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function validSupportEmail(value: string | undefined): string {
  const trimmed = value?.trim() || '';
  return /^[^\s@<>"'?,;&#\\]+@[^\s@<>"'?,;&#\\]+\.[^\s@<>"'?,;&#\\]+$/.test(trimmed) ? trimmed : '';
}

function brandInfo() {
  return resolveBrand(resolvePublicSiteId(process.env.NC_SITE_ID, process.env.NC_PUBLIC_SITE_ID), {
    name: process.env.NC_BRAND_NAME,
    company: process.env.NC_COMPANY_NAME,
    locale: process.env.NC_DEFAULT_LOCALE,
    supportEmail: process.env.NC_SUPPORT_EMAIL,
  });
}

export function codeMailContent(message: CodeMessage) {
  const brand = brandInfo();
  const zh = brand.locale === 'zh';
  const subject = zh ? `${brand.name} 验证码 ${message.code}` : `${brand.name} verification code ${message.code}`;
  const text = zh
    ? `${brand.name}\n\n你的验证码是：${message.code}\n\n验证码 10 分钟内有效。请勿转发或向他人透露。如果不是你本人操作，请忽略此邮件。`
    : `${brand.name}\n\nYour verification code is ${message.code}\n\nIt expires in 10 minutes. Do not share or forward this code. If you did not request it, you can ignore this email.`;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const accentBar = safeHexColor(SITE_BRAND.mailTheme.accentBar, '#1179be');
  const primaryColor = safeHexColor(SITE_BRAND.mailTheme.primary, '#1179be');
  const companyOverride = process.env.NC_COMPANY_NAME?.trim();
  const wordmarkHtml = companyOverride && companyOverride !== SITE_BRAND.company
    ? escapeHtml(brand.company)
    : `${escapeHtml(SITE_BRAND.mailTheme.wordmarkPrimary)} <span style="font-weight:500;color:${primaryColor};">${escapeHtml(SITE_BRAND.mailTheme.wordmarkAccent)}</span>`;
  const safeBrandName = escapeHtml(brand.name);
  const safeCompany = escapeHtml(brand.company);
  const safeSubject = escapeHtml(subject);
  const supportEmail = validSupportEmail(brand.supportEmail);
  const supportFooter = supportEmail
    ? `<p style="max-width:560px;margin:16px auto 0;font-size:11px;line-height:1.6;color:#9a9e96;text-align:center;">${t('For help, contact','如需帮助，请联系')} <a href="mailto:${escapeHtml(supportEmail)}" style="color:${primaryColor};text-decoration:none;">${escapeHtml(supportEmail)}</a></p>`
    : '';
  const digits = message.code.split('').map(d => `<span style="display:inline-block;width:34px;height:46px;line-height:46px;margin:0 3px;border:1px solid #e4e4dd;border-radius:8px;background:#faf9f5;font:600 24px/46px 'SF Mono',Menlo,Consolas,monospace;color:#1f231f;text-align:center">${escapeHtml(d)}</span>`).join('');
  const html = `<!doctype html><html lang="${zh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeSubject}</title></head>
<body style="margin:0;padding:0;background:#f7f6f1;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f1;padding:40px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4dd;border-radius:18px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',Arial,sans-serif;">
<tr><td style="padding:28px 40px 0 40px;">
<div style="display:inline-block;width:34px;height:3px;background:${accentBar};border-radius:3px;"></div>
<div style="margin-top:18px;font-size:20px;font-weight:700;color:#1f231f;letter-spacing:-.2px;">${wordmarkHtml}</div>
</td></tr>
<tr><td style="padding:24px 40px 0 40px;">
<h1 style="margin:0 0 10px 0;font-size:24px;line-height:1.3;font-weight:600;color:#1f231f;">${t('Confirm your email','验证你的邮箱')}</h1>
<p style="margin:0 0 24px 0;font-size:15px;line-height:1.7;color:#4d554e;">${t('Enter this code on the registration page to finish creating your account.','请在注册页面输入下面的验证码，完成账户创建。')}</p>
<div style="text-align:center;padding:22px 0 26px 0;">${digits}
<p style="margin:16px 0 0 0;font-size:13px;color:#737870;">${t('This code expires in 10 minutes.','验证码 10 分钟内有效。')}</p>
</div>
<div style="background:#f4f7f2;border:1px solid #dce7dc;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.7;color:#3d433c;">
${t(`For your security, do not forward this code. ${safeBrandName} will never ask for it by phone, chat or social media.`,`为保障账户安全，请勿转发验证码。${safeBrandName} 不会通过电话、聊天或社交媒体索要验证码。`)}
</div>
</td></tr>
<tr><td style="padding:22px 40px 0 40px;">
<p style="margin:0 0 4px 0;font-size:13px;line-height:1.7;color:#737870;">${t('If you did not request this email, you can safely ignore it.','如果不是你本人操作，可以直接忽略这封邮件。')}</p>
</td></tr>
<tr><td style="padding:24px 40px 28px 40px;">
<div style="border-top:1px solid #e4e4dd;padding-top:16px;font-size:12px;line-height:1.7;color:#8a8f87;">
© 2026 ${safeBrandName} · ${safeCompany}<br>
${t('This is an automated message. Please do not reply.','这是一封系统自动邮件，请勿直接回复。')}
</div>
</td></tr>
</table>
${supportFooter}
</td></tr></table>
</body></html>`;
  return { subject, text, html };
}

export async function sendCodeMail(message: CodeMessage, factory: MailFactory = options => nodemailer.createTransport(options)) {
  const config = mailConfiguration();
  if (config.mode === 'local') return message.code;
  const content = codeMailContent(message);
  if (config.mode === 'http') {
    const response = await fetch(config.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
      body: JSON.stringify({ to: message.to, from: config.from, ...content }), signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!response.ok) throw new Error('Email delivery failed. Please try again later.');
    return;
  }
  const client = factory(config.options);
  try {
    const result = await client.sendMail({ from: config.from, to: message.to, ...content, disableFileAccess: true, disableUrlAccess: true });
    if (!result.accepted?.length || result.rejected?.length) throw new Error('Rejected recipient');
  } catch {
    throw new Error('Email delivery failed. Please try again later.');
  } finally {
    client.close();
  }
}
