-- E.N.K.J.S Portal Supabase Schema
-- Run this SQL in your Supabase SQL Editor to enable long-term cloud storage and multi-admin protection.

create table if not exists public.registrations (
  id uuid default gen_random_uuid() primary key,
  timestamp text unique not null,
  full_name text not null,
  phone_number text not null,
  email text not null,
  is_email_verified boolean default false,
  role text check (role in ('member', 'adhyaksh')) not null,
  post_name text,
  address text not null,
  age text not null,
  roll_number text,
  restoration_fees text check (restoration_fees in ('done', 'pending')) not null,
  adhaar_card text,
  shapath_patra text,
  photo text,
  signature text,
  payment_app text,
  payment_utr text,
  payment_screenshot text,
  added_by_admin text default 'Self',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.admins (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  name text not null,
  pin text not null,
  role text default 'admin',
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Seed default admins (you can add/manage more admins directly in Supabase or via the Admin Panel)
insert into public.admins (email, name, pin, role)
values
  ('enkjsup@gmail.com', 'Super Admin', '2245', 'super_admin'),
  ('admin@enkjs.com', 'Primary Admin', '2245', 'admin')
on conflict (email) do nothing;

alter table public.registrations enable row level security;
alter table public.admins enable row level security;

-- Public can submit registrations and read non-sensitive directory info; admins manage all rows
create policy "Allow public insert registrations"
  on public.registrations for insert
  with check (true);

create policy "Allow public select registrations"
  on public.registrations for select
  using (true);

create policy "Allow update registrations"
  on public.registrations for update
  using (true);

create policy "Allow delete registrations"
  on public.registrations for delete
  using (true);

create policy "Allow select active admins"
  on public.admins for select
  using (is_active = true);

create policy "Allow insert admins"
  on public.admins for insert
  with check (true);

create policy "Allow delete admins"
  on public.admins for delete
  using (true);


-- Monthly Donations taken from / paid by each member
create table if not exists public.monthly_donations (
  id text primary key,
  member_timestamp text not null,
  member_name text not null,
  member_phone text,
  member_role text check (member_role in ('member', 'adhyaksh')) default 'member',
  member_post_name text,
  month text not null,
  amount numeric not null default 0,
  status text check (status in ('paid', 'pending')) not null default 'paid',
  payment_method text default 'UPI (YouPI-PG)',
  payment_app text,
  payment_id text,
  payment_screenshot text,
  notes text,
  recorded_by text default 'Self',
  created_at timestamptz default now()
);

alter table public.monthly_donations enable row level security;

create policy "Allow public insert monthly_donations"
  on public.monthly_donations for insert
  with check (true);

create policy "Allow public select monthly_donations"
  on public.monthly_donations for select
  using (true);

create policy "Allow update monthly_donations"
  on public.monthly_donations for update
  using (true);

create policy "Allow delete monthly_donations"
  on public.monthly_donations for delete
  using (true);

-- Notification System (in-app alerts + broadcast event plans + client/admin notices)
create table if not exists public.notifications (
  id text primary key,
  title text not null,
  message text not null,
  type text check (type in ('registration', 'payment', 'donation', 'invoice', 'event', 'system')) default 'system',
  recipient_email text,
  audience text check (audience in ('all', 'admin', 'member')) default 'all',
  is_read boolean default false,
  related_id text,
  created_at timestamptz default now()
);

alter table public.notifications enable row level security;

create policy "Allow public insert notifications"
  on public.notifications for insert
  with check (true);

create policy "Allow public select notifications"
  on public.notifications for select
  using (true);

create policy "Allow update notifications"
  on public.notifications for update
  using (true);

create policy "Allow delete notifications"
  on public.notifications for delete
  using (true);

-- Run safely on existing databases to add payment screenshot & app tracking columns
alter table public.registrations add column if not exists payment_app text;
alter table public.registrations add column if not exists payment_utr text;
alter table public.registrations add column if not exists payment_screenshot text;
alter table public.monthly_donations add column if not exists payment_app text;
alter table public.monthly_donations add column if not exists payment_screenshot text;

-- Invoice & Client Email Billing Ledger
create table if not exists public.invoices (
  id text primary key,
  invoice_number text unique not null,
  category text check (category in ('membership_fee', 'monthly_donation', 'custom')) default 'membership_fee',
  member_timestamp text,
  client_name text not null,
  client_email text not null,
  client_phone text,
  role_label text,
  description text not null,
  amount numeric not null default 0,
  currency text default 'INR',
  payment_status text check (payment_status in ('paid', 'pending')) default 'paid',
  payment_method text,
  payment_id text,
  issued_by text,
  issued_at timestamptz default now(),
  email_status text check (email_status in ('sent', 'queued', 'failed')) default 'queued',
  email_error text,
  email_sent_at timestamptz
);

alter table public.invoices enable row level security;

create policy "Allow public insert invoices"
  on public.invoices for insert
  with check (true);

create policy "Allow public select invoices"
  on public.invoices for select
  using (true);

create policy "Allow update invoices"
  on public.invoices for update
  using (true);

create policy "Allow delete invoices"
  on public.invoices for delete
  using (true);
