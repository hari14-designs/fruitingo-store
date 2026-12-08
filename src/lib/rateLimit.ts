// Server-side login rate limiting backed by the login_attempts table
// (migration 0009). Suitable for serverless: state lives in Postgres, not memory.
// Fails open ONLY when the table does not exist yet (pre-migration); any other
// database error fails CLOSED (treated as limited) so an outage cannot silently
// disable brute-force protection. Login itself requires the DB anyway, so a
// real outage still cannot produce a successful login.

import { createServiceClient } from '@/lib/supabase/admin';

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 10;

function db() {
  return createServiceClient();
}

function windowStart() {
  return new Date(Date.now() - WINDOW_MS).toISOString();
}

const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205']);

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code && MISSING_TABLE_CODES.has(error.code)) return true;
  return /relation .* does not exist|Could not find the table/i.test(error.message || '');
}

/** True when `subject`+`key` has exceeded the failed-attempt limit. */
export async function isRateLimited(subject: string, key: string): Promise<boolean> {
  try {
    const { count, error } = await db()
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('subject', subject)
      .eq('key', key)
      .gte('attempted_at', windowStart());
    if (error) {
      // Pre-migration (table absent): fail open so login keeps working.
      // Any other DB error: fail closed — never silently disable protection.
      return !isMissingTable(error);
    }
    return (count ?? 0) >= MAX_ATTEMPTS;
  } catch {
    return true; // unexpected failure -> fail closed
  }
}

/** Record a failed login attempt. Never logs secrets — only subject + key. */
export async function recordFailedAttempt(subject: string, key: string): Promise<void> {
  try {
    await db().from('login_attempts').insert({ subject, key });
  } catch {
    // fail open — rate limiting is best-effort until the table exists
  }
}

/** Clear attempts after a successful login. */
export async function clearAttempts(subject: string, key: string): Promise<void> {
  try {
    await db().from('login_attempts').delete().eq('subject', subject).eq('key', key);
  } catch {
    // ignore
  }
}
