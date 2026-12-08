// Shared OTP/email helpers — server-side only. Never log OTP values or keys.

import { createHash, randomInt, randomBytes } from 'crypto';

export const ADMIN_OTP_PURPOSE = 'admin';
export const ADMIN_EMAIL_CHANGE_PURPOSE = 'admin_email_change';
export const ADMIN_LOGIN_PURPOSE_PREFIX = 'admin_login:';
export const PASSWORD_RESET_PURPOSE = 'admin_password_reset';
export const PASSWORD_RESET_GRANT_PURPOSE = 'admin_password_reset_grant';
export const ALLOWED_SEND_OTP_PURPOSES = [ADMIN_OTP_PURPOSE, ADMIN_EMAIL_CHANGE_PURPOSE];
export const OTP_TTL_MS = 5 * 60 * 1000;
export const RESET_GRANT_TTL_MS = 10 * 60 * 1000;

export function hashOtp(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function generateOTP(): string {
  return String(randomInt(100000, 1000000));
}

export function generateResetToken(): string {
  return randomBytes(32).toString('hex');
}

// The authoritative admin email — server config only, never client input.
export function getAdminEmail(): string | null {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  return email || null;
}

const OTP_EMAIL_TEMPLATES: Record<string, { subject: string; body: string }> = {
  [PASSWORD_RESET_PURPOSE]: {
    subject: 'Fruitingo Admin – Password Reset Verification',
    body: 'You requested to reset your Fruitingo Admin password. Use the verification code below to continue. This code expires in 5 minutes. If you did not request this, ignore this email.',
  },
  [ADMIN_EMAIL_CHANGE_PURPOSE]: {
    subject: 'Fruitingo Admin – Email Change Verification',
    body: 'You requested to change your Fruitingo Admin email address. Use the verification code below to authorize this change. This code expires in 5 minutes. If you did not request this, ignore this email.',
  },
  [ADMIN_OTP_PURPOSE]: {
    subject: 'Fruitingo Admin – Security Verification',
    body: 'You requested a security verification for your Fruitingo Admin account. Use the verification code below to continue. This code expires in 5 minutes. If you did not request this, ignore this email.',
  },
};

export async function sendBrevoEmail(to: string, otp: string, purpose: string = ADMIN_OTP_PURPOSE) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.FROM_EMAIL || process.env.ADMIN_EMAIL;
  if (!apiKey || !fromEmail) {
    return { ok: false as const, error: 'Email service not configured' };
  }
  const tpl = OTP_EMAIL_TEMPLATES[purpose] || OTP_EMAIL_TEMPLATES[ADMIN_OTP_PURPOSE];
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: fromEmail, name: 'Fruitingo' },
        to: [{ email: to }],
        subject: tpl.subject,
        htmlContent: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #eee;border-radius:12px">`
          + `<h2 style="color:#5D4037;margin:0 0 16px">🍌 Fruitingo</h2>`
          + `<p style="color:#333;font-size:15px;line-height:1.6">${tpl.body}</p>`
          + `<p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#5D4037;margin:24px 0">${otp}</p>`
          + `<p style="color:#888;font-size:12px">If you did not request this code, you can safely ignore this email.</p>`
          + `</div>`,
      }),
    });
    return res.ok ? { ok: true as const } : { ok: false as const, error: 'Email sending failed' };
  } catch {
    return { ok: false as const, error: 'Email service unavailable' };
  }
}
