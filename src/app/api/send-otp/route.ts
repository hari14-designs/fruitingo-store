// POST /api/send-otp — persistent OTP storage in Supabase + Brevo delivery.
// Contract preserved: { email, action: 'send' } | { email, action: 'verify', otp, purpose? }
// OTPs are stored SHA-256 hashed; verification is atomic via Postgres functions.

export const runtime = 'nodejs';

import { createHash, randomInt } from 'crypto';
import { createServiceClient } from '@/lib/supabase/admin';

const OTP_TTL_MS = 5 * 60 * 1000;

function hashOtp(otp: string): string {
  return createHash('sha256').update(otp).digest('hex');
}

function generateOTP(): string {
  return String(randomInt(100000, 1000000));
}

async function sendBrevoEmail(email: string, otp: string) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.FROM_EMAIL || process.env.ADMIN_EMAIL;
  if (!apiKey || !fromEmail) {
    return { ok: false, error: 'Email service not configured' };
  }
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: fromEmail, name: 'Fruitingo' },
        to: [{ email }],
        subject: 'Your Fruitingo Verification Code',
        htmlContent: `<p>Your verification code is: <strong>${otp}</strong></p><p>This code expires in 5 minutes. Do not share it with anyone.</p>`,
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: 'Email sending failed' };
  } catch {
    return { ok: false, error: 'Email service unavailable' };
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const action = String(body.action || '');
    const purpose = String(body.purpose || 'admin');
    const otp = String(body.otp || '');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !action) {
      return Response.json({ success: false, error: 'Invalid request' }, { status: 400 });
    }

    const supabase = createServiceClient();

    if (action === 'send') {
      // Enforce resend limits server-side
      const { data: allowed, error: resendErr } = await supabase.rpc('otp_resend_allowed', {
        p_email: email,
        p_purpose: purpose,
      });
      if (resendErr) {
        console.error('OTP resend check failed:', resendErr.message);
        return Response.json({ success: false, error: 'Service temporarily unavailable' }, { status: 503 });
      }
      if (!allowed) {
        return Response.json({ success: false, error: 'Maximum resend attempts reached. Please try again later.' }, { status: 429 });
      }

      const code = generateOTP();
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
      const { error: issueErr } = await supabase.rpc('issue_otp', {
        p_email: email,
        p_purpose: purpose,
        p_otp_hash: hashOtp(code),
        p_expires_at: expiresAt,
      });
      if (issueErr) {
        console.error('OTP issue failed:', issueErr.message);
        return Response.json({ success: false, error: 'Service temporarily unavailable' }, { status: 503 });
      }

      const mail = await sendBrevoEmail(email, code);
      if (!mail.ok) {
        return Response.json({ success: false, error: mail.error }, { status: 500 });
      }
      return Response.json({ success: true });
    }

    if (action === 'verify') {
      if (!/^\d{6}$/.test(otp)) {
        return Response.json({ success: false, error: 'Invalid OTP format' });
      }
      const { data: result, error } = await supabase.rpc('verify_otp', {
        p_email: email,
        p_purpose: purpose,
        p_otp_hash: hashOtp(otp),
      });
      if (error) {
        console.error('OTP verify failed:', error.message);
        return Response.json({ success: false, error: 'Service temporarily unavailable' }, { status: 503 });
      }
      switch (result) {
        case 'ok':
          return Response.json({ success: true });
        case 'expired':
          return Response.json({ success: false, error: 'OTP expired. Please request a new code.' });
        case 'max_attempts':
          return Response.json({ success: false, error: 'Maximum attempts reached. Request a new OTP.' });
        case 'invalid':
          return Response.json({ success: false, error: 'Invalid OTP' });
        default:
          return Response.json({ success: false, error: 'No active verification found. Please request a new code.' });
      }
    }

    return Response.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch {
    return Response.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
