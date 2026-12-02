// POST /api/orders — create order. Customer session optional (guest checkout
// is an existing supported flow); when present, customer_id is set from the
// verified session only. All prices/totals/status are computed server-side.
// GET /api/orders?scope=mine — own orders. GET /api/orders — all (admin).

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromToken, requireAdmin, CUSTOMER_SESSION_COOKIE } from '@/lib/auth';
import { createOrder, listOrders, listCustomerOrders, customerLifetimeQty, placeOrderAtomic, type NewOrderItem } from '@/lib/services/repository';
import { createServiceClient } from '@/lib/supabase/admin';

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAYMENTS: Record<string, { label: string; status: string }> = {
  cod: { label: 'Cash on Delivery', status: 'Pending (COD)' },
  upi: { label: 'UPI / QR Code', status: 'Pending Payment' },
  card: { label: 'Credit/Debit Card', status: 'Pending Payment' },
};
const COUPON_CODE = 'FRUITINGO10';
const COUPON_DISCOUNT = 0.10;
const COUPON_MIN_QTY = 5;

async function customerSession(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    || req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  return getCustomerFromToken(token);
}

export async function POST(req: NextRequest) {
  const session = await customerSession(req);
  const supabase = createServiceClient();

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ success: false, error: 'Invalid request body' }, 400);

    // ---- Items: validate shape, then re-price from Supabase ----
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) return json({ success: false, error: 'Your cart is empty' }, 400);
    if (rawItems.length > 50) return json({ success: false, error: 'Too many items in cart' }, 400);

    const requested = new Map<string, number>();
    for (const it of rawItems) {
      const id = String(it?.id ?? '').trim();
      const qty = Number(it?.qty);
      if (!id || id.length > 100) return json({ success: false, error: 'Invalid cart item' }, 400);
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
        return json({ success: false, error: 'Invalid quantity for an item' }, 400);
      }
      requested.set(id, (requested.get(id) || 0) + qty);
    }

    const ids = [...requested.keys()];
    const { data: productRows, error: pErr } = await supabase
      .from('products')
      .select('id, legacy_id, name, weight, price, stock_quantity, stock_status, published')
      .in('legacy_id', ids);
    if (pErr) throw pErr;

    const byLegacy = new Map((productRows || []).map((p) => [p.legacy_id as string, p]));
    const items: NewOrderItem[] = [];
    let subtotal = 0;
    let cartQty = 0;

    for (const [legacyId, qty] of requested) {
      const p = byLegacy.get(legacyId);
      if (!p || p.published === false) {
        return json({ success: false, error: `Product unavailable: ${legacyId}` }, 400);
      }
      if (p.stock_status === 'out-of-stock') {
        return json({ success: false, error: `${p.name} is out of stock` }, 400);
      }
      const stock = Number(p.stock_quantity ?? 0);
      if (stock > 0 && qty > stock) {
        return json({ success: false, error: `Only ${stock} unit(s) of ${p.name} available` }, 400);
      }
      if (stock === 0) {
        return json({ success: false, error: `${p.name} is currently unavailable` }, 400);
      }
      const price = Number(p.price);
      items.push({
        productId: p.id as string,
        name: p.name as string,
        weight: (p.weight as string) || '',
        price,
        qty,
      });
      subtotal += price * qty;
      cartQty += qty;
    }
    subtotal = Math.round(subtotal * 100) / 100;

    // ---- Coupon: server-side eligibility (lifetime qty + current cart) ----
    let discountPercent = 0;
    const coupon = String(body.couponCode ?? '').trim().toUpperCase();
    if (coupon) {
      if (coupon !== COUPON_CODE) {
        return json({ success: false, error: 'Invalid coupon code' }, 400);
      }
      const pastQty = session ? await customerLifetimeQty(session.uuid) : 0;
      if (pastQty + cartQty < COUPON_MIN_QTY) {
        return json({ success: false, error: `Coupon requires ${COUPON_MIN_QTY}+ items purchased` }, 400);
      }
      discountPercent = COUPON_DISCOUNT * 100;
    }
    const discount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
    const total = Math.round((subtotal - discount) * 100) / 100;

    // ---- Customer details ----
    const cust = body.customer || {};
    const name = String(cust.name ?? '').trim();
    const email = String(cust.email ?? '').trim();
    const phone = String(cust.phone ?? '').replace(/\D/g, '');
    const address = String(cust.address ?? '').trim();
    if (!name || name.length > 100) return json({ success: false, error: 'Name is required' }, 400);
    if (!email || !EMAIL_RE.test(email) || email.length > 200) return json({ success: false, error: 'Valid email is required' }, 400);
    if (!/^[6-9]\d{9}$/.test(phone)) return json({ success: false, error: 'Valid 10-digit phone number is required' }, 400);
    if (!address || address.length > 500) return json({ success: false, error: 'Delivery address is required' }, 400);

    // ---- Payment: honest statuses, no gateway yet ----
    const payKey = String(body.paymentMethod ?? '').toLowerCase();
    const pay = PAYMENTS[payKey];
    if (!pay) return json({ success: false, error: 'Invalid payment method' }, 400);

    // Idempotency key: client-generated per checkout attempt; sanitized here.
    const rawKey = String(body.idempotencyKey ?? '').trim();
    const idempotencyKey = rawKey && rawKey.length <= 100 ? rawKey : null;

    // Preferred path: atomic place_order() RPC — validates stock, decrements
    // inventory and inserts the order in ONE transaction (migration 0008).
    try {
      const atomic = await placeOrderAtomic({
        customerId: session?.uuid ?? null,
        customer: { name, email, phone, address },
        items: [...requested.entries()].map(([legacyId, qty]) => ({ legacyId, qty })),
        paymentMethod: pay.label,
        status: pay.status,
        discountPercent,
        idempotencyKey,
      });
      if (atomic) return json({ success: true, order: atomic }, 201);
      // null => RPC not deployed yet; fall through to the validated path below.
    } catch (e) {
      // Business-rule failures from the RPC (stock, product, idempotency) are 400s.
      return json({ success: false, error: e instanceof Error ? e.message : 'Failed to place order' }, 400);
    }

    const order = await createOrder({
      customerId: session?.uuid ?? null,
      customer: { name, email, phone, address },
      items,
      subtotal,
      discount,
      total,
      paymentMethod: pay.label,
      status: pay.status,
      idempotencyKey,
    });

    return json({ success: true, order }, 201);
  } catch (e) {
    console.error('order create failed:', e);
    return json({ success: false, error: 'Failed to place order. Please try again.' }, 500);
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (url.searchParams.get('scope') === 'mine') {
    const session = await customerSession(req);
    if (!session) return json({ success: false, error: 'Not authenticated' }, 401);
    try {
      const orders = await listCustomerOrders(session.uuid);
      return json({ success: true, orders });
    } catch (e) {
      console.error('orders fetch failed:', e);
      return json({ success: false, error: 'Failed to load orders' }, 500);
    }
  }
  if (!(await requireAdmin(req))) return json({ success: false, error: 'Unauthorized' }, 401);
  try {
    const orders = await listOrders();
    return json({ success: true, orders });
  } catch (e) {
    console.error('admin orders fetch failed:', e);
    return json({ success: false, error: 'Failed to load orders' }, 500);
  }
}
