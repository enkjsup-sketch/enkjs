import type { NextConfig } from 'next';

const findEnvBySuffix = (suffixes: string[]) => {
  for (const s of suffixes) {
    if (process.env[s]) return process.env[s]!;
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (!v || /SERVICE_ROLE|SECRET_KEY|JWT_SECRET|POSTGRES|DATABASE/i.test(k)) continue;
    if (suffixes.some((s) => k.endsWith(`_${s}`))) return v;
  }
  return '';
};

const resolvedSupabaseUrl = findEnvBySuffix([
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_URL',
  'VITE_SUPABASE_URL',
]);

const resolvedSupabaseKey = findEnvBySuffix([
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_ANON_KEY',
]);

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: resolvedSupabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: resolvedSupabaseKey,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: resolvedSupabaseKey,
  },
};

export default nextConfig;
