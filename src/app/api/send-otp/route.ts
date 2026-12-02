// POST /api/send-otp — persistent OTP storage in Supabase + Brevo delivery.
// Contract preserved: { email, action: 'send' } | { email, action: 'verify', otp, purpose? }
//
// SECURITY: the client-supplied `email` is IGNORED. All OTPs are sent to and
// verified against the server-configured ADMIN_EMAIL only, for the 'admin'
// purpose. This endpoint can never be used to email arbitrary addresses.

export const runtime = 'nodejs';

import { createServiceClient } from '@/lib/supabase/admin';
import {
  ADMIN_OTP_PURPOSE, ALLOWED_SEND_OTP_PURPOSES, OTP_TTL_MS,
  generateOTP, hashOtp, getAdminEmail, sendBrevoEmail,
} from '@/lib/email';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body.action || '');
    const purpose = String(body.purpose || ADMIN_OTP_PURPOSE);
    const otp = String(body.otp || '');

    if (!ALLOWED_SEND_OTP_PURPOSES.includes(purpose)) {
      return Response.json({ success: false, error: 'Unsupported OTP purpose' }, { status: 400 });
    }
    if (!action) {
      return Response.json({ success: false, error: 'Invalid request' }, { status: 400 });
    }

    const email = getAdminEmail();
    if (!email) {
      console.error('ADMIN_EMAIL is not configured');
      return Response.json({ success: false, error: 'Service temporarily unavailable' }, { status: 503 });
    }

    const supabase = createServiceClient();

    if (action === 'send') {
      // Hard cap: max 5 OTPs per 10 min for the admin mailbox (issue_otp creates
      // a new row each time, so otp_resend_allowed alone cannot limit volume).
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { count: issued, error: countErr } = await supabase
        .from('otp_verifications')
        .select('id', { count: 'exact', head: true })
        .eq('email', email).eq('purpose', purpose).gte('created_at', since);
      if (countErr) {
        console.error('OTP issue count failed:', countErr.message);
        return Response.json({ success: false, error: 'Service temporarily unavailable' }, { status: 503 });
      }
      if ((issued ?? 0) >= 5) {
        return Response.json({ success: false, error: 'Too many codes requested. Please try again later.' }, { status: 429 });
      }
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

      const mail = await sendBrevoEmail(email, code, purpose);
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
