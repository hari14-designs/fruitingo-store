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

function json(d: unknown, s = 200) { return NextResponse.json(d, { status: s }); }

async function adminToken(req: NextRequest) {
  return req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const action = path.join('/');
  const supabase = createServiceClient();

  // login is the only unauthenticated admin action
  if (action === 'login') {
    const { username, password } = await req.json().catch(() => ({}));
    const rlKey = `admin:${String(username || '').trim().toLowerCase()}`;
    if (await isRateLimited('admin_login', rlKey)) {
      return json({ success: false, error: 'Too many login attempts. Please try again later.' }, 429);
    }
    const { data: admin } = await supabase.rpc('get_admin_by_username', { p_username: String(username || '') });
    const adminRow = Array.isArray(admin) ? admin[0] : admin;
    if (!adminRow || !verifyPassword(String(password || ''), adminRow.password_hash)) {
      await recordFailedAttempt('admin_login', rlKey);
      return json({ success: false, error: 'Invalid username or password' }, 401);
    }
    await clearAttempts('admin_login', rlKey);
    const token = await createAdminSession(adminRow.id);
    const res = json({ success: true, token });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 });
    return res;
  }

  if (!(await requireAdmin(req))) return json({ success: false, error: 'Unauthorized' }, 401);

  try {
    const body = await req.json().catch(() => ({}));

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
