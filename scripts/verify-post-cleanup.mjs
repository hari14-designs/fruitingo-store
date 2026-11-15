// Post-cleanup verification: set-default still works, then removes its own temp customer.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#') && l.includes('='))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3800';

const api = async (p, { method = 'GET', token, body } = {}) => {
  const res = await fetch(`${BASE}${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
};

const mobile = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
const reg = await api('/api/auth/register', { method: 'POST', body: { mobile } });
const token = reg.json?.token;
console.log('register:', reg.status, 'token:', !!token);
if (!token) process.exit(1);
const customerUuid = reg.json.customer?.id || reg.json.customer?.customerId;
// need uuid — fetch via session? mapCustomer may expose id. Check:
console.log('customer obj keys:', Object.keys(reg.json.customer || {}));

const mkAddr = async (name) => (await api('/api/account/addresses', { method: 'POST', token, body: { name, phone: '9876543210', street: '1 St', city: 'Chennai', district: 'Chennai', state: 'TN', pincode: '600001' } })).json.address;
const a1 = await mkAddr('Verify A');
const a2 = await mkAddr('Verify B');
console.log('addresses:', a1.id, a2.id);

await api(`/api/account/addresses/${a1.id}`, { method: 'PATCH', token, body: { isDefault: true } });
const r2 = await api(`/api/account/addresses/${a2.id}`, { method: 'PATCH', token, body: { isDefault: true } });
const list = (await api('/api/account/addresses', { token })).json.addresses;
const defs = list.filter((a) => a.isDefault);
const a1row = list.find((a) => a.id === a1.id);
console.log('set-default a2:', r2.status, '| a1.isDefault:', a1row?.isDefault, '| defaultCount:', defs.length, '| a2.isDefault:', defs[0]?.id === a2.id);
console.log(r2.status === 200 && a1row?.isDefault === false && defs.length === 1 && defs[0].id === a2.id ? 'VERIFY PASS' : 'VERIFY FAIL');

// cleanup this temp customer
const { data: cust } = await supabase.from('customers').select('id').eq('mobile', '+91' + mobile).single();
if (cust) {
  await supabase.from('customer_sessions').delete().eq('customer_id', cust.id);
  await supabase.from('customer_addresses').delete().eq('customer_id', cust.id);
  await supabase.from('customers').delete().eq('id', cust.id);
  console.log('temp verify customer deleted:', cust.id);
}
