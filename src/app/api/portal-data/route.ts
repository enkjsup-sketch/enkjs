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
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { configured: false, error: 'Supabase environment variables are not configured on server.' },
      { status: 503 }
    );
  }

  const table = req.nextUrl.searchParams.get('table');
  const timestamp = req.nextUrl.searchParams.get('timestamp');
  try {
    if (table === 'registrations') {
      if (timestamp) {
        const { data, error } = await supabase
          .from('registrations')
          .select('*')
          .eq('timestamp', timestamp)
          .maybeSingle();
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ configured: true, data: data ? [data] : [] });
      }
      const { data, error } = await supabase
        .from('registrations')
        .select(
          'id,timestamp,full_name,phone_number,email,is_email_verified,role,post_name,address,age,roll_number,restoration_fees,payment_app,payment_utr,added_by_admin,created_at,updated_at,photo'
        )
        .order('created_at', { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const lightRows = (data || []).map((row) => ({
        ...row,
        photo:
          typeof row.photo === 'string' && row.photo.length > 220000
            ? `/api/portal-photo?timestamp=${encodeURIComponent(row.timestamp)}`
            : row.photo,
      }));
      return NextResponse.json({ configured: true, data: lightRows });
    }
    if (table === 'admins') {
      const { data, error } = await supabase.from('admins').select('*').eq('is_active', true);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ configured: true, data: data || [] });
    }
    if (table === 'monthly_donations') {
      const { data, error } = await supabase
        .from('monthly_donations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ configured: true, data: data || [] });
    }
    if (table === 'notifications') {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ configured: true, data: data || [] });
    }
    if (table === 'invoices') {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .order('issued_at', { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ configured: true, data: data || [] });
    }

    const [regs, dons, admins, notifs, invs] = await Promise.all([
      supabase.from('registrations').select('*').order('created_at', { ascending: false }),
      supabase.from('monthly_donations').select('*').order('created_at', { ascending: false }),
      supabase.from('admins').select('*').eq('is_active', true),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('invoices').select('*').order('issued_at', { ascending: false }),
    ]);

    return NextResponse.json({
      configured: true,
      registrations: regs.data || [],
      monthly_donations: dons.data || [],
      admins: admins.data || [],
      notifications: notifs.data || [],
      invoices: invs.data || [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch from Supabase' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { configured: false, error: 'Supabase environment variables are not configured on server.' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      action: 'upsert' | 'insert' | 'delete' | 'update';
      table: 'registrations' | 'admins' | 'monthly_donations' | 'notifications' | 'invoices';
      row?: Record<string, unknown>;
      fallbackRow?: Record<string, unknown>;
      onConflict?: string;
      matchColumn?: string;
      matchValue?: string | string[];
    };

    const { action, table, row, fallbackRow, onConflict, matchColumn, matchValue } = body;

    if (action === 'upsert' && row) {
      let { error } = await supabase
        .from(table)
        .upsert(row, onConflict ? { onConflict } : undefined);
      if (error && fallbackRow && /column|schema cache/i.test(error.message || '')) {
        const retry = await supabase
          .from(table)
          .upsert(fallbackRow, onConflict ? { onConflict } : undefined);
        error = retry.error;
      }
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'insert' && row) {
      const { error } = await supabase.from(table).insert(row);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'delete' && matchColumn && matchValue !== undefined) {
      const { error } = await supabase
        .from(table)
        .delete()
        .eq(matchColumn, matchValue as string);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'update' && row && matchColumn && matchValue !== undefined) {
      const q = supabase.from(table).update(row);
      const { error } = Array.isArray(matchValue)
        ? await q.in(matchColumn, matchValue)
        : await q.eq(matchColumn, matchValue);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Invalid request' },
      { status: 400 }
    );
  }
}
