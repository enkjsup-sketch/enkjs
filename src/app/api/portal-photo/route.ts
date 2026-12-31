import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const findEnv = (suffixes: string[], allowSecret = false) => {
  for (const s of suffixes) {
    if (process.env[s]) return process.env[s]!.trim();
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (!v || /JWT_SECRET|POSTGRES|DATABASE/i.test(k)) continue;
    if (!allowSecret && /SERVICE_ROLE|SECRET_KEY/i.test(k)) continue;
    if (suffixes.some((s) => k.endsWith(`_${s}`))) return v.trim();
  }
  return '';
};

function getServerSupabase() {
  const url = findEnv(['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL']);
  const key = findEnv(
    [
      'SUPABASE_SECRET_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_ANON_KEY',
      'VITE_SUPABASE_ANON_KEY',
    ],
    true
  );
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  const timestamp = req.nextUrl.searchParams.get('timestamp');
  if (!timestamp) {
    return new NextResponse('Missing timestamp', { status: 400 });
  }
  const supabase = getServerSupabase();
  if (!supabase) {
    return new NextResponse('Supabase not configured', { status: 503 });
  }

  const { data, error } = await supabase
    .from('registrations')
    .select('photo')
    .eq('timestamp', timestamp)
    .maybeSingle();

  if (error || !data?.photo) {
    return new NextResponse('Not found', { status: 404 });
  }

  const photo = String(data.photo);
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(photo);
  if (match) {
    const mime = match[1];
    const buf = Buffer.from(match[2], 'base64');
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  return NextResponse.redirect(photo);
}
