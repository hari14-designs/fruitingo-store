// Abuse protection for /api/chat.
//
// Primary: DB-backed sliding-window counter in the existing login_attempts
// table (subject='chat') — shared across all serverless instances, survives
// cold starts, requires no new infrastructure or schema changes.
//
// Fallback: per-instance in-memory window used ONLY when the database is
// unreachable (e.g. Supabase outage). It is defense-in-depth, never the sole
// production protection — when Supabase is healthy the DB counter is
// authoritative. Fail-open on missing table (pre-migration), fail-closed on
// unexpected DB errors for the DB path, while the in-memory fallback still
// applies so a DB outage cannot fully disable throttling.

import { createHash } from 'crypto';
import { createServiceClient } from '@/lib/supabase/admin';

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS = 8; // per IP per minute
const CLEANUP_AGE_MS = 60 * 60 * 1000; // purge rows older than 1h

const memoryHits = new Map<string, number[]>();

function memoryLimited(key: string): boolean {
  const now = Date.now();
  const hits = (memoryHits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    memoryHits.set(key, hits);
    return true;
  }
  hits.push(now);
  memoryHits.set(key, hits);
  // bound map size
  if (memoryHits.size > 5000) memoryHits.clear();
  return false;
}

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return ['42P01', 'PGRST205'].includes(error.code || '') ||
    /relation .* does not exist|Could not find the table/i.test(error.message || '');
}

/** Returns true when the client should be rate limited. */
export async function isChatRateLimited(ipHash: string): Promise<boolean> {
  try {
    const supabase = createServiceClient();
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    const { count, error } = await supabase
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('subject', 'chat')
      .eq('key', ipHash)
      .gte('attempted_at', since);
    if (error) {
      if (isMissingTable(error)) return memoryLimited(ipHash); // pre-migration: memory fallback
      return memoryLimited(ipHash); // DB error: memory fallback still throttles
    }
    if ((count ?? 0) >= MAX_REQUESTS) return true;
    // record this request
    await supabase.from('login_attempts').insert({ subject: 'chat', key: ipHash });
    // opportunistic cleanup of old chat rows (best-effort)
    const cutoff = new Date(Date.now() - CLEANUP_AGE_MS).toISOString();
    supabase.from('login_attempts').delete().eq('subject', 'chat').lt('attempted_at', cutoff).then(() => {});
    return false;
  } catch {
    return memoryLimited(ipHash);
  }
}

/** Stable, non-reversible hash of the client IP — raw IPs are never stored. */
export function hashClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for') || '';
  const ip =
    request.headers.get('x-nf-client-connection-ip') ||
    fwd.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  return createHash('sha256').update(`fruitingo-chat:${ip}`).digest('hex').slice(0, 32);
}
