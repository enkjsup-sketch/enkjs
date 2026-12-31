import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const findRuntimeEnv = (suffixes: string[]) => {
  for (const s of suffixes) {
    if (process.env[s]) return process.env[s]!.trim();
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (!v || /SERVICE_ROLE|SECRET_KEY|JWT_SECRET|POSTGRES|DATABASE/i.test(k)) continue;
    if (suffixes.some((s) => k.endsWith(`_${s}`))) return v.trim();
  }
  return '';
};

export async function GET() {
  const url = findRuntimeEnv([
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_URL',
    'VITE_SUPABASE_URL',
  ]);
  const key = findRuntimeEnv([
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_ANON_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);

  if (!url || !key || url.includes('your-project-ref') || key.includes('your-anon-key')) {
    return NextResponse.json({ configured: false, url: '', key: '' });
  }

  return NextResponse.json({ configured: true, url, key });
}
