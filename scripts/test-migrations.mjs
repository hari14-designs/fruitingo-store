// Post-migration verification: wishlist, idempotency, stock RPC, rate limits,
// permissions/RLS, regression. Self-cleaning.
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
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3900';

const api = async (p, { method = 'GET', token, body } = {}) => {
  const res = await fetch(`${BASE}${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const cust = { name: 'Mig Buyer', email: 'm@example.com', phone: '9876512345', address: '9 Road, Delhi - 110001' };
const results = [];
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`); };

const orderIds = [];
let custUuid = null, mobile, adminId = null, okMobile = null;
const hashPw = (pw) => { const s = randomBytes(16).toString('hex'); return s + ':' + scryptSync(pw, s, 64).toString('hex'); };

async function stockOf(legacyId) {
  const { data } = await supabase.from('products').select('stock_quantity').eq('legacy_id', legacyId).single();
  return data?.stock_quantity;
}
async function orderCount() {
  const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true });
  return count;
}

try {
  // ---------- setup ----------
  mobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const reg = await api('/api/auth/register', { method: 'POST', body: { mobile } });
  const token = reg.json?.token;
  custUuid = (await supabase.from('customers').select('id').eq('mobile', '+91' + mobile).single()).data?.id;
  const uname = 'tmp_admin_' + Date.now();
  const { data: adm } = await supabase.from('admin_users').insert({ username: uname, password_hash: hashPw('tmpadmin123') }).select('id').single();
  adminId = adm?.id;
  console.log('setup: customer', custUuid, 'admin', adminId);

  // ================= WISHLIST =================
  let r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: [
    { id: 'fruitingo-250', name: 'Nendran 250g', price: 249, image: '/images/fruitingo_product.jpg', weight: '250g' },
    { id: 'fruitingo-250', name: 'DUPLICATE', price: 1 }, // duplicate id -> dedupe
  ] } });
  rec('W1 wishlist save', r.status === 200 && r.json.wishlist?.length === 1, `status ${r.status}`);
  r = await api('/api/account/wishlist', { token });
  rec('W2 wishlist load', r.status === 200 && r.json.wishlist?.[0]?.id === 'fruitingo-250' && r.json.wishlist[0].name === 'Nendran 250g', JSON.stringify(r.json?.wishlist));
  // remove -> empty
  r = await api('/api/account/wishlist', { method: 'PATCH', token, body: { wishlist: [] } });
  rec('W3 wishlist clear', r.status === 200 && r.json.wishlist?.length === 0);
  r = await api('/api/account/wishlist', { token });
  rec('W4 wishlist persisted empty', r.status === 200 && r.json.wishlist?.length === 0);
  // invalid payloads
  for (const [name, body, expect] of [
    ['non-array', { wishlist: 'x' }, 400],
    ['bad price', { wishlist: [{ id: 'fruitingo-250', name: 'x', price: -1 }] }, 400],
    ['missing name', { wishlist: [{ id: 'fruitingo-250', price: 1 }] }, 400],
    ['unknown product', { wishlist: [{ id: 'ghost', name: 'x', price: 1 }] }, 400],
    ['unauth', null, 401],
  ]) {
    const rr = name === 'unauth'
      ? await api('/api/account/wishlist', { method: 'PATCH', body })
      : await api('/api/account/wishlist', { method: 'PATCH', token, body });
    rec(`W5 ${name} -> ${expect}`, rr.status === expect, `got ${rr.status}`);
  }

  // ================= IDEMPOTENCY =================
  const idem = 'idem-' + Date.now();
  const payload = { items: [{ id: 'fruitingo-250', qty: 1 }], customer: cust, paymentMethod: 'cod', idempotencyKey: idem };
  const before = await orderCount();
  const [i1, i2] = await Promise.all([
    api('/api/orders', { method: 'POST', token, body: payload }),
    api('/api/orders', { method: 'POST', token, body: payload }),
  ]);
  const idemOrderId = i1.json?.order?.orderId || i2.json?.order?.orderId;
  orderIds.push(idemOrderId);
  const after = await orderCount();
  rec('I1 concurrent same-key -> both 201', i1.status === 201 && i2.status === 201, `${i1.status}/${i2.status}`);
  rec('I2 same orderId returned', i1.json?.order?.orderId === i2.json?.order?.orderId, `${i1.json?.order?.orderId} vs ${i2.json?.order?.orderId}`);
  rec('I3 exactly one order created', after - before === 1, `delta=${after - before}`);
  // sequential replay
  r = await api('/api/orders', { method: 'POST', token, body: payload });
  rec('I4 sequential replay same order', r.status === 201 && r.json.order.orderId === idemOrderId, r.json.order?.orderId);
  const after2 = await orderCount();
  rec('I5 still one order', after2 === after, `delta=${after2 - after}`);

  // ================= STOCK RPC (direct) =================
  const s250before = await stockOf('fruitingo-250');
  const s1000before = await stockOf('fruitingo-1000');
  // rollback test: one valid + one qty-exceeding item -> whole tx fails
  const bad = await supabase.rpc('place_order', {
    p_customer: custUuid, p_name: 'X', p_email: 'x@x.com', p_phone: '9876500000', p_address: 'a',
    p_items: [{ legacy_id: 'fruitingo-250', qty: 1 }, { legacy_id: 'fruitingo-1000', qty: 999 }],
    p_payment_method: 'Cash on Delivery', p_status: 'Pending (COD)', p_discount_percent: 0, p_idempotency_key: null,
  });
  rec('S1 RPC rejects oversize qty', !!bad.error, bad.error?.message || 'no error');
  rec('S2 stock unchanged after rollback', (await stockOf('fruitingo-250')) === s250before && (await stockOf('fruitingo-1000')) === s1000before);
  // invalid product in RPC
  const badp = await supabase.rpc('place_order', {
    p_customer: custUuid, p_name: 'X', p_email: 'x@x.com', p_phone: '9876500000', p_address: 'a',
    p_items: [{ legacy_id: 'ghost-product', qty: 1 }],
    p_payment_method: 'Cash on Delivery', p_status: 'Pending (COD)', p_discount_percent: 0, p_idempotency_key: null,
  });
  rec('S3 RPC rejects unknown product', !!badp.error);

  // oversell via API: set fruitingo-1000 stock=3, two concurrent qty-2 orders -> one wins
  await supabase.from('products').update({ stock_quantity: 3 }).eq('legacy_id', 'fruitingo-1000');
  const oBefore = await orderCount();
  const ocust = { name: 'Race', email: 'r@x.com', phone: '9876599999', address: 'a' };
  const [o1, o2] = await Promise.all([
    api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-1000', qty: 2 }], customer: ocust, paymentMethod: 'cod' } }),
    api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-1000', qty: 2 }], customer: ocust, paymentMethod: 'cod' } }),
  ]);
  const oAfter = await orderCount();
  const statuses = [o1.status, o2.status].sort().join('/');
  orderIds.push(o1.json?.order?.orderId, o2.json?.order?.orderId);
  rec('S4 concurrent oversell: one 201 one 4xx', statuses === '201/400' || statuses === '400/201', statuses);
  rec('S5 only one order persisted', oAfter - oBefore === 1, `delta=${oAfter - oBefore}`);
  rec('S6 stock decremented exactly once', (await stockOf('fruitingo-1000')) === 1, `stock=${await stockOf('fruitingo-1000')}`);
  // sequential order now fails (stock=1 < qty2)
  r = await api('/api/orders', { method: 'POST', body: { items: [{ id: 'fruitingo-1000', qty: 2 }], customer: ocust, paymentMethod: 'cod' } });
  rec('S7 post-sale order rejected', r.status === 400, `status ${r.status}`);
  // restore stock
  await supabase.from('products').update({ stock_quantity: s1000before }).eq('legacy_id', 'fruitingo-1000');
  rec('S8 stock restored', (await stockOf('fruitingo-1000')) === s1000before);

  // ================= PERMISSIONS / RLS =================
  const anonRpc = await anon.rpc('place_order', {
    p_customer: null, p_name: 'x', p_email: 'x', p_phone: '1', p_address: 'a',
    p_items: [{ legacy_id: 'fruitingo-250', qty: 1 }], p_payment_method: 'x', p_status: 'x',
    p_discount_percent: 0, p_idempotency_key: null,
  });
  rec('P1 anon cannot execute place_order', !!anonRpc.error, anonRpc.error?.message?.slice(0, 80));
  const anonRpc2 = await anon.rpc('set_default_address', { p_customer: custUuid, p_address: '00000000-0000-0000-0000-000000000000' });
  rec('P2 anon cannot execute set_default_address', !!anonRpc2.error);
  const { data: directRead } = await anon.from('customer_addresses').select('id').limit(1);
  rec('P3 anon direct table read denied/empty', !directRead || directRead.length === 0);

  // ================= RATE LIMITING =================
  const rlMobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  // seed 10 failed attempts directly
  await supabase.from('login_attempts').insert(
    Array.from({ length: 10 }, () => ({ subject: 'customer_login', key: `customer:+91${rlMobile}` })),
  );
  r = await api('/api/auth/login', { method: 'POST', body: { mobile: rlMobile } });
  rec('R1 customer login -> 429 after 10 failures', r.status === 429, `status ${r.status} ${r.json?.error || ''}`);
  // unregistered mobile also counts — verify a DIFFERENT mobile still works (register one)
  okMobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  await api('/api/auth/register', { method: 'POST', body: { mobile: okMobile } });
  r = await api('/api/auth/login', { method: 'POST', body: { mobile: okMobile } });
  rec('R2 other mobile unaffected', r.status === 200, `status ${r.status}`);
  // clear attempts -> login path unblocked for that mobile (still unregistered -> 404 not 429)
  await supabase.from('login_attempts').delete().eq('subject', 'customer_login').eq('key', `customer:+91${rlMobile}`);
  r = await api('/api/auth/login', { method: 'POST', body: { mobile: rlMobile } });
  rec('R3 limit resets after window/clear', r.status === 404, `status ${r.status}`);

  // admin rate limit
  await supabase.from('login_attempts').insert(
    Array.from({ length: 10 }, () => ({ subject: 'admin_login', key: 'admin:' + uname.toLowerCase() })),
  );
  r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'wrong' } });
  rec('R4 admin login -> 429 after 10 failures', r.status === 429, `status ${r.status}`);
  await supabase.from('login_attempts').delete().eq('subject', 'admin_login').eq('key', 'admin:' + uname.toLowerCase());
  r = await api('/api/admin/login', { method: 'POST', body: { username: uname, password: 'tmpadmin123' } });
  rec('R5 admin login works after clear', r.status === 200, `status ${r.status}`);

  // ================= REGRESSION =================
  r = await api('/api/account/profile', { token });
  rec('G1 profile', r.status === 200);
  r = await api('/api/account/addresses', { method: 'POST', token, body: { name: 'H', phone: '9876512345', street: 's', city: 'c', district: 'd', state: 'st', pincode: '110001' } });
  rec('G2 address add', r.status === 200, `status ${r.status}`);
  r = await api('/api/orders?scope=mine', { token });
  rec('G3 order history', r.status === 200 && (r.json?.orders || []).length >= 1, `count=${r.json?.orders?.length}`);
  r = await api('/api/account/notifications', { token });
  rec('G4 notifications', r.status === 200);
  r = await api('/api/products');
  rec('G5 products API', r.status === 200);

  console.log('\n=== SUMMARY ===');
  const fails = results.filter(([, ok]) => !ok);
  console.log(`${results.length - fails.length}/${results.length} passed`);
  if (fails.length) process.exitCode = 1;
} finally {
  for (const oid of orderIds.filter(Boolean)) {
    const { data: ord } = await supabase.from('orders').select('id').eq('order_id', oid).maybeSingle();
    if (ord) await supabase.from('orders').delete().eq('id', ord.id);
  }
  await supabase.from('login_attempts').delete().like('key', '%');
  if (custUuid) {
    await supabase.from('customer_sessions').delete().eq('customer_id', custUuid);
    await supabase.from('customer_addresses').delete().eq('customer_id', custUuid);
    await supabase.from('customers').delete().eq('id', custUuid);
  }
  // okMobile customer cleanup — find by recent register? it was registered; delete it too
  if (okMobile) {
    const { data: leftover } = await supabase.from('customers').select('id').eq('mobile', '+91' + okMobile);
    for (const c of leftover || []) {
      await supabase.from('customer_sessions').delete().eq('customer_id', c.id);
      await supabase.from('customers').delete().eq('id', c.id);
    }
  }
  if (adminId) {
    await supabase.from('admin_sessions').delete().eq('admin_id', adminId);
    await supabase.from('admin_users').delete().eq('id', adminId);
  }
  await supabase.from('products').update({ stock_quantity: 8 }).eq('legacy_id', 'fruitingo-1000');
  console.log('cleanup done');
}
