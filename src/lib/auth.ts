// Auth helpers — server-side only. Uses service role; raw tokens never stored.

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Customer } from '@/lib/types';

export const CUSTOMER_SESSION_COOKIE = 'fg_customer_session';
export const ADMIN_SESSION_COOKIE = 'fg_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

// ---------- Customer sessions ----------
export async function createCustomerSession(customerUuid: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const supabase = createServiceClient();
  await supabase.from('customer_sessions').insert({
    customer_id: customerUuid,
    token_hash: hashToken(token),
    expires_at: expiresAt,
  });
  return token;
}

export async function getCustomerFromToken(token: string | undefined): Promise<{ uuid: string; customer: Customer } | null> {
  const session = await getCustomerSession(token);
  return session.status === 'customer' ? { uuid: session.uuid, customer: session.customer } : null;
}

// Tri-state session resolution — distinguishes "no/invalid session" from
// "session exists but verification is unavailable" (e.g. Supabase down).
// Callers must NOT treat 'unavailable' as an ordinary guest.
export type CustomerSession =
  | { status: 'none' }
  | { status: 'customer'; uuid: string; customer: Customer }
  | { status: 'unavailable' };

export async function getCustomerSession(token: string | undefined): Promise<CustomerSession> {
  if (!token) return { status: 'none' };
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('customer_sessions')
      .select('customer_id, expires_at')
      .eq('token_hash', hashToken(token))
      .maybeSingle();
    if (error) return { status: 'unavailable' };
    if (!data || new Date(data.expires_at) < new Date()) return { status: 'none' };
    const { data: cust, error: custError } = await supabase
      .from('customers')
      .select('*')
      .eq('id', data.customer_id)
      .maybeSingle();
    if (custError) return { status: 'unavailable' };
    if (!cust) return { status: 'none' };
    return { status: 'customer', uuid: cust.id, customer: mapCustomer(cust) };
  } catch {
    return { status: 'unavailable' };
  }
}

export function customerSessionToken(request: Request): string | undefined {
  return request.headers.get('cookie')
    ?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${CUSTOMER_SESSION_COOKIE}=`))
    ?.split('=')[1];
}

export async function destroyCustomerSession(token: string | undefined) {
  if (!token) return;
  const supabase = createServiceClient();
  await supabase.from('customer_sessions').delete().eq('token_hash', hashToken(token));
}

// ---------- Admin sessions ----------
export async function createAdminSession(adminId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const supabase = createServiceClient();
  await supabase.from('admin_sessions').insert({
    admin_id: adminId,
    token_hash: hashToken(token),
    expires_at: expiresAt,
  });
  return token;
}

export async function getAdminFromToken(token: string | undefined): Promise<{ id: string } | null> {
  if (!token) return null;
  const supabase = createServiceClient();
  const { data } = await supabase
    .from('admin_sessions')
    .select('admin_id, expires_at')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (!data || new Date(data.expires_at) < new Date()) return null;
  return { id: data.admin_id };
}

export async function destroyAdminSession(token: string | undefined) {
  if (!token) return;
  const supabase = createServiceClient();
  await supabase.from('admin_sessions').delete().eq('token_hash', hashToken(token));
}

// ---------- helpers ----------
export function mapCustomer(r: Record<string, unknown>): Customer {
  return {
    customerId: r.customer_id as string,
    userId: (r.user_id as string) || '',
    mobile: r.mobile as string,
    displayName: r.display_name as string,
    firstName: (r.first_name as string) || '',
    lastName: (r.last_name as string) || '',
    hasPassword: !!r.password_hash,
    email: (r.email as string) || '',
    gender: (r.gender as string) || '',
    dob: (r.dob as string) || '',
    joinedDate: r.created_at ? new Date(r.created_at as string).toLocaleDateString() : '',
    joinedTime: r.created_at ? new Date(r.created_at as string).toLocaleTimeString() : '',
    status: (r.status as string) || 'Active',
  };
}

export async function requireAdmin(request: Request): Promise<boolean> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || new URL(request.url).searchParams.get('admin_token') || undefined;
  // Prefer cookie-based session for browser calls
  const cookieToken = request.headers.get('cookie')
    ?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${ADMIN_SESSION_COOKIE}=`))
    ?.split('=')[1];
  const admin = await getAdminFromToken(token || cookieToken);
  return !!admin;
}
