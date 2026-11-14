// Create or update an admin user in Supabase.
// Usage: node scripts/create-admin.mjs
// Prompts for username/password interactively — nothing is echoed to logs.
// Password hash format matches src/lib/auth.ts verifyPassword (scrypt, salt:hash hex).

import { createClient } from '@supabase/supabase-js';
import { scryptSync, randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import readline from 'readline';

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

function ask(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(query, (a) => { rl.close(); resolve(a); }));
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

const username = (process.env.ADMIN_USERNAME || (await ask('Admin username: ')).trim()) || 'admin';
const password = process.env.ADMIN_PASSWORD || await ask('Admin password: ');
if (!password || password.length < 8) {
  console.error('Password must be at least 8 characters.');
  process.exit(1);
}

const { error } = await supabase.from('admin_users').upsert(
  { username, password_hash: hashPassword(password), updated_at: new Date().toISOString() },
  { onConflict: 'username' },
);

if (error) {
  console.error('Failed:', error.message);
  process.exit(1);
}
console.log(`Admin user "${username}" saved to Supabase.`);
