// Verify admin credentials end-to-end against the running dev server.
// Prompts for the password locally — it is never printed or logged.
// Usage: node scripts/verify-admin.mjs [baseUrl]   (default http://localhost:3300)

import readline from 'readline';

const base = process.argv[2] || 'http://localhost:3300';

function ask(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(query, (a) => { rl.close(); resolve(a); }));
}

const username = (await ask('Admin username: ')).trim() || 'admin';
const password = await ask('Admin password: ');
if (!password) { console.error('No password entered.'); process.exit(1); }

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  ok ? pass++ : fail++;
};

// 1. Login
const login = await fetch(`${base}/api/admin/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password }),
});
check('Login with new password returns 200', login.status === 200, `HTTP ${login.status}`);
if (login.status !== 200) { console.log('\nVerification aborted — login failed.'); process.exit(1); }

const setCookie = login.headers.get('set-cookie') || '';
const cookie = setCookie.split(';')[0];
check('Session cookie issued (httpOnly)', /fg_admin_session=/.test(setCookie) && /httponly/i.test(setCookie));

// 2. Authorized admin endpoint (read-only stats action)
const stats = await fetch(`${base}/api/admin/stats`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: '{}',
});
check('Authenticated admin API request succeeds', stats.status === 200, `HTTP ${stats.status}`);

// 3. Logout destroys session
const logout = await fetch(`${base}/api/admin/logout`, { method: 'POST', headers: { Cookie: cookie } });
check('Logout returns 200', logout.status === 200, `HTTP ${logout.status}`);

// 4. Cookie cannot be reused
const reuse = await fetch(`${base}/api/admin/stats`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: '{}',
});
check('Session cookie rejected after logout', reuse.status === 401, `HTTP ${reuse.status}`);

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
