// B3.1 test-data cleanup — deletes ONLY the two verified test customers
// created by scripts/test-set-default.mjs, plus their related rows.
// Usage: node scripts/cleanup-b31-tests.mjs [--delete]
// Without --delete: inspect only (dry run).

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')];
    }),
);
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Address IDs printed by the B3.1 test run — these are the verification anchor.
const TEST_ADDRESS_IDS = [
  'b4ce0bcc-7485-4be8-bb14-22bdd6ace0b4',
  '4149442d-ce4c-4a42-962f-eab19e4f616c',
  '1bbc26b7-7914-4700-93d0-d852a68ff6f9',
];
// Verification anchors (registration is passwordless — password_hash is null):
//  - owns the exact address IDs printed by the B3.1 test run
//  - mobile matches the test generator pattern: +91 followed by 10 digits starting with 9
//  - created within the B3.1 test window (2026-11-15 ~14:45 UTC)
//  - test address names present (Home A / Office B / Other Cust)
const TEST_MOBILE_RE = /^\+919\d{9}$/;
const TEST_WINDOW_START = Date.parse('2026-11-15T14:40:00Z');
const TEST_WINDOW_END = Date.parse('2026-11-15T15:00:00Z');
const TEST_ADDR_NAMES = new Set(['Home A', 'Office B', 'Other Cust']);

const doDelete = process.argv.includes('--delete');

// 1. Find the customers that own the test addresses.
const { data: addrRows, error: addrErr } = await supabase
  .from('customer_addresses').select('id, customer_id, name').in('id', TEST_ADDRESS_IDS);
if (addrErr) { console.error('address lookup failed:', addrErr.message); process.exit(1); }
console.log('test addresses found:', addrRows.length);

const customerIds = [...new Set(addrRows.map((a) => a.customer_id))];
console.log('candidate customer ids:', customerIds);

// 2. Verify each candidate is a B3.1 test customer.
const verified = [];
for (const cid of customerIds) {
  const { data: c } = await supabase.from('customers')
    .select('id, customer_id, mobile, display_name, created_at').eq('id', cid).single();
  if (!c) { console.log(`customer ${cid}: NOT FOUND — skipping`); continue; }

  const { data: addrs } = await supabase.from('customer_addresses')
    .select('id, name').eq('customer_id', cid);
  const ownsTestAddr = (addrs || []).some((a) => TEST_ADDRESS_IDS.includes(a.id));
  const testNames = (addrs || []).filter((a) => TEST_ADDR_NAMES.has(a.name)).length;
  const created = Date.parse(c.created_at);
  const checks = {
    ownsTestAddress: ownsTestAddr,
    mobilePattern: TEST_MOBILE_RE.test(c.mobile),
    createdInWindow: created >= TEST_WINDOW_START && created <= TEST_WINDOW_END,
    testAddrNames: testNames,
    totalAddresses: (addrs || []).length,
  };
  const ok = ownsTestAddr && checks.mobilePattern && checks.createdInWindow && testNames >= 1;
  console.log(`customer ${c.id}: mobile=${c.mobile} created=${c.created_at}`);
  console.log(`  checks: ${JSON.stringify(checks)} -> ${ok ? 'VERIFIED TEST CUSTOMER' : 'NOT VERIFIED — will NOT delete'}`);
  if (ok) verified.push(c);
}

if (verified.length === 0) { console.log('No verified test customers. Nothing to do.'); process.exit(0); }

// 3. Inventory related records before deleting.
for (const c of verified) {
  const [addr, sess, ord, notif] = await Promise.all([
    supabase.from('customer_addresses').select('id', { count: 'exact', head: true }).eq('customer_id', c.id),
    supabase.from('customer_sessions').select('id', { count: 'exact', head: true }).eq('customer_id', c.id),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', c.id),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('customer_id', c.id),
  ]);
  console.log(`\n${c.id} (${c.mobile}): addresses=${addr.count} sessions=${sess.count} orders=${ord.count} notifications=${notif.count}`);
  if ((ord.count ?? 0) > 0) console.log('  !! customer has orders — orders.customer_id is ON DELETE SET NULL, safe but flagging');
}

if (!doDelete) { console.log('\nDRY RUN — re-run with --delete to remove.'); process.exit(0); }

// 4. Delete (FK-safe order; cascades also cover addresses/sessions/notifications).
for (const c of verified) {
  await supabase.from('customer_sessions').delete().eq('customer_id', c.id);
  await supabase.from('notifications').delete().eq('customer_id', c.id);
  await supabase.from('customer_addresses').delete().eq('customer_id', c.id);
  const { error } = await supabase.from('customers').delete().eq('id', c.id);
  console.log(`deleted customer ${c.id}: ${error ? 'FAILED ' + error.message : 'ok'}`);
}

// 5. Verify removal.
for (const c of verified) {
  const { data: gone } = await supabase.from('customers').select('id').eq('id', c.id).maybeSingle();
  const { count: addrLeft } = await supabase.from('customer_addresses').select('id', { count: 'exact', head: true }).eq('customer_id', c.id);
  const { count: sessLeft } = await supabase.from('customer_sessions').select('id', { count: 'exact', head: true }).eq('customer_id', c.id);
  console.log(`verify ${c.id}: customerGone=${!gone} addressesLeft=${addrLeft} sessionsLeft=${sessLeft}`);
}
console.log('\nCleanup complete.');
