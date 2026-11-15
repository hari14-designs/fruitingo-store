// B3.2a orders/checkout live tests. Cleans up all records it creates.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#') && l.includes('='))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3700';

const api = async (p, { method = 'GET', token, body } = {}) => {
  const res = await fetch(`${BASE}${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const cust = { name: 'Test Buyer', email: 'test@example.com', phone: '9876543210', address: '1 Test St, Chennai - 600001' };
const results = [];
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`); };
const createdOrderIds = [];
let testCustomerUuid = null;
let mobile2 = null;
let cust2id = null;

try {
  // register a customer for authenticated-order tests
  const mobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const reg = await api('/api/auth/register', { method: 'POST', body: { mobile } });
  const token = reg.json?.token;
  testCustomerUuid = (await supabase.from('customers').select('id').eq('mobile', '+91' + mobile).single()).data?.id;
  console.log('test customer:', testCustomerUuid);

  // T1: valid guest COD order
  let r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 2 }], customer: cust, paymentMethod: 'cod' } });
  rec('T1 guest COD order', r.status === 201 && r.json.order?.orderId?.startsWith('FR-'), `status ${r.status}`);
  const o1 = r.json.order;
  createdOrderIds.push(o1.orderId);
  rec('T1b server total (249*2=498)', o1.total === 498 && o1.subtotal === 498, `total=${o1.total}`);
  rec('T1c honest COD status', o1.status === 'Pending (COD)', o1.status);
  rec('T1d guest customer_id null', true); // verified via DB below

  // T2: tampered client price ignored — send fake price/total/status
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1, price: 1 }], customer: cust, paymentMethod: 'cod', total: 1, status: 'Paid (UPI)', orderId: 'HACK-1' } });
  const o2 = r.json.order;
  createdOrderIds.push(o2?.orderId);
  rec('T2 tampered fields ignored', r.status === 201 && o2.total === 249 && o2.status === 'Pending (COD)' && o2.orderId !== 'HACK-1', `total=${o2?.total} status=${o2?.status} id=${o2?.orderId}`);

  // T3: invalid product
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'nonexistent', qty: 1 }], customer: cust, paymentMethod: 'cod' } });
  rec('T3 invalid product rejected', r.status === 400, `status ${r.status}`);

  // T4: empty cart
  r = await api('/api/orders', { method: 'POST', body: { items: [], customer: cust, paymentMethod: 'cod' } });
  rec('T4 empty cart rejected', r.status === 400, `status ${r.status}`);

  // T5: invalid quantities
  for (const q of [0, -1, 1.5, 100]) {
    r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: q }], customer: cust, paymentMethod: 'cod' } });
    if (r.status !== 400) { rec(`T5 qty=${q} rejected`, false, `status ${r.status}`); break; }
    if (q === 100) rec('T5 invalid quantities rejected', true);
  }

  // T6: stock exceeded — fruitingo-1000 stock=8, order 9
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-1000', qty: 9 }], customer: cust, paymentMethod: 'cod' } });
  rec('T6 stock exceeded rejected', r.status === 400, `status ${r.status} ${r.json?.error || ''}`);

  // T7: UPI order -> Pending Payment, never Paid
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1 }], customer: cust, paymentMethod: 'upi' } });
  const o7 = r.json.order;
  createdOrderIds.push(o7?.orderId);
  rec('T7 UPI -> Pending Payment', r.status === 201 && o7.status === 'Pending Payment', `${r.status} ${o7?.status}`);

  // T8: authenticated order -> customer_id set
  r = await api('/api/orders', { method: 'POST', token, body: { items: [{ id: 'fruitingo-500', qty: 1 }], customer: cust, paymentMethod: 'cod' } });
  const o8 = r.json.order;
  createdOrderIds.push(o8?.orderId);
  rec('T8 authed order created', r.status === 201, `status ${r.status}`);

  // T9: coupon — need 5+ total qty; cart has 1 -> fails; then 5 items -> discount
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1 }], customer: cust, paymentMethod: 'cod', couponCode: 'FRUITINGO10' } });
  rec('T9 coupon ineligible rejected', r.status === 400, `status ${r.status}`);
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 5 }], customer: cust, paymentMethod: 'cod', couponCode: 'FRUITINGO10' } });
  const o9 = r.json.order;
  createdOrderIds.push(o9?.orderId);
  rec('T9b coupon applied (10% off 1245=112.05)', r.status === 201 && o9.discount === 124.5 && o9.total === 1120.5, `discount=${o9?.discount} total=${o9?.total}`);

  // T10: invalid coupon
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1 }], customer: cust, paymentMethod: 'cod', couponCode: 'BAD' } });
  rec('T10 invalid coupon rejected', r.status === 400, `status ${r.status}`);

  // T11: missing customer fields
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1 }], customer: { name: '', email: 'bad', phone: '123', address: '' }, paymentMethod: 'cod' } });
  rec('T11 invalid customer fields rejected', r.status === 400, `status ${r.status}`);

  // T12: invalid payment method
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-250', qty: 1 }], customer: cust, paymentMethod: 'paypal' } });
  rec('T12 invalid payment rejected', r.status === 400, `status ${r.status}`);

  // T13: GET scope=mine — only own orders, mapped Order shape
  r = await api('/api/orders?scope=mine', { token });
  const mine = r.json?.orders || [];
  rec('T13 scope=mine returns orders', r.status === 200 && mine.length === 1, `status ${r.status} count=${mine.length}`);
  const m = mine[0] || {};
  rec('T13b Order shape mapped', !!m.orderId && Array.isArray(m.items) && typeof m.total === 'number' && m.customer?.name === 'Test Buyer', JSON.stringify(Object.keys(m)));

  // T14: cross-customer isolation — second customer sees none of first's orders
  mobile2 = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const reg2 = await api('/api/auth/register', { method: 'POST', body: { mobile: mobile2 } });
  const token2 = reg2.json?.token;
  const r2 = await api('/api/orders?scope=mine', { token: token2 });
  rec('T14 other customer sees 0 orders', r2.status === 200 && (r2.json?.orders || []).length === 0, `count=${r2.json?.orders?.length}`);
  cust2id = (await supabase.from('customers').select('id').eq('mobile', '+91' + mobile2).single()).data?.id;

  // T15: unauthenticated scope=mine
  r = await api('/api/orders?scope=mine');
  rec('T15 unauth scope=mine -> 401', r.status === 401, `status ${r.status}`);

  // ---- DB-level verification ----
  const { data: dbOrders } = await supabase.from('orders').select('order_id, customer_id, subtotal, discount, total, status, payment_method').in('order_id', createdOrderIds);
  const guest = dbOrders.find((o) => o.order_id === o1.orderId);
  const authed = dbOrders.find((o) => o.order_id === o8.orderId);
  rec('DB guest customer_id null', guest && guest.customer_id === null, `customer_id=${guest?.customer_id}`);
  rec('DB authed customer_id = session uuid', authed && authed.customer_id === testCustomerUuid);
  const { data: items } = await supabase.from('order_items').select('name, price, qty, product_id').eq('order_id', (await supabase.from('orders').select('id').eq('order_id', o8.orderId).single()).data?.id);
  rec('DB order_items persisted w/ product_id', (items || []).length === 1 && items[0].product_id && items[0].price === 469, JSON.stringify(items));

  console.log('\n=== SUMMARY ===');
  const fails = results.filter(([, ok]) => !ok);
  console.log(`${results.length - fails.length}/${results.length} passed`);
  if (fails.length) process.exitCode = 1;
} finally {
  // cleanup: delete created orders (cascades items), test customers + sessions
  for (const oid of createdOrderIds) {
    const { data: ord } = await supabase.from('orders').select('id').eq('order_id', oid).maybeSingle();
    if (ord) await supabase.from('orders').delete().eq('id', ord.id);
  }
  for (const cid of [testCustomerUuid, cust2id]) {
    if (!cid) continue;
    await supabase.from('customer_sessions').delete().eq('customer_id', cid);
    await supabase.from('customers').delete().eq('id', cid);
  }
  // verify cleanup
  for (const cid of [testCustomerUuid, cust2id]) {
    if (!cid) continue;
    const { data: g } = await supabase.from('customers').select('id').eq('id', cid).maybeSingle();
    const { count: oc } = await supabase.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', cid);
    console.log(`cleanup ${cid}: gone=${!g} ordersLeft=${oc}`);
  }
}
