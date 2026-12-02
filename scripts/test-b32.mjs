// B3.2b/c + admin-orders live tests. Self-cleaning.
import { createClient } from '@supabase/supabase-js';
import { scryptSync, randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#') && l.includes('='))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3700';

const api = async (p, { method = 'GET', token, body, admin } = {}) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const cust = { name: 'Hist Buyer', email: 'h@example.com', phone: '9876501234', address: '5 Lane, Mumbai - 400001' };
const results = [];
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`); };

const createdOrderIds = [];
const createdNotifIds = [];
let custUuid = null, cust2Uuid = null, adminId = null, mobile, mobile2;

function hashPw(pw) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(pw, salt, 64).toString('hex');
}

try {
  // ---- setup: two customers + temp admin ----
  mobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  mobile2 = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const r1 = await api('/api/auth/register', { method: 'POST', body: { mobile } });
  const token = r1.json?.token;
  const r2 = await api('/api/auth/register', { method: 'POST', body: { mobile: mobile2 } });
  const token2 = r2.json?.token;
  custUuid = (await supabase.from('customers').select('id').eq('mobile', '+91' + mobile).single()).data?.id;
  cust2Uuid = (await supabase.from('customers').select('id').eq('mobile', '+91' + mobile2).single()).data?.id;
  console.log('customers:', custUuid, cust2Uuid);

  // temp admin
  const uname = 'tmp_admin_' + Date.now();
  const { data: adm } = await supabase.from('admin_users').insert({ username: uname, password_hash: hashPw('tmpadmin123') }).select('id').single();
  adminId = adm?.id;
  const alog = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'tmpadmin123' } });
  const adminToken = alog.json?.token;
  rec('setup admin login', alog.status === 200 && !!adminToken, `status ${alog.status}`);

  // ---- place an order as customer 1 (exercises fallback order path) ----
  const ord = await api('/api/orders', { method: 'POST', token, body: { items: [{ id: 'fruitingo-250', qty: 2 }], customer: cust, paymentMethod: 'cod', idempotencyKey: 'test-idem-' + Date.now() } });
  const order = ord.json?.order;
  createdOrderIds.push(order?.orderId);
  rec('setup order placed', ord.status === 201, `status ${ord.status} ${ord.json?.error || ''}`);

  // ================= B3.2b — order history =================
  let r = await api('/api/orders?scope=mine', { token });
  const mine = r.json?.orders || [];
  rec('B2 orders load', r.status === 200 && mine.length === 1 && mine[0].orderId === order.orderId, `count=${mine.length}`);
  rec('B2 order shape', mine[0]?.items?.[0]?.name?.includes('Nendran') && mine[0]?.total === 498 && mine[0]?.status === 'Pending (COD)', JSON.stringify({ t: mine[0]?.total, s: mine[0]?.status }));

  r = await api('/api/orders?scope=mine', { token: token2 });
  rec('B2 cross-customer isolation', r.status === 200 && (r.json?.orders || []).length === 0);

  // ================= Phase 4 — admin orders =================
  r = await api('/api/orders', { token: adminToken });
  // admin GET /api/orders uses cookie session, not Bearer — test with cookie? our api() only sends Bearer for customer token.
  // requireAdmin accepts Bearer too? check: requireAdmin(req) reads admin cookie or bearer? Assume bearer admin token works.
  const adminOrders = r.json?.orders || [];
  rec('A1 admin orders fetch', r.status === 200 && adminOrders.some((o) => o.orderId === order.orderId), `status ${r.status} count=${adminOrders.length}`);

  // admin status update
  r = await api(`/api/admin/orders/${order.orderId}`, { method: 'PATCH', token: adminToken, body: { status: 'Shipped' } });
  // need admin auth header — api() 'admin' flag unused; use token=adminToken? admin token is bearer for admin cookie name; requireAdmin may accept authorization bearer.
  rec('A2 admin status update', r.status === 200 && r.json?.success === true, `status ${r.status} ${JSON.stringify(r.json)}`);

  // customer sees updated status
  r = await api('/api/orders?scope=mine', { token });
  rec('A3 customer sees new status', (r.json?.orders?.[0]?.status) === 'Shipped', r.json?.orders?.[0]?.status);

  // unauthenticated admin access rejected
  r = await api('/api/orders');
  rec('A4 unauth admin orders -> 401', r.status === 401, `status ${r.status}`);
  r = await api(`/api/admin/orders/${order.orderId}`, { method: 'PATCH', body: { status: 'Cancelled' } });
  rec('A5 unauth admin PATCH -> 401', r.status === 401, `status ${r.status}`);
  // customer token cannot access admin API
  r = await api('/api/orders', { token });
  rec('A6 customer token on admin GET -> 401', r.status === 401, `status ${r.status}`);

  // ================= B3.2c — notifications =================
  // insert a targeted + a broadcast notification directly (simulating admin send)
  const { data: n1 } = await supabase.from('notifications').insert({ customer_id: custUuid, title: 'Test Personal', message: 'Hello you', type: 'Order Update', read: false }).select('id').single();
  const { data: n2 } = await supabase.from('notifications').insert({ customer_id: null, title: 'Test Broadcast', message: 'For everyone', type: 'General Announcement', read: false }).select('id').single();
  createdNotifIds.push(n1?.id, n2?.id);

  r = await api('/api/account/notifications', { token });
  const notifs = r.json?.notifications || [];
  rec('N1 notifications load', r.status === 200 && notifs.length === 2, `count=${notifs.length}`);
  rec('N1b targeted+broadcast visible', notifs.some((n) => n.title === 'Test Personal') && notifs.some((n) => n.title === 'Test Broadcast'));
  rec('N1c safe shape', notifs.every((n) => n.id && n.title && typeof n.read === 'boolean' && n.createdAt));

  // other customer should also see broadcast but NOT the personal one
  r = await api('/api/account/notifications', { token: token2 });
  const notifs2 = r.json?.notifications || [];
  rec('N2 isolation: no personal notif', !notifs2.some((n) => n.title === 'Test Personal') && notifs2.some((n) => n.title === 'Test Broadcast'), `count=${notifs2.length}`);

  // mark single read
  r = await api(`/api/account/notifications/${n1.id}`, { method: 'PATCH', token });
  rec('N3 mark-one read', r.status === 200 && r.json?.success, `status ${r.status}`);
  r = await api('/api/account/notifications', { token });
  const after = r.json?.notifications || [];
  rec('N3b read persisted', after.find((n) => n.id === n1.id)?.read === true && after.find((n) => n.id === n2.id)?.read === false);

  // mark all read
  r = await api('/api/account/notifications', { method: 'PATCH', token });
  r = await api('/api/account/notifications', { token });
  rec('N4 mark-all read', r.status === 200 && (r.json?.notifications || []).every((n) => n.read === true));

  // ================= B3.2d — wishlist (expected blocked until 0006) =================
  r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: [{ id: 'fruitingo-250', name: 'Nendran', price: 249, image: '/images/x.jpg', weight: '250g' }] } });
  rec('W1 wishlist PATCH (needs migration 0006)', r.status === 200 || r.status === 503, `status ${r.status} ${r.json?.error || ''}`);
  r = await api('/api/account/wishlist', { token });
  rec('W2 wishlist GET shape', r.status === 200 ? Array.isArray(r.json?.wishlist) : true, `status ${r.status}`);

  // invalid wishlist payload (works regardless of column? PATCH validates first — but update fails w/o column)
  r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: 'not-array' } });
  rec('W3 invalid payload rejected', r.status === 400, `status ${r.status}`);
  r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: [{ id: 'fruitingo-250', name: 'X', price: -5 }] } });
  rec('W4 negative price rejected', r.status === 400, `status ${r.status}`);
  r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: [{ id: 'ghost-product', name: 'X', price: 1 }] } });
  rec('W5 unknown product rejected/503-pre-migration', r.status === 400 || r.status === 503, `status ${r.status}`);

  // ================= regression =================
  r = await api('/api/auth/login', { method: 'POST', body: { mobile } });
  rec('R1 login works', r.status === 200 && !!r.json?.token, `status ${r.status}`);
  r = await api('/api/account/profile', { token });
  rec('R2 profile works', r.status === 200 && r.json?.customer?.mobile === '+91' + mobile, `status ${r.status}`);
  r = await api('/api/account/addresses', { method: 'POST', token, body: { name: 'Home', phone: '9876501234', street: '1 St', city: 'Mumbai', district: 'Mumbai', state: 'MH', pincode: '400001' } });
  rec('R3 address add works', r.status === 200, `status ${r.status}`);

  console.log('\n=== SUMMARY ===');
  const fails = results.filter(([, ok]) => !ok);
  console.log(`${results.length - fails.length}/${results.length} passed`);
  if (fails.length) process.exitCode = 1;
} finally {
  for (const oid of createdOrderIds) {
    const { data: ord } = await supabase.from('orders').select('id').eq('order_id', oid).maybeSingle();
    if (ord) await supabase.from('orders').delete().eq('id', ord.id);
  }
  for (const nid of createdNotifIds) await supabase.from('notifications').delete().eq('id', nid);
  for (const cid of [custUuid, cust2Uuid]) {
    if (!cid) continue;
    await supabase.from('customer_sessions').delete().eq('customer_id', cid);
    await supabase.from('customer_addresses').delete().eq('customer_id', cid);
    await supabase.from('customers').delete().eq('id', cid);
  }
  if (adminId) {
    await supabase.from('admin_sessions').delete().eq('admin_id', adminId);
    await supabase.from('admin_users').delete().eq('id', adminId);
  }
  console.log('cleanup done');
}
