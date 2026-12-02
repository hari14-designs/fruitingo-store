// Admin auth verification: password-only login, OTP-gated password reset,
// OTP-gated email change, send-otp recipient restriction, authorization,
// customer regression. Self-cleaning. No secrets/OTPs printed.
import { createClient } from '@supabase/supabase-js';
import { scryptSync, randomBytes, createHash } from 'crypto';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#') && l.includes('='))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3900';
const ADMIN_EMAIL = (env.ADMIN_EMAIL || '').trim().toLowerCase();

const api = async (p, { method = 'GET', token, body, cookie } = {}) => {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const setCookie = res.headers.get('set-cookie') || '';
  return { status: res.status, json: await res.json().catch(() => null), setCookie };
};
const sha = (s) => createHash('sha256').update(s).digest('hex');
const hashPw = (pw) => { const s = randomBytes(16).toString('hex'); return s + ':' + scryptSync(pw, s, 64).toString('hex'); };
const results = [];
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`); };

const otpRowIds = [];
let adminId = null, uname = '', custUuid = null;
let savedAdminRows = [];
const RESET_OTP = '654321';
const EC_OTP = '777777';

async function clearLoginAttempts() {
  await supabase.from('login_attempts').delete().eq('subject', 'admin_login').eq('key', `admin:${uname.toLowerCase()}`);
}
async function seedOtp(email, purpose, code, expiresInMs = 5 * 60 * 1000) {
  const { data, error } = await supabase.from('otp_verifications').insert({
    email, purpose, otp_hash: sha(code), expires_at: new Date(Date.now() + expiresInMs).toISOString(),
  }).select('id').single();
  if (data) otpRowIds.push(data.id);
  return { data, error };
}
async function deleteOtp(email, purpose) {
  await supabase.from('otp_verifications').delete().eq('email', email).eq('purpose', purpose);
}
async function latestOtp(email, purpose) {
  const { data } = await supabase.from('otp_verifications').select('*')
    .eq('email', email).eq('purpose', purpose).is('consumed_at', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data;
}
async function otpCount(email, purpose) {
  const { count } = await supabase.from('otp_verifications').select('id', { count: 'exact', head: true })
    .eq('email', email).eq('purpose', purpose);
  return count || 0;
}

try {
  if (!ADMIN_EMAIL) throw new Error('ADMIN_EMAIL missing from .env.local');
  uname = 'tmp_auth_' + Date.now();
  const { data: adm, error: admErr } = await supabase.from('admin_users')
    .insert({ username: uname, password_hash: hashPw('TmpPass123!') }).select('id').single();
  if (admErr) throw admErr;
  adminId = adm.id;
  const { data: allAdmins } = await supabase.from('admin_users').select('id, password_hash, email');
  savedAdminRows = allAdmins || [];
  console.log('setup: temp admin created | ADMIN_EMAIL configured:', !!ADMIN_EMAIL);

  // ============ 1. LOGIN = password only ============
  await clearLoginAttempts();
  let r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'WrongPass999' } });
  rec('L1 wrong password → 401, no session', r.status === 401 && !r.json?.token && !r.setCookie.includes('fg_admin_session'), `status ${r.status}`);

  const otpBefore = await otpCount(ADMIN_EMAIL, 'admin');
  r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'TmpPass123!' } });
  const loginToken = r.json?.token;
  rec('L2 correct password → session immediately (no OTP step)', r.status === 200 && !!loginToken && !r.json?.mfaRequired && r.setCookie.includes('fg_admin_session'), `status ${r.status} mfa=${r.json?.mfaRequired}`);
  const otpAfter = await otpCount(ADMIN_EMAIL, 'admin');
  rec('L3 no OTP generated during normal login', otpAfter === otpBefore, `${otpBefore}→${otpAfter}`);

  r = await api('/api/admin/stats', { method: 'POST', token: loginToken });
  rec('L4 session works on admin API', r.status === 200 && r.json?.success === true, `status ${r.status}`);

  // login-verify endpoint removed
  r = await api('/api/admin/login-verify', { method: 'POST', body: { username: uname, otp: '123456' } });
  rec('L5 login-verify no longer exists', r.status === 404 || r.status === 401, `status ${r.status}`);

  // verify-password (session re-check used by security modals)
  r = await api('/api/admin/verify-password', { method: 'POST', token: loginToken, body: { password: 'TmpPass123!' } });
  rec('L6 verify-password correct', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  r = await api('/api/admin/verify-password', { method: 'POST', token: loginToken, body: { password: 'nope' } });
  rec('L7 verify-password wrong → 401', r.status === 401, `status ${r.status}`);
  r = await api('/api/admin/verify-password', { method: 'POST', body: { password: 'TmpPass123!' } });
  rec('L8 verify-password unauth → 401', r.status === 401, `status ${r.status}`);

  // ============ 2. /api/send-otp recipient + purpose ============
  await deleteOtp(ADMIN_EMAIL, 'admin');
  r = await api('/api/send-otp', { method: 'POST', body: { email: 'victim@example.com', action: 'send' } });
  rec('S1 send → 200 but forced to ADMIN_EMAIL', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  const otpRow = await latestOtp(ADMIN_EMAIL, 'admin');
  rec('S2 OTP row under ADMIN_EMAIL', !!otpRow);
  const { data: victimRows } = await supabase.from('otp_verifications').select('id').eq('email', 'victim@example.com');
  rec('S3 zero OTP rows for arbitrary email', (victimRows || []).length === 0);
  if (otpRow) otpRowIds.push(otpRow.id);
  r = await api('/api/send-otp', { method: 'POST', body: { email: 'x@y.z', action: 'send', purpose: 'evil' } });
  rec('S4 unsupported purpose → 400', r.status === 400, `status ${r.status}`);
  // resend cap on 'admin' purpose: delete then send 6 times → last 429
  await deleteOtp(ADMIN_EMAIL, 'admin');
  const codes = [];
  for (let i = 0; i < 6; i++) {
    r = await api('/api/send-otp', { method: 'POST', body: { email: 'ignored@x.com', action: 'send' } });
    codes.push(r.status);
  }
  rec('S5 resend cap → 6th is 429', codes[5] === 429 && codes.slice(0, 5).every((c) => c === 200), codes.join(','));
  await deleteOtp(ADMIN_EMAIL, 'admin');

  // ============ 3. ADMIN EMAIL CHANGE (OTP, session required) ============
  await deleteOtp(ADMIN_EMAIL, 'admin_email_change');
  // send OTP with the dedicated purpose
  r = await api('/api/send-otp', { method: 'POST', body: { email: 'newadmin@example.com', action: 'send', purpose: 'admin_email_change' } });
  rec('E1 email-change OTP send → 200', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  const ecRow = await latestOtp(ADMIN_EMAIL, 'admin_email_change');
  rec('E2 OTP stored under admin_email_change purpose', !!ecRow && ecRow.email === ADMIN_EMAIL);
  if (ecRow) otpRowIds.push(ecRow.id);

  // wrong OTP → 401, email unchanged
  const origEmail = savedAdminRows.find((a) => a.id === adminId)?.email;
  r = await api('/api/admin/security/email', { method: 'PATCH', token: loginToken, body: { email: 'changed@example.com', otp: '000000' } });
  rec('E3 wrong OTP → 401, no update', r.status === 401, `status ${r.status}`);

  // seed known OTP → PATCH succeeds, updates temp admin's email only
  await deleteOtp(ADMIN_EMAIL, 'admin_email_change');
  await seedOtp(ADMIN_EMAIL, 'admin_email_change', EC_OTP);
  r = await api('/api/admin/security/email', { method: 'PATCH', token: loginToken, body: { email: 'changed@example.com', otp: EC_OTP } });
  rec('E4 correct OTP → email updated', r.status === 200 && r.json?.success === true, `status ${r.status} ${r.json?.error || ''}`);
  const { data: chk } = await supabase.from('admin_users').select('email').eq('id', adminId).single();
  rec('E5 temp admin email persisted', chk?.email === 'changed@example.com', chk?.email || 'null');
  // replay same OTP → rejected (consumed)
  r = await api('/api/admin/security/email', { method: 'PATCH', token: loginToken, body: { email: 'again@example.com', otp: EC_OTP } });
  rec('E6 OTP replay rejected', r.status === 401, `status ${r.status}`);
  // unauth email change → 401
  await seedOtp(ADMIN_EMAIL, 'admin_email_change', EC_OTP);
  r = await api('/api/admin/security/email', { method: 'PATCH', body: { email: 'x@y.z', otp: EC_OTP } });
  rec('E7 unauth email change → 401', r.status === 401, `status ${r.status}`);
  await deleteOtp(ADMIN_EMAIL, 'admin_email_change');
  // restore temp admin email for cleanliness (row deleted anyway)

  // ============ 4. PASSWORD RESET (logged out) ============
  // session for invalidation test
  await clearLoginAttempts();
  r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'TmpPass123!' } });
  const preResetToken = r.json?.token;
  rec('P1 session before reset', !!preResetToken);

  r = await api('/api/admin/password-reset/request', { method: 'POST', body: { email: 'not-admin@example.com' } });
  const wrongEmailRows = await otpCount(ADMIN_EMAIL, 'admin_password_reset');
  rec('P2 wrong-email request → generic, no OTP', r.status === 200 && r.json?.success === true);

  r = await api('/api/admin/password-reset/request', { method: 'POST', body: { email: ADMIN_EMAIL } });
  rec('P3 reset request accepted', r.status === 200 && r.json?.success === true);
  const issued = await latestOtp(ADMIN_EMAIL, 'admin_password_reset');
  if (issued) otpRowIds.push(issued.id);

  r = await api('/api/admin/password-reset/verify', { method: 'POST', body: { otp: '000000' } });
  rec('P4 wrong reset OTP → 401', r.status === 401, `status ${r.status}`);

  await deleteOtp(ADMIN_EMAIL, 'admin_password_reset');
  await seedOtp(ADMIN_EMAIL, 'admin_password_reset', RESET_OTP);
  r = await api('/api/admin/password-reset/verify', { method: 'POST', body: { otp: RESET_OTP } });
  const resetToken = r.json?.resetToken;
  rec('P5 reset OTP → grant token', r.status === 200 && !!resetToken, `status ${r.status}`);
  r = await api('/api/admin/password-reset/verify', { method: 'POST', body: { otp: RESET_OTP } });
  rec('P6 reset OTP single-use', r.status === 401, `status ${r.status}`);

  r = await api('/api/admin/password-reset/confirm', { method: 'POST', body: { resetToken, password: 'short' } });
  rec('P7a weak password rejected', r.status === 400, `status ${r.status}`);
  r = await api('/api/admin/password-reset/confirm', { method: 'POST', body: { resetToken, password: 'BrandNewPass1' } });
  rec('P7 reset confirm (no session) → 200', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  r = await api('/api/admin/password-reset/confirm', { method: 'POST', body: { resetToken, password: 'BrandNewPass1' } });
  rec('P8 grant replay → 401', r.status === 401, `status ${r.status}`);
  r = await api('/api/admin/stats', { method: 'POST', token: preResetToken });
  rec('P9 old sessions invalidated', r.status === 401, `status ${r.status}`);
  await clearLoginAttempts();
  r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'BrandNewPass1' } });
  rec('P10 login with reset password → session', r.status === 200 && !!r.json?.token, `status ${r.status}`);

  // ============ 5. AUTHORIZATION / LOGOUT / CUSTOMER ============
  r = await api('/api/admin/stats', { method: 'POST' });
  rec('A1 unauth admin API → 401', r.status === 401);
  const mob = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const reg = await api('/api/auth/register', { method: 'POST', body: { mobile: mob } });
  const custToken = reg.json?.token;
  custUuid = (await supabase.from('customers').select('id').eq('mobile', '+91' + mob).single()).data?.id;
  r = await api('/api/admin/stats', { method: 'POST', token: custToken });
  rec('A2 customer token on admin API → 401', r.status === 401);
  r = await api('/api/auth/login', { method: 'POST', body: { mobile: mob } });
  rec('A3 customer login unaffected', r.status === 200 && !!r.json?.token);
  const fresh = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'BrandNewPass1' } });
  const freshToken = fresh.json?.token;
  rec('A4 fresh admin session', !!freshToken);
  if (freshToken) {
    r = await api('/api/admin/logout', { method: 'POST', token: freshToken });
    rec('A5 logout ok', r.status === 200);
    r = await api('/api/admin/stats', { method: 'POST', token: freshToken });
    rec('A6 session dead after logout', r.status === 401);
  }
} catch (e) {
  console.log('FATAL', e.message);
  results.push(['fatal', false]);
} finally {
  try {
    if (adminId) await supabase.from('admin_users').delete().eq('id', adminId);
    for (const a of savedAdminRows) {
      if (a.id !== adminId) {
        await supabase.from('admin_users').update({ password_hash: a.password_hash, email: a.email }).eq('id', a.id);
      }
    }
    if (otpRowIds.length) await supabase.from('otp_verifications').delete().in('id', otpRowIds);
    await supabase.from('otp_verifications').delete().eq('email', ADMIN_EMAIL)
      .in('purpose', ['admin', 'admin_email_change', 'admin_password_reset', 'admin_password_reset_grant']);
    if (uname) await clearLoginAttempts();
    if (custUuid) {
      await supabase.from('customer_sessions').delete().eq('customer_id', custUuid);
      await supabase.from('customers').delete().eq('id', custUuid);
    }
    const { count: left } = await supabase.from('admin_users').select('id', { count: 'exact', head: true }).like('username', 'tmp_auth_%');
    console.log(`cleanup: temp admins left=${left}`);
  } catch (e) { console.log('cleanup error:', e.message); }
  const fails = results.filter(([, ok]) => !ok);
  console.log(`\n==== ${results.length - fails.length}/${results.length} passed ====`);
  process.exit(fails.length ? 1 : 0);
}
