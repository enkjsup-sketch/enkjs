import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient, getSupabaseEnv } from '../utils/supabase/client';

const { url: supabaseUrl, key: supabaseAnonKey } = getSupabaseEnv();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-anon-key')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? (createClient() as unknown as SupabaseClient)
  : null;
