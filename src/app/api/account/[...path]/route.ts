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
      return json({ success: true, notifications: data || [] });
    }
    if (path[0] === 'wishlist') {
      const { data } = await supabase.from('customers').select('wishlist').eq('id', s.uuid).single();
      return json({ success: true, wishlist: data?.wishlist || [] });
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
      // mark all read
      await supabase.from('notifications').update({ read: true })
        .or(`customer_id.eq.${s.uuid},customer_id.is.null`).eq('read', false);
      return json({ success: true });
    }
    if (path[0] === 'wishlist') {
      const { error } = await supabase.from('customers').update({ wishlist: body.wishlist || [] }).eq('id', s.uuid);
      if (error) throw error;
      return json({ success: true });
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
