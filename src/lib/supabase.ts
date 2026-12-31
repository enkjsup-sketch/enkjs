import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseEnv } from '../utils/supabase/client';

const { url: buildUrl, key: buildKey } = getSupabaseEnv();

const isValidPair = (url: string, key: string) =>
  Boolean(
    url &&
      key &&
      !url.includes('your-project-ref') &&
      !key.includes('your-anon-key')
  );

export let isSupabaseConfigured = isValidPair(buildUrl, buildKey);

export let supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(buildUrl, buildKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

let runtimeInitPromise: Promise<SupabaseClient | null> | null = null;

export async function ensureSupabase(): Promise<SupabaseClient | null> {
  if (supabase) return supabase;
  if (typeof window === 'undefined') return null;
  if (!runtimeInitPromise) {
    runtimeInitPromise = fetch('/api/supabase-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { configured?: boolean; url?: string; key?: string } | null) => {
        if (cfg?.configured && cfg.url && cfg.key && isValidPair(cfg.url, cfg.key)) {
          isSupabaseConfigured = true;
          supabase = createClient(cfg.url, cfg.key, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
            },
          });
          return supabase;
        }
        return null;
      })
      .catch(() => null);
  }
  return runtimeInitPromise;
}
