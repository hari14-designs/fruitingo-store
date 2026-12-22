// E2E tests for Fruity AI account-based conversation memory.
// Creates dedicated test customers, exercises the full lifecycle, and
// cleans up everything it creates. No real customer accounts touched.
// Usage: `npm run dev` on :3000, then `node scripts/test-chat-e2e.mjs`

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#') && l.includes('='))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE || 'http://localhost:3000';
const COOKIE = 'fg_customer_session';

const results = [];
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Local DNS to *.supabase.co is intermittent — retry transient failures.
async function api(p, { method = 'GET', token, body, retries = 3 } = {}) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`${BASE}${p}`, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(token ? { cookie: `${COOKIE}=${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const out = { status: res.status, json: await res.json().catch(() => null) };
      // Rate limit is 8 chat req/min per IP — the suite exceeds it, so wait
      // out the window and retry rather than failing on 429.
      if (p === '/api/chat' && method === 'POST' && out.status === 429 && i < retries - 1) {
        console.log('        (429 rate limit — waiting 65s)');
        await sleep(65_000);
        continue;
      }
      // Gemini occasionally returns transient "high demand" → route 500. Retry once.
      if (p === '/api/chat' && method === 'POST' && out.status === 500 && i < retries - 1) {
        await sleep(2000);
        continue;
      }
      return out;
    } catch (e) {
      if (i === retries - 1) throw e;
      await sleep(1000 * (i + 1));
    }
  }
}

// Retry a supabase-js query until it returns data or attempts run out.
async function sbQuery(fn, retries = 4) {
  for (let i = 0; i < retries; i++) {
    const { data, error } = await fn();
    if (!error && data !== null && data !== undefined) return data;
    if (i === retries - 1) return data;
    await sleep(1000 * (i + 1));
  }
  return null;
}

// Gemini occasionally returns transient "high demand" 500s — retry once.
const chat = async (token, body) => {
  let r = await api('/api/chat', { method: 'POST', token, body });
  if (r.status === 500) {
    await sleep(2000);
    r = await api('/api/chat', { method: 'POST', token, body });
  }
  return r;
};

const randMobile = () => '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
const createdCustomerIds = [];

async function register(name) {
  const mobile = randMobile();
  // register may 503 on transient Supabase DNS failure — retry with a new mobile each time
  let r = null;
  for (let i = 0; i < 4; i++) {
    r = await api('/api/auth/register', { method: 'POST', body: { mobile, displayName: name } });
    if (r.json?.success) break;
    await sleep(1500 * (i + 1));
  }
  if (!r.json?.success) throw new Error(`register failed: ${JSON.stringify(r.json)}`);
  const data = await sbQuery(() => supabase.from('customers').select('id').eq('mobile', '+91' + mobile).single());
  if (!data?.id) throw new Error('customer lookup failed after register');
  createdCustomerIds.push(data.id);
  return { token: r.json.token, uuid: data.id };
}

const dbConvos = (uuid) => sbQuery(() => supabase.from('chat_conversations').select('id').eq('customer_id', uuid)).then((d) => ({ data: d }));
const dbMsgs = (convId) => sbQuery(() => supabase.from('chat_messages').select('id, role').eq('conversation_id', convId)).then((d) => ({ data: d }));

try {
  console.log(`E2E chat memory tests against ${BASE}\n`);

  // remove orphans from previous failed runs (test display names only)
  const orphans = await sbQuery(() => supabase.from('customers').select('id').in('display_name', ['Chat Test A', 'Chat Test B']));
  for (const o of orphans || []) {
    await supabase.from('customer_sessions').delete().eq('customer_id', o.id);
    await supabase.from('customers').delete().eq('id', o.id);
  }
  if ((orphans || []).length) console.log(`pre-cleanup: removed ${orphans.length} orphan test customer(s)`);

  // ---------- Customer A ----------
  const A = await register('Chat Test A');
  console.log('customer A registered (uuid withheld)');

  // 1-2. Send first message → conversation + messages persisted
  let r = await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'What is Fruitingo banana powder?' } });
  rec('A1 chat success', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  rec('A2 memory=saved', r.json?.memory === 'saved', `memory=${r.json?.memory}`);
  const convId = r.json?.conversationId;
  rec('A3 conversationId returned', typeof convId === 'string' && convId.length === 36, convId);
  rec('A4 reply present', typeof r.json?.reply === 'string' && r.json.reply.length > 10);

  // 3-4. Verify DB rows
  const { data: convos } = await dbConvos(A.uuid);
  rec('A5 conversation row in DB', (convos || []).length === 1 && convos[0].id === convId,
    `rows=${(convos || []).length}`);
  const { data: msgs } = await dbMsgs(convId);
  rec('A6 user+assistant messages stored', (msgs || []).length === 2 &&
    msgs.some((m) => m.role === 'user') && msgs.some((m) => m.role === 'assistant'),
    `rows=${(msgs || []).length}`);

  // 5. List conversations via API
  r = await api('/api/chat/conversations', { token: A.token });
  rec('A7 list returns conversation', r.status === 200 && r.json?.conversations?.some((c) => c.id === convId),
    `status ${r.status} count=${r.json?.conversations?.length}`);

  // 6. Reopen → messages load
  r = await api(`/api/chat/conversations/${convId}`, { token: A.token });
  rec('A8 reopen returns messages', r.status === 200 && (r.json?.messages || []).length === 2,
    `status ${r.status} msgs=${r.json?.messages?.length}`);
  rec('A9 message roles correct',
    r.json?.messages?.[0]?.role === 'user' && r.json?.messages?.[1]?.role === 'assistant');

  // 7. Second message appends to same conversation
  r = await api('/api/chat', {
    method: 'POST', token: A.token,
    body: { message: 'How do I prepare porridge?', conversationId: convId },
  });
  rec('A10 second chat success', r.status === 200 && r.json?.success === true);
  rec('A11 same conversationId kept', r.json?.conversationId === convId, r.json?.conversationId);
  rec('A12 memory=saved again', r.json?.memory === 'saved');
  const { data: msgs2 } = await dbMsgs(convId);
  rec('A13 messages appended (4 total)', (msgs2 || []).length === 4, `rows=${(msgs2 || []).length}`);

  // 8. Delete one conversation → DB verified
  r = await api(`/api/chat/conversations/${convId}`, { method: 'DELETE', token: A.token });
  rec('A14 delete returns success', r.status === 200 && r.json?.success === true, `status ${r.status}`);
  const { data: convosAfter } = await dbConvos(A.uuid);
  rec('A15 conversation gone from DB', (convosAfter || []).length === 0);
  const { data: msgsAfter } = await dbMsgs(convId);
  rec('A16 messages cascade-deleted', (msgsAfter || []).length === 0, `rows=${(msgsAfter || []).length}`);

  // ---------- Customer B: cross-account isolation ----------
  const B = await register('Chat Test B');
  console.log('customer B registered');

  r = await api('/api/chat/conversations', { token: B.token });
  rec('B1 B sees empty history', r.status === 200 && (r.json?.conversations || []).length === 0);

  // B cannot read A's deleted conv; create fresh conv for B then try A-style access
  r = await api('/api/chat', { method: 'POST', token: B.token, body: { message: 'Hi' } });
  const bConvId = r.json?.conversationId;
  rec('B2 B chat saved', r.json?.memory === 'saved' && !!bConvId);

  // B tries to use A's (deleted) id in chat — should start a NEW conversation, not hijack
  r = await api('/api/chat', {
    method: 'POST', token: B.token,
    body: { message: 'test', conversationId: convId },
  });
  rec('B3 foreign/deleted convId not adopted', r.json?.conversationId !== convId, r.json?.conversationId);

  // B cannot delete/read arbitrary id — forge a random uuid
  const fakeId = '00000000-0000-4000-8000-000000000001';
  r = await api(`/api/chat/conversations/${fakeId}`, { token: B.token });
  rec('B4 random uuid → 404 not data', r.status === 404, `status ${r.status}`);
  r = await api(`/api/chat/conversations/${bConvId}`, { method: 'DELETE' }); // no token
  rec('B5 delete without auth → 401', r.status === 401, `status ${r.status}`);

  // B deletes own conversation
  r = await api(`/api/chat/conversations/${bConvId}`, { method: 'DELETE', token: B.token });
  rec('B6 B deletes own conversation', r.status === 200 && r.json?.success === true);

  // ---------- Delete-all ----------
  await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'one more' } });
  await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'two more' } });
  let { data: before } = await dbConvos(A.uuid);
  rec('C1 A has 2 conversations before delete-all', (before || []).length === 2, `rows=${(before || []).length}`);
  r = await api('/api/chat/conversations', { method: 'DELETE', token: A.token });
  rec('C2 delete-all success', r.status === 200 && r.json?.success === true, `deleted=${r.json?.deleted}`);
  ({ data: before } = await dbConvos(A.uuid));
  rec('C3 all conversations gone', (before || []).length === 0);
  const leftoverMsgs = await sbQuery(() => supabase.from('chat_messages').select('id').eq('customer_id', A.uuid));
  rec('C4 no orphaned messages', (leftoverMsgs || []).length === 0, `rows=${(leftoverMsgs || []).length}`);

  // ---------- Regression: stale/invalid conversationId handling ----------
  console.log('\nStale-ID regressions:');
  // E1: explicit null conversationId must NOT 400 (the reported bug)
  r = await api('/api/chat', { method: 'POST', body: { message: 'null id test', conversationId: null } });
  rec('E1 guest + conversationId:null → 200', r.status === 200 && r.json?.success === true, `status ${r.status} err=${r.json?.error || ''}`);
  rec('E2 still ephemeral', r.json?.memory === 'guest' && r.json?.conversationId === null);

  // E3: guest reusing an authenticated customer's conversationId → not adopted
  await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'A private chat' } });
  const { data: aConvos } = await dbConvos(A.uuid);
  const aConvId = aConvos?.[0]?.id;
  r = await api('/api/chat', { method: 'POST', body: { message: 'guest with stolen id', conversationId: aConvId } });
  rec('E3 guest + foreign convId → ephemeral', r.status === 200 && r.json?.conversationId === null && r.json?.memory === 'guest',
    `conv=${r.json?.conversationId} mem=${r.json?.memory}`);

  // E4: customer reusing a DELETED conversationId → new conversation, not stuck
  r = await api(`/api/chat/conversations/${aConvId}`, { method: 'DELETE', token: A.token });
  rec('E4a setup: A conv deleted', r.status === 200);
  r = await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'after delete', conversationId: aConvId } });
  rec('E4b stale convId → new conversation saved', r.status === 200 && r.json?.memory === 'saved' && r.json?.conversationId && r.json.conversationId !== aConvId,
    `conv=${r.json?.conversationId}`);

  // E5: malformed conversationId still rejected with 400
  r = await api('/api/chat', { method: 'POST', token: A.token, body: { message: 'bad id', conversationId: 'garbage' } });
  rec('E5 malformed convId → 400', r.status === 400, `status ${r.status}`);

  // cleanup E-test conversations for A
  await api('/api/chat/conversations', { method: 'DELETE', token: A.token });

  // ---------- Guest ----------
  r = await api('/api/chat', { method: 'POST', body: { message: 'guest hello' } });
  rec('D1 guest chat works', r.status === 200 && r.json?.success === true);
  rec('D2 guest memory=guest', r.json?.memory === 'guest');
  rec('D3 guest conversationId null', r.json?.conversationId === null);
  r = await api('/api/chat/conversations');
  rec('D4 guest history → 401', r.status === 401, `status ${r.status}`);

} catch (e) {
  console.log(`FATAL: ${e.message}`);
  results.push(['fatal', false]);
} finally {
  // cleanup: chat rows cascade on customer delete; also remove sessions
  for (const id of createdCustomerIds) {
    await supabase.from('customer_sessions').delete().eq('customer_id', id);
    await supabase.from('customers').delete().eq('id', id);
  }
  console.log(`\ncleanup: removed ${createdCustomerIds.length} test customer(s)`);
  const passed = results.filter(([, ok]) => ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  process.exit(results.every(([, ok]) => ok) ? 0 : 1);
}
