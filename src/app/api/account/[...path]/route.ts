// /api/account/[...path] — customer-scoped: profile | addresses | notifications
// Requires customer session (cookie or Bearer token).

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromToken, CUSTOMER_SESSION_COOKIE } from '@/lib/auth';
import { createServiceClient } from '@/lib/supabase/admin';

function json(d: unknown, s = 200) { return NextResponse.json(d, { status: s }); }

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
      return json({ success: true, customer: data });
    }
    if (path[0] === 'addresses') {
      const { data, error } = await supabase.from('customer_addresses').select('*').eq('customer_id', s.uuid);
      if (error) throw error;
      return json({ success: true, addresses: data || [] });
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
      const { error } = await supabase.from('customers').update({
        display_name: body.displayName, email: body.email || null,
        gender: body.gender || null, dob: body.dob || null,
      }).eq('id', s.uuid);
      if (error) throw error;
      return json({ success: true });
    }
    if (path[0] === 'password') {
      const { hashPassword } = await import('@/lib/auth');
      const { error } = await supabase.from('customers').update({ password_hash: hashPassword(String(body.password || '')) }).eq('id', s.uuid);
      if (error) throw error;
      return json({ success: true });
    }
    if (path[0] === 'addresses') {
      const { error } = await supabase.from('customer_addresses').insert({
        customer_id: s.uuid, name: body.name, phone: body.phone, street: body.street,
        city: body.city, district: body.district, state: body.state, pincode: body.pincode,
      });
      if (error) throw error;
      return json({ success: true });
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
