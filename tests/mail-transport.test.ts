import test from 'node:test';
import assert from 'node:assert/strict';
import { authMailContent, codeMailContent, mailConfiguration, sendAuthMail } from '../lib/server/mail';

const settings = {
  NODE_ENV: 'production',
  NC_MAIL_PROVIDER: 'smtp',
  NC_APP_URL: 'https://talent.example.test',
  NC_MAIL_FROM: 'notifications@example.test',
  NC_SMTP_HOST: 'smtp.example.test',
  NC_SMTP_PORT: '465',
  NC_SMTP_USER: 'notifications@example.test',
  NC_SMTP_PASSWORD: 'fictional-mail-secret',
  NC_PUBLIC_SITE_ID: 'site-test',
  NC_BRAND_NAME: 'Platform Talent',
  NC_COMPANY_NAME: 'Platform Ops',
  NC_DEFAULT_LOCALE: 'zh',
};

async function withSettings(callback: () => Promise<void>) {
  const original = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  try {
    await callback();
  } finally {
    for (const [key, value] of Object.entries(original)) {
      value === undefined ? Reflect.deleteProperty(process.env, key) : (process.env[key] = value);
    }
  }
}

test('SMTP uses authenticated verified TLS and localized mail without leaking configuration', async () => withSettings(async () => {
  let closed = false;
  await sendAuthMail({ to: 'person@example.test', purpose: 'verify', url: 'https://talent.example.test/login?verify=fictional' }, options => {
    assert.equal(options.secure, true);
    assert.equal(options.requireTLS, true);
    assert.equal(options.port, 465);
    assert.equal(options.tls?.rejectUnauthorized, true);
    assert.equal(options.tls?.minVersion, 'TLSv1.2');
    assert.equal(options.logger, false);
    assert.equal(options.debug, false);
    return {
      async sendMail(message) {
        assert.equal(message.from, settings.NC_MAIL_FROM);
        assert.equal(message.to, 'person@example.test');
        assert.match(message.subject, /Platform Talent.*验证邮箱/);
        assert.match(message.text, /24 小时/);
        assert.ok(!JSON.stringify(message).includes(settings.NC_SMTP_PASSWORD));
        assert.equal(message.disableFileAccess, true);
        assert.equal(message.disableUrlAccess, true);
        return { accepted: ['person@example.test'], rejected: [] };
      },
      close() { closed = true; },
    };
  });
  assert.equal(closed, true);
}));

test('SMTP failures and rejected recipients are sanitized and the connection is closed', async () => withSettings(async () => {
  for (const fail of [true, false]) {
    let closed = false;
    await assert.rejects(
      sendAuthMail({ to: 'person@example.test', purpose: 'reset', url: 'https://talent.example.test/login?reset=fictional' }, () => ({
        async sendMail() {
          if (fail) throw new Error(settings.NC_SMTP_PASSWORD);
          return { accepted: [], rejected: ['person@example.test'] };
        },
        close() { closed = true; },
      })),
      error => {
        assert.equal((error as Error).message, 'Email delivery failed. Please try again later.');
        return true;
      },
    );
    assert.equal(closed, true);
  }
}));

test('production SMTP requires complete credentials, encrypted ports and a secure application URL', async () => withSettings(async () => {
  const config = mailConfiguration();
  assert.equal(config.mode, 'smtp');
  process.env.NC_SMTP_PORT = '25';
  assert.throws(mailConfiguration, /not configured/);
  process.env.NC_SMTP_PORT = '587';
  const tls = mailConfiguration();
  assert.equal(tls.mode, 'smtp');
  if (tls.mode === 'smtp') {
    assert.equal(tls.options.secure, false);
    assert.equal(tls.options.requireTLS, true);
  }
  process.env.NC_SMTP_PASSWORD = '';
  assert.throws(mailConfiguration, /not configured/);
  process.env.NC_SMTP_PASSWORD = settings.NC_SMTP_PASSWORD;
  process.env.NC_APP_URL = 'http://talent.example.test';
  assert.throws(mailConfiguration, /secure application/);
}));

test('reset and verification mail keep locale, brand and token purpose distinct', async () => withSettings(async () => {
  const reset = authMailContent({ to: 'person@example.test', purpose: 'reset', url: 'https://talent.example.test/login?reset=fictional' });
  assert.match(reset.subject, /重置密码/);
  assert.match(reset.text, /1 小时/);
  assert.ok(reset.text.includes('Platform Talent'));
  process.env.NC_DEFAULT_LOCALE = 'en';
  const verify = authMailContent({ to: 'person@example.test', purpose: 'verify', url: 'https://talent.example.test/login?verify=fictional' });
  assert.match(verify.subject, /Verify your email/);
  assert.match(verify.text, /24 hours/);
  assert.ok(!/[\u4e00-\u9fff]/.test(verify.text));
}));

test('codeMailContent drops support mailto links containing query parameters or unsafe characters', () => {
  const prevSupport = process.env.NC_SUPPORT_EMAIL;
  const prevLocale = process.env.NC_DEFAULT_LOCALE;
  try {
    process.env.NC_DEFAULT_LOCALE = 'en';
    process.env.NC_SUPPORT_EMAIL = 'help@example.test?subject=Review';
    const injected = codeMailContent({ to: 'person@example.test', code: '654321' });
    assert.ok(!injected.html.includes('mailto:'));
    assert.ok(!injected.html.includes('?subject=Review'));

    process.env.NC_SUPPORT_EMAIL = 'support@example.test';
    const clean = codeMailContent({ to: 'person@example.test', code: '654321' });
    assert.ok(clean.html.includes('mailto:support@example.test'));
  } finally {
    prevSupport === undefined ? Reflect.deleteProperty(process.env, 'NC_SUPPORT_EMAIL') : (process.env.NC_SUPPORT_EMAIL = prevSupport);
    prevLocale === undefined ? Reflect.deleteProperty(process.env, 'NC_DEFAULT_LOCALE') : (process.env.NC_DEFAULT_LOCALE = prevLocale);
  }
});
