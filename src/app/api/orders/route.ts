// POST /api/orders — create order (customer session required).
// GET /api/orders — own orders (?scope=mine) or all orders (admin).

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromToken, requireAdmin, CUSTOMER_SESSION_COOKIE } from '@/lib/auth';
import { createOrder, listOrders } from '@/lib/services/repository';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Order } from '@/lib/types';

export async function POST(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  const session = await getCustomerFromToken(token);
  if (!session) return NextResponse.json({ success: false, error: 'Login required to place an order' }, { status: 401 });

  try {
    const body = await req.json();
    const order: Order = {
      orderId: body.orderId || 'FR-' + Math.floor(100000 + Math.random() * 900000),
      date: new Date().toLocaleString(),
      customer: body.customer || {},
      items: body.items || [],
      subtotal: Number(body.subtotal) || 0,
      total: Number(body.total) || 0,
      paymentMethod: body.paymentMethod || '',
      status: body.status || 'Pending (COD)',
    };
    // link to customer record + save order under their account
    const supabase = createServiceClient();
    await supabase.from('orders').update({ customer_id: session.uuid }).eq('order_id', order.orderId).then(() => {});
    const orderId = await createOrder(order);
    // attach order to customer record (orders list kept in notifications-style jsonb? use orders table only)
    return NextResponse.json({ success: true, orderId });
  } catch (e) {
    console.error('order create failed:', e);
    return NextResponse.json({ success: false, error: 'Failed to place order' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (url.searchParams.get('scope') === 'mine') {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
      || req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
    const session = await getCustomerFromToken(token);
    if (!session) return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 });
    try {
      const supabase = createServiceClient();
      const { data, error } = await supabase.from('orders').select('*, order_items(*)')
        .eq('customer_id', session.uuid).order('created_at', { ascending: false });
      if (error) throw error;
      return NextResponse.json({ success: true, orders: data || [] });
    } catch (e) {
      console.error('orders fetch failed:', e);
      return NextResponse.json({ success: false, error: 'Failed to load orders' }, { status: 500 });
    }
  }
  if (!(await requireAdmin(req))) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  try {
    const orders = await listOrders();
    return NextResponse.json({ success: true, orders });
  } catch (e) {
    console.error('admin orders fetch failed:', e);
    return NextResponse.json({ success: false, error: 'Failed to load orders' }, { status: 500 });
  }
}
