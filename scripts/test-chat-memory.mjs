// Security/reliability tests for Fruity AI conversation memory.
// Usage: start `npm run dev`, then `node scripts/test-chat-memory.mjs`
// Exercises: guest vs invalid session vs unverifiable session, ownership
// validation, and delete failure handling. No secrets required.

const BASE = process.env.CHAT_TEST_BASE || 'http://localhost:3000';
const FORGED = 'fg_customer_session=0000000000000000000000000000000000000000000000000000000000000000';
const VALID_UUID = '123e4567-e89b-42d3-a456-426614174000';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); }
}

async function req(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
}

console.log(`Testing ${BASE}\n`);

// ---- 1. Session-state distinction ----
console.log('Session states:');
{
  const guest = await req('/api/chat/conversations');
  check('guest (no cookie) → 401', guest.status === 401, `got ${guest.status}`);

  // Forged/invalid token: must NEVER return data. Acceptable outcomes:
  // 401 (token rejected) or 503 (verification unavailable, e.g. Supabase down).
  const forged = await req('/api/chat/conversations', { cookie: FORGED });
  check(
    'forged cookie → 401 or 503, never data',
    (forged.status === 401 || forged.status === 503) && forged.json?.success !== true,
    `got ${forged.status} ${JSON.stringify(forged.json)}`
  );
  if (forged.status === 503) console.log('        (Supabase unreachable → unverifiable session correctly reported as 503, not guest)');

  const forgedItem = await req(`/api/chat/conversations/${VALID_UUID}`, { cookie: FORGED });
  check(
    'forged cookie item GET → 401/503, never data',
    (forgedItem.status === 401 || forgedItem.status === 503) && forgedItem.json?.success !== true,
    `got ${forgedItem.status}`
  );
}

// ---- 2. Chat endpoint memory reporting ----
console.log('\nChat memory reporting:');
{
  const guest = await req('/api/chat', { method: 'POST', body: { message: 'Hi' } });
  check('guest chat → success', guest.status === 200 && guest.json?.success === true, `got ${guest.status}`);
  check("guest chat → memory 'guest'", guest.json?.memory === 'guest', `got ${guest.json?.memory}`);
  check('guest chat → conversationId null', guest.json?.conversationId === null);

  // Forged session: chat still works but must NOT claim saved.
  const forged = await req('/api/chat', {
    method: 'POST',
    cookie: FORGED,
    body: { message: 'Hi', conversationId: VALID_UUID },
  });
  check('forged-session chat → success', forged.status === 200 && forged.json?.success === true, `got ${forged.status}`);
  check(
    "forged-session chat → memory 'unavailable' or 'guest', never 'saved'",
    forged.json?.memory !== 'saved' && forged.json?.conversationId === null,
    `got memory=${forged.json?.memory} conv=${forged.json?.conversationId}`
  );
  if (forged.json?.memory === 'unavailable') console.log('        (unverifiable session correctly reported — not silently treated as guest)');
}

// ---- 3. Input validation / ownership ----
console.log('\nValidation & ownership:');
{
  const badId = await req('/api/chat', {
    method: 'POST',
    body: { message: 'Hi', conversationId: 'not-a-uuid' },
  });
  check('invalid conversationId → 400', badId.status === 400, `got ${badId.status}`);

  const badItem = await req('/api/chat/conversations/not-a-uuid');
  check('non-UUID item id, no auth → 401 before id check', badItem.status === 401, `got ${badItem.status}`);

  const delAll = await req('/api/chat/conversations', { method: 'DELETE' });
  check('delete-all guest → 401', delAll.status === 401, `got ${delAll.status}`);

  const delItem = await req(`/api/chat/conversations/${VALID_UUID}`, { method: 'DELETE' });
  check('delete-item guest → 401', delItem.status === 401, `got ${delItem.status}`);

  const delForged = await req(`/api/chat/conversations/${VALID_UUID}`, { method: 'DELETE', cookie: FORGED });
  check(
    'delete-item forged cookie → 401/503, never success',
    (delForged.status === 401 || delForged.status === 503) && delForged.json?.success !== true,
    `got ${delForged.status}`
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
