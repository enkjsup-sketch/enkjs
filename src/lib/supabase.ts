import { createClient, type SupabaseClient } from '@supabase/supabase-js';

declare const __ENKJS_SUPABASE_URL__: string | undefined;
declare const __ENKJS_SUPABASE_ANON_KEY__: string | undefined;

const supabaseUrl = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  (typeof __ENKJS_SUPABASE_URL__ !== 'undefined' ? __ENKJS_SUPABASE_URL__ : '')
).trim();

const supabaseAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  (typeof __ENKJS_SUPABASE_ANON_KEY__ !== 'undefined' ? __ENKJS_SUPABASE_ANON_KEY__ : '')
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-anon-key')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
