import { ensureSupabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  AdminUser,
  InvoiceRecord,
  MonthlyDonation,
  PortalNotification,
  RegistrationData,
} from '../types';

async function apiFetchTable(table: string): Promise<Record<string, any>[] | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch(`/api/portal-data?table=${encodeURIComponent(table)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { configured?: boolean; data?: Record<string, any>[] };
    if (json?.configured && Array.isArray(json.data)) return json.data;
    return null;
  } catch {
    return null;
  }
}

async function apiMutate(body: {
  action: 'upsert' | 'insert' | 'delete' | 'update';
  table: 'registrations' | 'admins' | 'monthly_donations' | 'notifications' | 'invoices';
  row?: Record<string, unknown>;
  fallbackRow?: Record<string, unknown>;
  onConflict?: string;
  matchColumn?: string;
  matchValue?: string | string[];
}): Promise<boolean | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/portal-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean };
    return Boolean(json?.ok);
  } catch {
    return null;
  }
}

const STORAGE_KEY = 'enkjs_registrations';
const ADMINS_KEY = 'enkjs_admins';
const DONATIONS_KEY = 'enkjs_monthly_donations';
const NOTIFICATIONS_KEY = 'enkjs_notifications';
const INVOICES_KEY = 'enkjs_invoices';

const DEFAULT_ADMINS: AdminUser[] = [
  { email: 'enkjsup@gmail.com', name: 'Super Admin', pin: '2245', role: 'super_admin', isActive: true },
  { email: 'admin@enkjs.com', name: 'Primary Admin', pin: '2245', role: 'admin', isActive: true },
];

export const getRegistrations = (): RegistrationData[] => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
};

const toSupabaseRow = (data: RegistrationData) => ({
  timestamp: data.timestamp,
  full_name: data.fullName,
  phone_number: data.phoneNumber,
  email: data.email,
  is_email_verified: data.isEmailVerified,
  role: data.role,
  post_name: data.postName || '',
  address: data.address,
  age: data.age,
  roll_number: data.rollNumber || '',
  restoration_fees: data.restorationFees,
  adhaar_card: data.adhaarCard || null,
  shapath_patra: data.shapathPatra || null,
  photo: data.photo || null,
  signature: data.signature || null,
  payment_app: data.paymentApp || null,
  payment_utr: data.paymentUtr || null,
  payment_screenshot: data.paymentScreenshot || null,
  added_by_admin: data.addedByAdmin || 'Self',
  updated_at: new Date().toISOString(),
});

const toSupabaseBaseRow = (data: RegistrationData) => ({
  timestamp: data.timestamp,
  full_name: data.fullName,
  phone_number: data.phoneNumber,
  email: data.email,
  is_email_verified: data.isEmailVerified,
  role: data.role,
  post_name: data.postName || '',
  address: data.address,
  age: data.age,
  roll_number: data.rollNumber || '',
  restoration_fees: data.restorationFees,
  adhaar_card: data.adhaarCard || null,
  shapath_patra: data.shapathPatra || null,
  photo: data.photo || null,
  signature: data.signature || null,
  added_by_admin: data.addedByAdmin || 'Self',
  updated_at: new Date().toISOString(),
});

const fromSupabaseRow = (row: Record<string, any>): RegistrationData => ({
  timestamp: row.timestamp,
  fullName: row.full_name,
  phoneNumber: row.phone_number,
  email: row.email,
  isEmailVerified: Boolean(row.is_email_verified),
  role: row.role,
  postName: row.post_name || '',
  address: row.address,
  age: row.age,
  rollNumber: row.roll_number || '',
  restorationFees: row.restoration_fees,
  adhaarCard: row.adhaar_card || undefined,
  shapathPatra: row.shapath_patra || undefined,
  photo: row.photo || undefined,
  signature: row.signature || undefined,
  paymentApp: row.payment_app || undefined,
  paymentUtr: row.payment_utr || undefined,
  paymentScreenshot: row.payment_screenshot || undefined,
  addedByAdmin: row.added_by_admin || 'Self',
  syncedToCloud: true,
});

const safeSetRegistrationsLocal = (items: RegistrationData[]) => {
  try {
    const compact = items.map((item) =>
      item.syncedToCloud
        ? {
            ...item,
            adhaarCard: undefined,
            shapathPatra: undefined,
            signature: undefined,
            paymentScreenshot: undefined,
            photo:
              item.photo && item.photo.length > 220000
                ? `/api/portal-photo?timestamp=${encodeURIComponent(item.timestamp)}`
                : item.photo,
          }
        : item
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore QuotaExceededError on mobile browsers; cloud remains source of truth
  }
};

export const fetchRegistrationsFromCloud = async (): Promise<RegistrationData[]> => {
  const local = getRegistrations();
  let rows = await apiFetchTable('registrations');

  if (!rows) {
    const client = await ensureSupabase();
    if (!client) return local;
    try {
      const { data, error } = await client
        .from('registrations')
        .select(
          'id,timestamp,full_name,phone_number,email,is_email_verified,role,post_name,address,age,roll_number,restoration_fees,payment_app,payment_utr,added_by_admin,created_at,updated_at,photo'
        )
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Supabase fetch error:', error);
        return local;
      }
      rows = data || [];
    } catch (err) {
      console.error('Cloud fetch failed:', err);
      return local;
    }
  }

  const cloudItems = rows.map(fromSupabaseRow);
  const mergedMap = new Map<string, RegistrationData>();
  for (const item of local) {
    if (item.syncedToCloud === false) mergedMap.set(item.timestamp, item);
  }
  for (const item of cloudItems) mergedMap.set(item.timestamp, item);

  const merged = Array.from(mergedMap.values());
  safeSetRegistrationsLocal(merged);
  return merged;
};

export const fetchRegistrationDetails = async (timestamp: string): Promise<RegistrationData | null> => {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(
        `/api/portal-data?table=registrations&timestamp=${encodeURIComponent(timestamp)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as { data?: Record<string, any>[] };
        if (json?.data?.[0]) return fromSupabaseRow(json.data[0]);
      }
    } catch {
      // fallback to client
    }
  }
  const client = await ensureSupabase();
  if (!client) return null;
  const { data } = await client
    .from('registrations')
    .select('*')
    .eq('timestamp', timestamp)
    .maybeSingle();
  return data ? fromSupabaseRow(data) : null;
};

export const saveRegistration = async (data: RegistrationData): Promise<boolean> => {
  try {
    const existing = getRegistrations();
    const index = existing.findIndex((r) => r.timestamp === data.timestamp);
    const localRecord: RegistrationData = { ...data, syncedToCloud: isSupabaseConfigured ? data.syncedToCloud : false };

    if (index >= 0) {
      existing[index] = localRecord;
    } else {
      existing.push(localRecord);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));

    let synced = await apiMutate({
      action: 'upsert',
      table: 'registrations',
      row: toSupabaseRow(localRecord),
      fallbackRow: toSupabaseBaseRow(localRecord),
      onConflict: 'timestamp',
    });

    if (synced === null) {
      const client = await ensureSupabase();
      if (client) {
        let { error } = await client
          .from('registrations')
          .upsert(toSupabaseRow(localRecord), { onConflict: 'timestamp' });

        if (error && /column|schema cache/i.test(error.message || '')) {
          const retry = await client
            .from('registrations')
            .upsert(toSupabaseBaseRow(localRecord), { onConflict: 'timestamp' });
          error = retry.error;
        }
        if (error) {
          console.error('Supabase upsert error:', error);
          synced = false;
        } else {
          synced = true;
        }
      }
    }

    if (synced) {
      localRecord.syncedToCloud = true;
      const updatedIndex = existing.findIndex((r) => r.timestamp === data.timestamp);
      if (updatedIndex >= 0) {
        existing[updatedIndex] = localRecord;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      }
    }

    return true;
  } catch (error) {
    console.error('Save registration error:', error);
    return false;
  }
};

export const syncUnsyncedData = async (): Promise<{ total: number; success: number; configured: boolean }> => {
  const existing = getRegistrations();
  const unsynced = existing.filter((r) => !r.syncedToCloud);

  if (unsynced.length === 0) {
    const client = await ensureSupabase();
    return { total: 0, success: 0, configured: Boolean(client) || typeof window !== 'undefined' };
  }

  let successCount = 0;
  let configured = false;
  for (const data of unsynced) {
    try {
      const apiRes = await apiMutate({
        action: 'upsert',
        table: 'registrations',
        row: toSupabaseRow(data),
        fallbackRow: toSupabaseBaseRow(data),
        onConflict: 'timestamp',
      });
      if (apiRes === true) {
        configured = true;
        data.syncedToCloud = true;
        successCount++;
        continue;
      }
      if (apiRes === null) {
        const client = await ensureSupabase();
        if (client) {
          configured = true;
          const { error } = await client
            .from('registrations')
            .upsert(toSupabaseRow(data), { onConflict: 'timestamp' });
          if (!error) {
            data.syncedToCloud = true;
            successCount++;
          } else {
            console.error('Supabase sync error for', data.fullName, error);
          }
        }
      }
    } catch (e) {
      console.error('Sync failed for', data.fullName, e);
    }
  }

  if (successCount > 0) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  }

  return { total: unsynced.length, success: successCount, configured };
};

export const deleteRegistration = async (timestamp: string): Promise<boolean> => {
  try {
    const existing = getRegistrations();
    const updated = existing.filter((r) => r.timestamp !== timestamp);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

    const apiRes = await apiMutate({
      action: 'delete',
      table: 'registrations',
      matchColumn: 'timestamp',
      matchValue: timestamp,
    });
    if (apiRes === null) {
      const client = await ensureSupabase();
      if (client) {
        const { error } = await client.from('registrations').delete().eq('timestamp', timestamp);
        if (error) console.error('Supabase delete error:', error);
      }
    }

    return existing.length !== updated.length;
  } catch (e) {
    console.error('Delete failed', e);
    return false;
  }
};

export const getLocalAdmins = (): AdminUser[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(ADMINS_KEY) || 'null');
    if (Array.isArray(saved) && saved.length > 0) {
      const hasPrimary = saved.some((a: AdminUser) => a.email.toLowerCase() === 'enkjsup@gmail.com');
      if (!hasPrimary) {
        const merged = [DEFAULT_ADMINS[0], ...saved];
        localStorage.setItem(ADMINS_KEY, JSON.stringify(merged));
        return merged;
      }
      return saved;
    }
  } catch {
    // ignore
  }
  localStorage.setItem(ADMINS_KEY, JSON.stringify(DEFAULT_ADMINS));
  return DEFAULT_ADMINS;
};

export const fetchAdmins = async (): Promise<AdminUser[]> => {
  const local = getLocalAdmins();
  let rows = await apiFetchTable('admins');

  if (!rows) {
    const client = await ensureSupabase();
    if (!client) return local;
    try {
      const { data, error } = await client.from('admins').select('*').eq('is_active', true);
      if (error || !data) return local;
      rows = data;
    } catch {
      return local;
    }
  }

  try {
    const mapped: AdminUser[] = rows.map((a: Record<string, any>) => ({
      email: a.email,
      name: a.name,
      pin: a.pin,
      role: a.role === 'super_admin' ? 'super_admin' : 'admin',
      isActive: Boolean(a.is_active),
    }));
    if (mapped.length > 0) {
      localStorage.setItem(ADMINS_KEY, JSON.stringify(mapped));
      return mapped;
    }
    return local;
  } catch {
    return local;
  }
};

export const verifyAdminLogin = async (email: string, pin: string): Promise<AdminUser | null> => {
  const normalizedEmail = email.trim().toLowerCase();
  const admins = await fetchAdmins();
  const match = admins.find(
    (a) => a.email.toLowerCase() === normalizedEmail && a.pin === pin.trim() && a.isActive
  );
  return match || null;
};

export const addAdminUser = async (admin: AdminUser): Promise<boolean> => {
  const existing = getLocalAdmins();
  if (existing.some((a) => a.email.toLowerCase() === admin.email.toLowerCase())) {
    return false;
  }
  const updated = [...existing, admin];
  localStorage.setItem(ADMINS_KEY, JSON.stringify(updated));

  const adminRow = {
    email: admin.email.toLowerCase(),
    name: admin.name,
    pin: admin.pin,
    role: admin.role,
    is_active: true,
  };
  const apiRes = await apiMutate({ action: 'insert', table: 'admins', row: adminRow });
  if (apiRes === null) {
    const client = await ensureSupabase();
    if (client) {
      const { error } = await client.from('admins').insert(adminRow);
      if (error) console.error('Supabase addAdmin error:', error);
    }
  }
  return true;
};

export const removeAdminUser = async (email: string): Promise<boolean> => {
  const target = email.trim().toLowerCase();
  if (!target || target === 'enkjsup@gmail.com') {
    return false;
  }
  const existing = getLocalAdmins();
  const updated = existing.filter((a) => a.email.toLowerCase() !== target);
  localStorage.setItem(ADMINS_KEY, JSON.stringify(updated));

  const apiRes = await apiMutate({
    action: 'delete',
    table: 'admins',
    matchColumn: 'email',
    matchValue: target,
  });
  if (apiRes === null) {
    const client = await ensureSupabase();
    if (client) {
      const { error } = await client.from('admins').delete().eq('email', target);
      if (error) console.error('Supabase removeAdmin error:', error);
    }
  }
  return true;
};


// ---------------- Monthly Donations (Per-Member Tracking + Supabase Sync) ----------------
export const getMonthlyDonations = (): MonthlyDonation[] => {
  try {
    return JSON.parse(localStorage.getItem(DONATIONS_KEY) || '[]');
  } catch {
    return [];
  }
};

const toDonationRow = (d: MonthlyDonation) => ({
  id: d.id,
  member_timestamp: d.memberTimestamp,
  member_name: d.memberName,
  member_phone: d.memberPhone,
  member_role: d.memberRole,
  member_post_name: d.memberPostName || '',
  month: d.month,
  amount: d.amount,
  status: d.status,
  payment_method: d.paymentMethod || 'Direct UPI',
  payment_app: d.paymentApp || null,
  payment_id: d.paymentId || null,
  payment_screenshot: d.paymentScreenshot || null,
  notes: d.notes || null,
  recorded_by: d.recordedBy || 'Self',
  created_at: d.createdAt || new Date().toISOString(),
});

const toDonationBaseRow = (d: MonthlyDonation) => ({
  id: d.id,
  member_timestamp: d.memberTimestamp,
  member_name: d.memberName,
  member_phone: d.memberPhone,
  member_role: d.memberRole,
  member_post_name: d.memberPostName || '',
  month: d.month,
  amount: d.amount,
  status: d.status,
  payment_method: d.paymentMethod || 'Direct UPI',
  payment_id: d.paymentId || null,
  notes: d.notes || null,
  recorded_by: d.recordedBy || 'Self',
  created_at: d.createdAt || new Date().toISOString(),
});

const fromDonationRow = (row: Record<string, any>): MonthlyDonation => ({
  id: row.id,
  memberTimestamp: row.member_timestamp,
  memberName: row.member_name,
  memberPhone: row.member_phone || '',
  memberRole: row.member_role === 'adhyaksh' ? 'adhyaksh' : 'member',
  memberPostName: row.member_post_name || '',
  month: row.month,
  amount: Number(row.amount || 0),
  status: row.status === 'pending' ? 'pending' : 'paid',
  paymentMethod: row.payment_method || 'Direct UPI',
  paymentApp: row.payment_app || undefined,
  paymentId: row.payment_id || undefined,
  paymentScreenshot: row.payment_screenshot || undefined,
  notes: row.notes || undefined,
  recordedBy: row.recorded_by || 'Self',
  createdAt: row.created_at || new Date().toISOString(),
  syncedToCloud: true,
});

export const fetchMonthlyDonationsFromCloud = async (): Promise<MonthlyDonation[]> => {
  const local = getMonthlyDonations();
  let rows = await apiFetchTable('monthly_donations');

  if (!rows) {
    const client = await ensureSupabase();
    if (!client) return local;
    try {
      const { data, error } = await client
        .from('monthly_donations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error || !data) return local;
      rows = data;
    } catch {
      return local;
    }
  }

  try {
    const cloudItems = rows.map(fromDonationRow);
    const map = new Map<string, MonthlyDonation>();
    for (const d of local) map.set(d.id, d);
    for (const d of cloudItems) map.set(d.id, d);

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    localStorage.setItem(DONATIONS_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
};

export const saveMonthlyDonation = async (donation: MonthlyDonation): Promise<boolean> => {
  try {
    const existing = getMonthlyDonations();
    const idx = existing.findIndex((d) => d.id === donation.id);
    const record: MonthlyDonation = { ...donation, syncedToCloud: false };
    if (idx >= 0) existing[idx] = record;
    else existing.unshift(record);
    localStorage.setItem(DONATIONS_KEY, JSON.stringify(existing));

    let synced = await apiMutate({
      action: 'upsert',
      table: 'monthly_donations',
      row: toDonationRow(record),
      fallbackRow: toDonationBaseRow(record),
      onConflict: 'id',
    });
    if (synced === null) {
      const client = await ensureSupabase();
      if (client) {
        let { error } = await client
          .from('monthly_donations')
          .upsert(toDonationRow(record), { onConflict: 'id' });
        if (error && /column|schema cache/i.test(error.message || '')) {
          const retry = await client
            .from('monthly_donations')
            .upsert(toDonationBaseRow(record), { onConflict: 'id' });
          error = retry.error;
        }
        if (error) {
          console.error('Supabase donation upsert error:', error);
          synced = false;
        } else {
          synced = true;
        }
      }
    }
    if (synced) {
      record.syncedToCloud = true;
      const next = getMonthlyDonations().map((d) => (d.id === record.id ? record : d));
      localStorage.setItem(DONATIONS_KEY, JSON.stringify(next));
    }
    return true;
  } catch (err) {
    console.error('Save donation error:', err);
    return false;
  }
};

export const deleteMonthlyDonation = async (id: string): Promise<boolean> => {
  try {
    const updated = getMonthlyDonations().filter((d) => d.id !== id);
    localStorage.setItem(DONATIONS_KEY, JSON.stringify(updated));
    const apiRes = await apiMutate({
      action: 'delete',
      table: 'monthly_donations',
      matchColumn: 'id',
      matchValue: id,
    });
    if (apiRes === null) {
      const client = await ensureSupabase();
      if (client) {
        await client.from('monthly_donations').delete().eq('id', id);
      }
    }
    return true;
  } catch {
    return false;
  }
};

// ---------------- Portal Notifications (In-App + Supabase Sync) ----------------
export const getNotifications = (): PortalNotification[] => {
  try {
    return JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || '[]');
  } catch {
    return [];
  }
};

const toNotificationRow = (n: PortalNotification) => ({
  id: n.id,
  title: n.title,
  message: n.message,
  type: n.type,
  recipient_email: n.recipientEmail || 'ALL',
  audience: n.audience || 'all',
  is_read: Boolean(n.isRead),
  related_id: n.relatedId || null,
  created_at: n.createdAt || new Date().toISOString(),
});

const fromNotificationRow = (row: Record<string, any>): PortalNotification => ({
  id: row.id,
  title: row.title,
  message: row.message,
  type: row.type || 'system',
  recipientEmail: row.recipient_email || undefined,
  audience: row.audience || 'all',
  isRead: Boolean(row.is_read),
  relatedId: row.related_id || undefined,
  createdAt: row.created_at || new Date().toISOString(),
  syncedToCloud: true,
});

export const fetchNotificationsFromCloud = async (): Promise<PortalNotification[]> => {
  const local = getNotifications();
  let rows = await apiFetchTable('notifications');

  if (!rows) {
    const client = await ensureSupabase();
    if (!client) return local;
    try {
      const { data, error } = await client
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (error || !data) return local;
      rows = data;
    } catch {
      return local;
    }
  }

  try {
    const cloudItems = rows.map(fromNotificationRow);
    const map = new Map<string, PortalNotification>();
    for (const n of local) map.set(n.id, n);
    for (const n of cloudItems) map.set(n.id, n);

    const merged = Array.from(map.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 120);
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
};

export const saveNotification = async (notification: PortalNotification): Promise<boolean> => {
  try {
    const existing = getNotifications();
    const record: PortalNotification = { ...notification, syncedToCloud: false };
    const updated = [record, ...existing.filter((n) => n.id !== record.id)].slice(0, 120);
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(updated));

    let synced = await apiMutate({
      action: 'upsert',
      table: 'notifications',
      row: toNotificationRow(record),
      onConflict: 'id',
    });
    if (synced === null) {
      const client = await ensureSupabase();
      if (client) {
        const { error } = await client
          .from('notifications')
          .upsert(toNotificationRow(record), { onConflict: 'id' });
        synced = !error;
      }
    }
    if (synced) {
      record.syncedToCloud = true;
      localStorage.setItem(
        NOTIFICATIONS_KEY,
        JSON.stringify(getNotifications().map((n) => (n.id === record.id ? record : n)))
      );
    }
    return true;
  } catch (err) {
    console.error('Save notification error:', err);
    return false;
  }
};

export const markNotificationRead = async (id: string): Promise<void> => {
  const updated = getNotifications().map((n) => (n.id === id ? { ...n, isRead: true } : n));
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(updated));
  const client = await ensureSupabase();
  if (client) {
    await client.from('notifications').update({ is_read: true }).eq('id', id);
  }
};

export const markAllNotificationsRead = async (audienceFilter?: 'all' | 'admin' | 'member'): Promise<void> => {
  const existing = getNotifications();
  const updated = existing.map((n) =>
    !audienceFilter || n.audience === audienceFilter || n.audience === 'all' ? { ...n, isRead: true } : n
  );
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(updated));
  const client = await ensureSupabase();
  if (client) {
    const ids = updated.filter((n) => n.isRead).map((n) => n.id);
    if (ids.length > 0) {
      await client.from('notifications').update({ is_read: true }).in('id', ids.slice(0, 50));
    }
  }
};

// ---------------- Invoices Ledger (Client Email Billing + Supabase Sync) ----------------
export const getInvoices = (): InvoiceRecord[] => {
  try {
    return JSON.parse(localStorage.getItem(INVOICES_KEY) || '[]');
  } catch {
    return [];
  }
};

const toInvoiceRow = (inv: InvoiceRecord) => ({
  id: inv.id,
  invoice_number: inv.invoiceNumber,
  category: inv.category,
  member_timestamp: inv.memberTimestamp || null,
  client_name: inv.clientName,
  client_email: inv.clientEmail,
  client_phone: inv.clientPhone || '',
  role_label: inv.roleLabel || '',
  description: inv.description,
  amount: inv.amount,
  currency: inv.currency || 'INR',
  payment_status: inv.paymentStatus,
  payment_method: inv.paymentMethod || 'UPI',
  payment_id: inv.paymentId || null,
  issued_by: inv.issuedBy || 'System',
  issued_at: inv.issuedAt,
  email_status: inv.emailStatus,
  email_error: inv.emailError || null,
  email_sent_at: inv.emailSentAt || null,
});

const fromInvoiceRow = (row: Record<string, any>): InvoiceRecord => ({
  id: row.id,
  invoiceNumber: row.invoice_number,
  category: row.category || 'membership_fee',
  memberTimestamp: row.member_timestamp || undefined,
  clientName: row.client_name,
  clientEmail: row.client_email,
  clientPhone: row.client_phone || '',
  roleLabel: row.role_label || '',
  description: row.description,
  amount: Number(row.amount || 0),
  currency: 'INR',
  paymentStatus: row.payment_status === 'pending' ? 'pending' : 'paid',
  paymentMethod: row.payment_method || 'UPI',
  paymentId: row.payment_id || undefined,
  issuedBy: row.issued_by || 'System',
  issuedAt: row.issued_at || new Date().toISOString(),
  emailStatus: row.email_status === 'sent' || row.email_status === 'failed' ? row.email_status : 'queued',
  emailError: row.email_error || undefined,
  emailSentAt: row.email_sent_at || undefined,
  syncedToCloud: true,
});

export const fetchInvoicesFromCloud = async (): Promise<InvoiceRecord[]> => {
  const local = getInvoices();
  let rows = await apiFetchTable('invoices');

  if (!rows) {
    const client = await ensureSupabase();
    if (!client) return local;
    try {
      const { data, error } = await client
        .from('invoices')
        .select('*')
        .order('issued_at', { ascending: false });
      if (error || !data) return local;
      rows = data;
    } catch {
      return local;
    }
  }

  try {
    const cloudItems = rows.map(fromInvoiceRow);
    const map = new Map<string, InvoiceRecord>();
    for (const inv of local) map.set(inv.id, inv);
    for (const inv of cloudItems) map.set(inv.id, inv);

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
    );
    localStorage.setItem(INVOICES_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
};

export const saveInvoice = async (invoice: InvoiceRecord): Promise<boolean> => {
  try {
    const existing = getInvoices();
    const record: InvoiceRecord = { ...invoice, syncedToCloud: false };
    const idx = existing.findIndex((i) => i.id === record.id);
    if (idx >= 0) existing[idx] = record;
    else existing.unshift(record);
    localStorage.setItem(INVOICES_KEY, JSON.stringify(existing));

    let synced = await apiMutate({
      action: 'upsert',
      table: 'invoices',
      row: toInvoiceRow(record),
      onConflict: 'id',
    });
    if (synced === null) {
      const client = await ensureSupabase();
      if (client) {
        const { error } = await client
          .from('invoices')
          .upsert(toInvoiceRow(record), { onConflict: 'id' });
        if (error) console.error('Supabase invoice upsert error:', error);
        synced = !error;
      }
    }
    if (synced) {
      record.syncedToCloud = true;
      localStorage.setItem(
        INVOICES_KEY,
        JSON.stringify(getInvoices().map((i) => (i.id === record.id ? record : i)))
      );
    }
    return true;
  } catch (err) {
    console.error('Save invoice error:', err);
    return false;
  }
};
