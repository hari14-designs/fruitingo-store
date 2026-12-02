// /api/auth/[action] — register | login | logout | me
// Customer auth: mobile-based (matches existing architecture — no passwords for customers).
// Issues an opaque bearer token stored hashed in customer_sessions.

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  createCustomerSession,
  destroyCustomerSession,
  getCustomerFromToken,
  hashPassword,
  verifyPassword,
  mapCustomer,
  CUSTOMER_SESSION_COOKIE,
} from '@/lib/auth';
import { isRateLimited, recordFailedAttempt, clearAttempts } from '@/lib/rateLimit';
import type { Customer } from '@/lib/types';

const MOBILE_RE = /^[6-9]\d{9}$/;

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const action = path[0];
  const supabase = createServiceClient();

  try {
    if (action === 'register') {
      const { mobile, displayName } = await req.json();
      const m = String(mobile || '').replace(/\D/g, '');
      if (!MOBILE_RE.test(m)) return json({ success: false, error: 'Please enter a valid 10-digit Indian mobile number' }, 400);
      const fullMobile = '+91' + m;
      const { data: existing } = await supabase.from('customers').select('id').eq('mobile', fullMobile).maybeSingle();
      if (existing) return json({ success: false, error: 'This mobile number is already registered. Please login.' }, 409);

      // generate legacy-style ids
      const { data: all } = await supabase.from('customers').select('customer_id, user_id');
      const maxNum = (all || []).reduce((mx: number, c: { customer_id: string }) => {
        const n = parseInt(String(c.customer_id).replace('FR-', ''), 10);
        return n > mx ? n : mx;
      }, 0);
      const customerId = `FR-${String(maxNum + 1).padStart(4, '0')}`;
      const usedUserIds = new Set((all || []).map((c: { user_id: string }) => c.user_id));
      let userId = '';
      do { userId = `USER ${Math.floor(Math.random() * 900) + 10}`; } while (usedUserIds.has(userId));

      const { data: created, error } = await supabase.from('customers').insert({
        customer_id: customerId, user_id: userId, mobile: fullMobile,
        display_name: String(displayName || '').trim() || 'Customer', status: 'Active',
      }).select().single();
      if (error) throw error;

      const token = await createCustomerSession(created.id);
      const res = json({ success: true, customer: mapCustomer(created), token });
      res.cookies.set(CUSTOMER_SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 });
      return res;
    }

    if (action === 'login') {
      const { mobile, password } = await req.json();
      const m = String(mobile || '').replace(/\D/g, '');
      if (!MOBILE_RE.test(m)) return json({ success: false, error: 'Please enter a valid 10-digit Indian mobile number' }, 400);
      const fullMobile = '+91' + m;
      const rlKey = `customer:${fullMobile}`;
      if (await isRateLimited('customer_login', rlKey)) {
        return json({ success: false, error: 'Too many login attempts. Please try again later.' }, 429);
      }
      const { data: cust } = await supabase.from('customers').select('*').eq('mobile', fullMobile).maybeSingle();
      if (!cust) {
        await recordFailedAttempt('customer_login', rlKey);
        return json({ success: false, error: 'Mobile number not registered. Please register first.' }, 404);
      }
      if (cust.status === 'Blocked') return json({ success: false, error: 'Your account has been blocked. Please contact support.' }, 403);
      // If a password was set (change-password flow), signal the client so it
      // can prompt for it — keeps mobile-only login working for other accounts.
      if (cust.password_hash && !password) {
        return json({ success: false, error: 'Password required for this account', code: 'password_required' }, 401);
      }
      if (cust.password_hash) {
        if (!verifyPassword(String(password), cust.password_hash)) {
          await recordFailedAttempt('customer_login', rlKey);
          return json({ success: false, error: 'Incorrect password' }, 401);
        }
      }
      await clearAttempts('customer_login', rlKey);
      const token = await createCustomerSession(cust.id);
      const res = json({ success: true, customer: mapCustomer(cust), token });
      res.cookies.set(CUSTOMER_SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 });
      return res;
    }

    if (action === 'logout') {
      const token = req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
      await destroyCustomerSession(token);
      const res = json({ success: true });
      res.cookies.delete(CUSTOMER_SESSION_COOKIE);
      return res;
    }

    return json({ success: false, error: 'Unknown action' }, 404);
  } catch (e) {
    console.error('auth error:', e);
    return json({ success: false, error: 'Service temporarily unavailable' }, 503);
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  if (path[0] !== 'me') return json({ success: false, error: 'Not found' }, 404);
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  const session = await getCustomerFromToken(token);
  if (!session) return json({ success: false, error: 'Not authenticated' }, 401);
  return json({ success: true, customer: session.customer });
}
