// /api/account/[...path] — customer-scoped: profile | addresses | notifications
// Requires customer session (cookie or Bearer token).

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromToken, CUSTOMER_SESSION_COOKIE, mapCustomer, verifyPassword, hashPassword } from '@/lib/auth';
import { createServiceClient } from '@/lib/supabase/admin';

function json(d: unknown, s = 200) { return NextResponse.json(d, { status: s }); }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = new Set(['Male', 'Female', 'Other']);
const PHONE_RE = /^[6-9]\d{9}$/;
const PINCODE_RE = /^\d{6}$/;

function validateAddress(body: Record<string, unknown>) {
  const name = String(body.name ?? '').trim();
  if (!name || name.length > 100) return 'Name is required (max 100 characters)';
  const phone = String(body.phone ?? '').trim();
  if (phone && !PHONE_RE.test(phone)) return 'Phone must be a valid 10-digit Indian mobile number';
  const pincode = String(body.pincode ?? '').trim();
  if (pincode && !PINCODE_RE.test(pincode)) return 'Pincode must be a valid 6-digit PIN code';
  for (const f of ['street', 'city', 'district', 'state']) {
    if (String(body[f] ?? '').length > 200) return `${f} must be 200 characters or fewer`;
  }
  return null;
}

function mapAddress(r: Record<string, unknown>) {
  return {
    id: r.id as string,
    name: r.name as string,
    phone: (r.phone as string) || '',
    street: (r.street as string) || '',
    city: (r.city as string) || '',
    district: (r.district as string) || '',
    state: (r.state as string) || '',
    pincode: (r.pincode as string) || '',
    isDefault: !!r.is_default,
  };
}

function validateProfile(body: Record<string, unknown>) {
  const displayName = String(body.displayName ?? '').trim();
  if (!displayName || displayName.length > 100) return 'Display name is required (max 100 characters)';
  const email = String(body.email ?? '').trim();
  if (email && !EMAIL_RE.test(email)) return 'Please enter a valid email address';
  const gender = String(body.gender ?? '');
  if (gender && !GENDERS.has(gender)) return 'Invalid gender';
  const dob = String(body.dob ?? '');
  if (dob && Number.isNaN(Date.parse(dob))) return 'Invalid date of birth';
  const firstName = String(body.firstName ?? '').trim();
  const lastName = String(body.lastName ?? '').trim();
  if (firstName.length > 50 || lastName.length > 50) return 'First/last name must be 50 characters or fewer';
  return null;
}

function validateWishlist(input: unknown): string | null {
  if (!Array.isArray(input)) return 'Wishlist must be an array';
  if (input.length > 100) return 'Wishlist cannot exceed 100 items';
  for (const it of input) {
    if (!it || typeof it !== 'object') return 'Invalid wishlist item';
    const i = it as Record<string, unknown>;
    if (typeof i.id !== 'string' || !i.id.trim() || i.id.length > 100) return 'Invalid product id in wishlist';
    if (typeof i.name !== 'string' || !i.name.trim() || i.name.length > 200) return 'Invalid product name in wishlist';
    if (typeof i.price !== 'number' || !Number.isFinite(i.price) || i.price < 0) return 'Invalid price in wishlist';
    if (i.image !== undefined && (typeof i.image !== 'string' || i.image.length > 1000)) return 'Invalid image in wishlist';
    if (i.weight !== undefined && (typeof i.weight !== 'string' || i.weight.length > 100)) return 'Invalid weight in wishlist';
  }
  return null;
}

function dedupeWishlist(input: unknown[]) {
  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (const it of input) {
    const i = it as Record<string, unknown>;
    const id = String(i.id);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: String(i.name).trim(), price: Number(i.price), image: String(i.image ?? ''), weight: String(i.weight ?? '') });
  }
  return out;
}

async function session(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  return getCustomerFromToken(token);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const s = await session(req);
  if (!s) return json({ success: false, error: 'Not authenticated' }, 401);
  const supabase = createServiceClient();

  try {
    if (path[0] === 'profile') {
      const { data } = await supabase.from('customers').select('*').eq('id', s.uuid).single();
      if (!data) return json({ success: false, error: 'Profile not found' }, 404);
      const customer = mapCustomer(data);
      return json({ success: true, customer, hasPassword: !!data.password_hash });
    }
    if (path[0] === 'addresses') {
      const { data, error } = await supabase.from('customer_addresses').select('*').eq('customer_id', s.uuid).order('created_at');
      if (error) throw error;
      return json({ success: true, addresses: (data || []).map(mapAddress) });
    }
    if (path[0] === 'notifications') {
      const { data, error } = await supabase.from('notifications').select('*')
        .or(`customer_id.eq.${s.uuid},customer_id.is.null`).order('created_at', { ascending: false });
      if (error) throw error;
      return json({
        success: true,
        notifications: (data || []).map((n: Record<string, unknown>) => ({
          id: n.id as string,
          title: n.title as string,
          message: n.message as string,
          type: (n.type as string) || 'General Announcement',
          read: !!n.read,
          createdAt: n.created_at as string,
        })),
      });
    }
    if (path[0] === 'wishlist') {
      const { data } = await supabase.from('customers').select('wishlist').eq('id', s.uuid).single();
      return json({ success: true, wishlist: Array.isArray(data?.wishlist) ? data.wishlist : [] });
    }
    return json({ success: false, error: 'Unknown resource' }, 404);
  } catch (e) {
    console.error('account GET failed:', e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const s = await session(req);
  if (!s) return json({ success: false, error: 'Not authenticated' }, 401);
  const supabase = createServiceClient();
  const body = await req.json().catch(() => ({}));

  try {
    if (path[0] === 'profile') {
      const err = validateProfile(body);
      if (err) return json({ success: false, error: err }, 400);
      const { data, error } = await supabase.from('customers').update({
        display_name: String(body.displayName).trim(),
        email: String(body.email ?? '').trim() || null,
        gender: String(body.gender ?? '') || null,
        dob: String(body.dob ?? '') || null,
        first_name: String(body.firstName ?? '').trim() || null,
        last_name: String(body.lastName ?? '').trim() || null,
        updated_at: new Date().toISOString(),
      }).eq('id', s.uuid).select().single();
      if (error) throw error;
      return json({ success: true, customer: mapCustomer(data) });
    }
    if (path[0] === 'password') {
      const password = String(body.password || '');
      if (password.length < 8) return json({ success: false, error: 'Password must be at least 8 characters' }, 400);
      const { data: cust } = await supabase.from('customers').select('password_hash').eq('id', s.uuid).single();
      if (cust?.password_hash) {
        if (!body.currentPassword || !verifyPassword(String(body.currentPassword), cust.password_hash)) {
          return json({ success: false, error: 'Current password is incorrect' }, 403);
        }
      }
      const { error } = await supabase.from('customers').update({ password_hash: hashPassword(password), updated_at: new Date().toISOString() }).eq('id', s.uuid);
      if (error) throw error;
      return json({ success: true });
    }
    if (path[0] === 'addresses') {
      const err = validateAddress(body);
      if (err) return json({ success: false, error: err }, 400);
      const { data, error } = await supabase.from('customer_addresses').insert({
        customer_id: s.uuid, name: String(body.name).trim(), phone: body.phone || null,
        street: body.street || null, city: body.city || null, district: body.district || null,
        state: body.state || null, pincode: body.pincode || null,
      }).select().single();
      if (error) throw error;
      return json({ success: true, address: mapAddress(data) });
    }
    return json({ success: false, error: 'Unknown resource' }, 404);
  } catch (e) {
    console.error('account POST failed:', e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const s = await session(req);
  if (!s) return json({ success: false, error: 'Not authenticated' }, 401);
  const supabase = createServiceClient();
  const body = await req.json().catch(() => ({}));

  try {
    if (path[0] === 'addresses' && path[1]) {
      const addressId = path[1];
      const { data: existing } = await supabase.from('customer_addresses')
        .select('id').eq('id', addressId).eq('customer_id', s.uuid).maybeSingle();
      if (!existing) return json({ success: false, error: 'Address not found' }, 404);

      if (body.isDefault === true) {
        // Atomic: single RPC clears old default + sets new one in one transaction
        const { error } = await supabase.rpc('set_default_address', { p_customer: s.uuid, p_address: addressId });
        if (error) throw error;
        const { data } = await supabase.from('customer_addresses').select('*').eq('id', addressId).single();
        return json({ success: true, address: mapAddress(data) });
      }

      const err = validateAddress(body);
      if (err) return json({ success: false, error: err }, 400);
      const { data, error } = await supabase.from('customer_addresses').update({
        name: String(body.name).trim(), phone: body.phone || null,
        street: body.street || null, city: body.city || null, district: body.district || null,
        state: body.state || null, pincode: body.pincode || null,
        updated_at: new Date().toISOString(),
      }).eq('id', addressId).eq('customer_id', s.uuid).select().single();
      if (error) throw error;
      return json({ success: true, address: mapAddress(data) });
    }
    if (path[0] === 'notifications' && path[1]) {
      // mark single notification read — own or broadcast (broadcast read is global; see report)
      const { error } = await supabase.from('notifications').update({ read: true })
        .eq('id', path[1])
        .or(`customer_id.eq.${s.uuid},customer_id.is.null`);
      if (error) throw error;
      return json({ success: true });
    }
    if (path[0] === 'notifications') {
      // mark all read (own + broadcast)
      await supabase.from('notifications').update({ read: true })
        .or(`customer_id.eq.${s.uuid},customer_id.is.null`).eq('read', false);
      return json({ success: true });
    }
    if (path[0] === 'wishlist') {
      const err = validateWishlist(body.wishlist);
      if (err) return json({ success: false, error: err }, 400);
      const list = dedupeWishlist(body.wishlist as unknown[]);
      // every referenced product must exist and be published
      const ids = [...new Set(list.map((i) => String(i.id)))];
      const { data: prods, error: pErr } = await supabase.from('products')
        .select('legacy_id').eq('published', true).in('legacy_id', ids);
      if (pErr) throw pErr;
      const found = new Set((prods || []).map((p) => p.legacy_id as string));
      const missing = ids.filter((id) => !found.has(id));
      if (missing.length) return json({ success: false, error: `Unknown product(s): ${missing.join(', ')}` }, 400);
      const { error } = await supabase.from('customers').update({ wishlist: list }).eq('id', s.uuid);
      if (error) throw error;
      return json({ success: true, wishlist: list });
    }
    return json({ success: false, error: 'Unknown resource' }, 404);
  } catch (e) {
    console.error('account PATCH failed:', e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const s = await session(req);
  if (!s) return json({ success: false, error: 'Not authenticated' }, 401);
  const supabase = createServiceClient();
  try {
    if (path[0] === 'addresses' && path[1]) {
      const { data: existing } = await supabase.from('customer_addresses')
        .select('id').eq('id', path[1]).eq('customer_id', s.uuid).maybeSingle();
      if (!existing) return json({ success: false, error: 'Address not found' }, 404);
      const { error } = await supabase.from('customer_addresses').delete().eq('id', path[1]).eq('customer_id', s.uuid);
      if (error) throw error;
      return json({ success: true });
    }
    return json({ success: false, error: 'Unknown resource' }, 404);
  } catch (e) {
    console.error('account DELETE failed:', e);
    return json({ success: false, error: 'Service unavailable' }, 503);
  }
}
