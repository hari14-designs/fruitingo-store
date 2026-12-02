// /api/admin/[...path] — all admin operations. Requires admin session.
// Actions: login | logout | customers | orders | stats | notifications | contact | reviews | offers

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  createAdminSession, destroyAdminSession, getAdminFromToken,
  requireAdmin, verifyPassword, hashPassword, ADMIN_SESSION_COOKIE,
} from '@/lib/auth';
import {
  listCustomers, updateCustomerStatus, deleteCustomer,
  listOrders, updateOrderStatus, deleteOrder,
  listContactMessages, listReviews,
} from '@/lib/services/repository';
import { isRateLimited, recordFailedAttempt, clearAttempts } from '@/lib/rateLimit';
import {
  ADMIN_EMAIL_CHANGE_PURPOSE, OTP_TTL_MS,
  PASSWORD_RESET_PURPOSE, PASSWORD_RESET_GRANT_PURPOSE, RESET_GRANT_TTL_MS,
  generateOTP, generateResetToken, getAdminEmail, hashOtp, sendBrevoEmail,
} from '@/lib/email';

function json(d: unknown, s = 200) { return NextResponse.json(d, { status: s }); }

async function adminToken(req: NextRequest) {
  return req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
}

async function findAdminByUsername(supabase: ReturnType<typeof createServiceClient>, username: string) {
  const { data } = await supabase.rpc('get_admin_by_username', { p_username: username });
  return Array.isArray(data) ? data[0] : data;
}

// Hard cap on OTP issuance: at most MAX_OTP_ISSUES per email+purpose per 10 min.
// otp_resend_allowed alone cannot enforce this because issue_otp creates a new
// row (resetting resend_count), so we count recent rows directly.
const MAX_OTP_ISSUES = 5;
const OTP_ISSUE_WINDOW_MS = 10 * 60 * 1000;

async function otpIssueLimitReached(
  supabase: ReturnType<typeof createServiceClient>, email: string, purpose: string,
): Promise<boolean> {
  const since = new Date(Date.now() - OTP_ISSUE_WINDOW_MS).toISOString();
  const { count, error } = await supabase
    .from('otp_verifications')
    .select('id', { count: 'exact', head: true })
    .eq('email', email).eq('purpose', purpose).gte('created_at', since);
  if (error) {
    console.error('OTP issue count failed:', error.message);
    return true; // fail closed
  }
  return (count ?? 0) >= MAX_OTP_ISSUES;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const action = path.join('/');
  const supabase = createServiceClient();

  // ---------- unauthenticated actions ----------

  // Admin login: username + password → secure server-side session.
  // OTP is NOT part of normal login (used only for password reset / email change).
  if (action === 'login') {
    const { username, password } = await req.json().catch(() => ({}));
    const uname = String(username || '').trim();
    const rlKey = `admin:${uname.toLowerCase()}`;
    if (await isRateLimited('admin_login', rlKey)) {
      return json({ success: false, error: 'Too many login attempts. Please try again later.' }, 429);
    }
    const adminRow = await findAdminByUsername(supabase, uname);
    if (!adminRow?.password_hash || !verifyPassword(String(password || ''), adminRow.password_hash)) {
      await recordFailedAttempt('admin_login', rlKey);
      return json({ success: false, error: 'Invalid username or password' }, 401);
    }
    await clearAttempts('admin_login', rlKey);
    const token = await createAdminSession(adminRow.id);
    const res = json({ success: true, token });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 });
    return res;
  }

  // ---------- secure logged-out password reset ----------

  // Step 1: request reset OTP. Always responds generically (no email enumeration).
  if (action === 'password-reset/request') {
    const { email } = await req.json().catch(() => ({}));
    const adminEmail = getAdminEmail();
    const supplied = String(email || '').trim().toLowerCase();
    if (adminEmail && supplied === adminEmail) {
      if (await otpIssueLimitReached(supabase, adminEmail, PASSWORD_RESET_PURPOSE)) {
        return json({ success: true, message: 'If this email is registered, a verification code has been sent.' });
      }
      const { data: allowed } = await supabase.rpc('otp_resend_allowed', {
        p_email: adminEmail, p_purpose: PASSWORD_RESET_PURPOSE,
      });
      if (allowed) {
        const code = generateOTP();
        const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
        const { error } = await supabase.rpc('issue_otp', {
          p_email: adminEmail, p_purpose: PASSWORD_RESET_PURPOSE,
          p_otp_hash: hashOtp(code), p_expires_at: expiresAt,
        });
        if (!error) await sendBrevoEmail(adminEmail, code, PASSWORD_RESET_PURPOSE);
      }
    }
    return json({ success: true, message: 'If this email is registered, a verification code has been sent.' });
  }

  // Step 2: verify reset OTP → issue a short-lived single-use reset grant.
  if (action === 'password-reset/verify') {
    const { otp } = await req.json().catch(() => ({}));
    const adminEmail = getAdminEmail();
    if (!adminEmail) return json({ success: false, error: 'Service temporarily unavailable' }, 503);
    if (!/^\d{6}$/.test(String(otp || ''))) {
      return json({ success: false, error: 'Invalid OTP format' }, 400);
    }
    const { data: result, error } = await supabase.rpc('verify_otp', {
      p_email: adminEmail, p_purpose: PASSWORD_RESET_PURPOSE, p_otp_hash: hashOtp(String(otp)),
    });
    if (error) {
      console.error('reset OTP verify failed:', error.message);
      return json({ success: false, error: 'Service temporarily unavailable' }, 503);
    }
    if (result !== 'ok') {
      const messages: Record<string, string> = {
        expired: 'OTP expired. Please request a new code.',
        max_attempts: 'Maximum attempts reached. Request a new code.',
        invalid: 'Invalid verification code',
      };
      return json({ success: false, error: messages[result] || 'No active verification found. Please request a new code.' }, 401);
    }
    const resetToken = generateResetToken();
    const expiresAt = new Date(Date.now() + RESET_GRANT_TTL_MS).toISOString();
    const { error: grantErr } = await supabase.from('otp_verifications').insert({
      email: adminEmail,
      purpose: PASSWORD_RESET_GRANT_PURPOSE,
      otp_hash: hashOtp(resetToken),
      expires_at: expiresAt,
    });
    if (grantErr) {
      console.error('reset grant issue failed:', grantErr.message);
      return json({ success: false, error: 'Service temporarily unavailable' }, 503);
    }
    return json({ success: true, resetToken });
  }

  // Step 3: consume the single-use grant, set new password, kill all sessions.
  if (action === 'password-reset/confirm') {
    const { resetToken, password } = await req.json().catch(() => ({}));
    const adminEmail = getAdminEmail();
    const token = String(resetToken || '');
    const pwd = String(password || '');
    if (!adminEmail || !token || pwd.length < 8) {
      return json({ success: false, error: 'Invalid request' }, 400);
    }
    // Atomically consume the grant: only succeeds if unconsumed + unexpired.
    const { data: grant } = await supabase
      .from('otp_verifications')
      .update({ consumed_at: new Date().toISOString() })
      .eq('email', adminEmail)
      .eq('purpose', PASSWORD_RESET_GRANT_PURPOSE)
      .eq('otp_hash', hashOtp(token))
      .is('consumed_at', null)
      .gt('expires_at', new Date().toISOString())
      .select('id')
      .maybeSingle();
    if (!grant) {
      return json({ success: false, error: 'Reset session expired or already used. Please start again.' }, 401);
    }
    // Single-admin deployment: the reset grant proves control of the one
    // configured admin mailbox, so update all admin rows (normally one).
    // PostgREST requires a WHERE clause — neq on a never-matching id updates all.
    const { error: pwErr } = await supabase
      .from('admin_users')
      .update({ password_hash: hashPassword(pwd), updated_at: new Date().toISOString() })
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (pwErr) {
      console.error('password reset update failed:', pwErr.message);
      return json({ success: false, error: 'Service temporarily unavailable' }, 503);
    }
    // Invalidate every existing admin session after a password reset.
    await supabase.from('admin_sessions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    return json({ success: true });
  }

  if (!(await requireAdmin(req))) return json({ success: false, error: 'Unauthorized' }, 401);

  try {
    const body = await req.json().catch(() => ({}));

    // Re-verify the logged-in admin's password (used before sensitive changes).
    if (action === 'verify-password') {
      const session = await getAdminFromToken(await adminToken(req));
      if (!session) return json({ success: false, error: 'Unauthorized' }, 401);
      const { data: adminRow } = await supabase.from('admin_users').select('password_hash').eq('id', session.id).maybeSingle();
      if (!adminRow?.password_hash || !verifyPassword(String(body.password || ''), adminRow.password_hash)) {
        return json({ success: false, error: 'Incorrect password' }, 401);
      }
      return json({ success: true });
    }

    if (action === 'logout') {
      await destroyAdminSession(await adminToken(req));
      const res = json({ success: true });
      res.cookies.delete(ADMIN_SESSION_COOKIE);
      return res;
    }

    if (action === 'customers') {
      const { data: all } = await supabase.from('customers').select('customer_id, user_id, mobile, display_name, email, gender, dob, status, created_at').order('created_at', { ascending: false });
      return json({ success: true, customers: all || [] });
    }

    if (action === 'orders') {
      const orders = await listOrders();
      return json({ success: true, orders });
    }

    if (action === 'stats') {
      const [products, customers, orders, messages, reviews] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase.from('customers').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('contact_messages').select('id', { count: 'exact', head: true }),
        supabase.from('reviews').select('id', { count: 'exact', head: true }),
      ]);
      const { data: revenue } = await supabase.from('orders').select('total');
      const totalRevenue = (revenue || []).reduce((s: number, o: { total: number }) => s + Number(o.total || 0), 0);
      return json({
        success: true,
        stats: {
          products: products.count || 0,
          customers: customers.count || 0,
          orders: orders.count || 0,
          messages: messages.count || 0,
          reviews: reviews.count || 0,
          revenue: totalRevenue,
        },
      });
    }

    if (action === 'notifications') {
      // broadcast or targeted notification
      const { title, message, type, recipients } = body;
      if (!title || !message) return json({ success: false, error: 'Title and message required' }, 400);
      const rows = (recipients && recipients.length)
        ? recipients.map((cid: string) => ({ customer_id: cid, title, message, type: type || 'General Announcement' }))
        : [{ customer_id: null, title, message, type: type || 'General Announcement' }];
      const { data, error } = await supabase.from('notifications').insert(rows).select();
      if (error) throw error;
      return json({ success: true, notifications: data });
    }

    if (action === 'contact') {
      const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return json({ success: true, messages: data || [] });
    }

    if (action === 'reviews') {
      const reviews = await listReviews();
      return json({ success: true, reviews });
    }

    if (action === 'offers') {
      const { data, error } = await supabase.from('offers').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return json({ success: true, offers: data || [] });
    }

    return json({ success: false, error: 'Unknown action' }, 404);
  } catch (e) {
    console.error('admin action failed:', action, e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const action = path.join('/');
  if (!(await requireAdmin(req))) return json({ success: false, error: 'Unauthorized' }, 401);
  const supabase = createServiceClient();
  const body = await req.json().catch(() => ({}));

  try {
    if (action.startsWith('customers/')) {
      const customerId = action.split('/')[1];
      const status = body.status === 'Blocked' ? 'Blocked' : 'Active';
      await updateCustomerStatus(customerId, status);
      return json({ success: true });
    }
    if (action.startsWith('orders/')) {
      const orderId = action.split('/')[1];
      await updateOrderStatus(orderId, String(body.status || 'Pending (COD)'));
      return json({ success: true });
    }
    if (action.startsWith('contact/')) {
      const id = action.split('/')[1];
      const { error } = await supabase.from('contact_messages').update({ status: body.status || 'Read' }).eq('id', id);
      if (error) throw error;
      return json({ success: true });
    }
    if (action.startsWith('reviews/')) {
      const id = action.split('/')[1];
      const { error } = await supabase.from('reviews').update({ pinned: !!body.pinned }).or(`id.eq.${id},legacy_id.eq.${id}`);
      if (error) throw error;
      return json({ success: true });
    }
    if (action === 'security/password') {
      const { data: admins } = await supabase.from('admin_users').select('id');
      const first = admins?.[0];
      if (first) {
        const { error } = await supabase.from('admin_users').update({ password_hash: hashPassword(String(body.password || '')) }).eq('id', first.id);
        if (error) throw error;
      }
      return json({ success: true });
    }
    // Change the recorded admin email. Requires an admin session AND a valid
    // OTP sent to the server-configured ADMIN_EMAIL (verified here atomically).
    if (action === 'security/email') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ success: false, error: 'Invalid email address' }, 400);
      }
      const adminEmail = getAdminEmail();
      if (!adminEmail) return json({ success: false, error: 'Service temporarily unavailable' }, 503);
      const { data: result, error } = await supabase.rpc('verify_otp', {
        p_email: adminEmail, p_purpose: ADMIN_EMAIL_CHANGE_PURPOSE, p_otp_hash: hashOtp(String(body.otp || '')),
      });
      if (error) throw error;
      if (result !== 'ok') {
        return json({ success: false, error: result === 'expired' ? 'OTP expired. Please request a new code.' : result === 'max_attempts' ? 'Maximum attempts reached. Request a new OTP.' : 'Invalid verification code' }, 401);
      }
      const session = await getAdminFromToken(await adminToken(req));
      if (!session) return json({ success: false, error: 'Unauthorized' }, 401);
      const { error: upErr } = await supabase.from('admin_users').update({ email, updated_at: new Date().toISOString() }).eq('id', session.id);
      if (upErr) throw upErr;
      return json({ success: true, email });
    }
    return json({ success: false, error: 'Unknown action' }, 404);
  } catch (e) {
    console.error('admin PATCH failed:', action, e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const action = path.join('/');
  if (!(await requireAdmin(req))) return json({ success: false, error: 'Unauthorized' }, 401);
  try {
    if (action.startsWith('customers/')) {
      await deleteCustomer(action.split('/')[1]);
      return json({ success: true });
    }
    if (action.startsWith('orders/')) {
      await deleteOrder(action.split('/')[1]);
      return json({ success: true });
    }
    if (action.startsWith('contact/')) {
      const { error } = await createServiceClient().from('contact_messages').delete().eq('id', action.split('/')[1]);
      if (error) throw error;
      return json({ success: true });
    }
    if (action.startsWith('reviews/')) {
      const id = action.split('/')[1];
      const { error } = await createServiceClient().from('reviews').delete().or(`id.eq.${id},legacy_id.eq.${id}`);
      if (error) throw error;
      return json({ success: true });
    }
    if (action.startsWith('notifications/')) {
      const { error } = await createServiceClient().from('notifications').delete().eq('id', action.split('/')[1]);
      if (error) throw error;
      return json({ success: true });
    }
    return json({ success: false, error: 'Unknown action' }, 404);
  } catch (e) {
    console.error('admin DELETE failed:', action, e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}
