// B3.1 set-default live tests — run: node scripts/test-set-default.mjs
const BASE = process.env.BASE || 'http://localhost:3500';
const mob = () => '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}

async function register(mobile) {
  const r = await api('/api/auth/register', { method: 'POST', body: { mobile, password: 'testpass123' } });
  if (r.status !== 200 && r.status !== 201) throw new Error('register failed ' + r.status + ' ' + JSON.stringify(r.json));
  // login to get session token
  const l = await api('/api/auth/login', { method: 'POST', body: { mobile, password: 'testpass123' } });
  const token = l.json?.token || l.json?.session?.token || l.json?.data?.token;
  if (!token) {
    // maybe cookie-based; try me with cookie? print response shape
    console.log('login resp keys:', Object.keys(l.json || {}));
    throw new Error('no token in login response');
  }
  return token;
}

async function addAddr(token, name) {
  const r = await api('/api/account/addresses', { method: 'POST', token, body: { name, phone: '9876543210', street: '1 Test St', city: 'Chennai', district: 'Chennai', state: 'TN', pincode: '600001' } });
  if (r.status !== 200) throw new Error('addAddr ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json.address;
}

async function list(token) { return api('/api/account/addresses', { token }); }
async function setDefault(token, id) { return api(`/api/account/addresses/${id}`, { method: 'PATCH', token, body: { isDefault: true } }); }

const results = [];
const rec = (name, ok, detail = '') => { results.push([name, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

// --- Setup ---
const m1 = mob(), m2 = mob();
const t1 = await register(m1);
const t2 = await register(m2);
console.log('customers registered');

const a1 = await addAddr(t1, 'Home A');
const a2 = await addAddr(t1, 'Office B');
const a3other = await addAddr(t2, 'Other Cust');
console.log('addresses:', a1.id, a2.id, a3other.id);

// Test 1+2+3: set a1 default, then a2 default -> a1 cleared, exactly one default
let r = await setDefault(t1, a1.id);
rec('T1 set a1 default', r.status === 200, `status ${r.status}`);
r = await setDefault(t1, a2.id);
rec('T1b set a2 default', r.status === 200, `status ${r.status}`);
let listRes = await list(t1);
let addrs = listRes.json.addresses;
const defCount = addrs.filter(a => a.isDefault).length;
const a1row = addrs.find(a => a.id === a1.id);
const a2row = addrs.find(a => a.id === a2.id);
rec('T2 previous default cleared', a1row && a1row.isDefault === false);
rec('T3 exactly one default', defCount === 1 && a2row.isDefault === true, `defaults=${defCount}`);

// Test 4: non-existent address id -> rejection, default unchanged
const fakeId = '00000000-0000-0000-0000-000000000000';
r = await setDefault(t1, fakeId);
listRes = await list(t1);
addrs = listRes.json.addresses;
rec('T4 non-existent rejected', r.status !== 200, `status ${r.status}`);
rec('T4b default unchanged', addrs.filter(a => a.isDefault).length === 1 && addrs.find(a => a.id === a2.id).isDefault === true);

// Test 5: other customer's address -> rejection, no changes
r = await setDefault(t1, a3other.id);
listRes = await list(t1);
addrs = listRes.json.addresses;
const otherList = await list(t2);
const otherDef = otherList.json.addresses.filter(a => a.isDefault).length;
rec('T5 foreign address rejected', r.status === 404 || r.status === 400, `status ${r.status}`);
rec('T5b no changes (mine)', addrs.filter(a => a.isDefault).length === 1 && addrs.find(a => a.id === a2.id).isDefault === true);
rec('T5c no changes (theirs)', otherDef === 0);

// Test 6: two concurrent set-default for same customer
const [c1, c2] = await Promise.all([setDefault(t1, a1.id), setDefault(t1, a2.id)]);
listRes = await list(t1);
addrs = listRes.json.addresses;
const dc = addrs.filter(a => a.isDefault).length;
rec('T6 concurrent set-default', c1.status === 200 && c2.status === 200, `statuses ${c1.status}/${c2.status}`);
rec('T6b still exactly one default', dc === 1, `defaults=${dc}`);

// Test 7: concurrent delete of target while setting default
// pick a fresh address, fire delete + setDefault concurrently
const a4 = await addAddr(t1, 'Temp D');
const [delRes, setRes] = await Promise.all([
  api(`/api/account/addresses/${a4.id}`, { method: 'DELETE', token: t1 }),
  setDefault(t1, a4.id),
]);
listRes = await list(t1);
addrs = listRes.json.addresses;
const dc7 = addrs.filter(a => a.isDefault).length;
const a4gone = !addrs.find(a => a.id === a4.id);
// Consistent end states: either delete won (a4 gone, set failed, old default intact)
// or set won then delete removed it (a4 gone, possibly zero defaults) — must never
// have a4 present with isDefault true, and never >1 default.
const a4presentDefault = addrs.find(a => a.id === a4.id && a.isDefault);
rec('T7 no inconsistent state', dc7 <= 1 && !a4presentDefault && a4gone,
  `statuses del=${delRes.status} set=${setRes.status} defaults=${dc7} a4gone=${a4gone}`);

// Test 8: unauthenticated
r = await api('/api/account/addresses', {});
rec('T8 unauth GET rejected', r.status === 401, `status ${r.status}`);
r = await api(`/api/account/addresses/${a1.id}`, { method: 'PATCH', body: { isDefault: true } });
rec('T8b unauth PATCH rejected', r.status === 401, `status ${r.status}`);

console.log('\n=== SUMMARY ===');
const fails = results.filter(([, ok]) => !ok);
console.log(`${results.length - fails.length}/${results.length} passed`);
if (fails.length) process.exitCode = 1;
