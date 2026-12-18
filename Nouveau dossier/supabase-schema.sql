-- ============================================================================
-- Enterprise ERP Suite - Idempotent Supabase Schema & Security Setup
-- Safe to run on fresh or existing Supabase projects (SQL Editor).
--
-- Note on ERP feature fields:
--   All inventory, movement, customer return (avoir), client credit,
--   supplier debt (fournisseurs), daily cash drawer (La Caisse), employee/payroll,
--   POS daily closing Z-reports (pos_closings), and expense fields are stored
--   dynamically inside `public.erp_records.record` (JSONB).
-- ============================================================================

create table if not exists public.erp_records (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    module text not null check (module in ('inventory', 'sales', 'orders', 'movements', 'branches', 'expenses', 'employees', 'pos_closings', 'settings', 'suppliers', 'credits', 'analytics')),
    record jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Safe idempotent column & constraint upgrades for existing databases
alter table public.erp_records add column if not exists record jsonb;
alter table public.erp_records add column if not exists created_at timestamptz not null default now();
alter table public.erp_records add column if not exists updated_at timestamptz not null default now();

-- If an older deployment created `record` as `text`, safely convert it to `jsonb`
do $$
declare
    v_conname text;
begin
    if exists (
        select 1
          from information_schema.columns
         where table_schema = 'public'
           and table_name = 'erp_records'
           and column_name = 'record'
           and data_type <> 'jsonb'
    ) then
        alter table public.erp_records
            alter column record type jsonb
            using (
                case
                    when record is null or btrim(record::text) = '' then '{}'::jsonb
                    else record::jsonb
                end
            );
    end if;

    -- Drop any prior module check constraint or policies regardless of auto-generated name
    for v_conname in
        select c.conname
          from pg_constraint c
          join pg_class t on t.oid = c.conrelid
          join pg_namespace n on n.oid = t.relnamespace
         where n.nspname = 'public'
           and t.relname = 'erp_records'
           and c.contype = 'c'
           and pg_get_constraintdef(c.oid) ilike '%module%'
    loop
        execute format('alter table public.erp_records drop constraint if exists %I', v_conname);
    end loop;
end $$;

alter table public.erp_records
    add constraint erp_records_module_check
    check (module in ('inventory', 'sales', 'orders', 'movements', 'branches', 'expenses', 'employees', 'pos_closings', 'settings', 'suppliers', 'credits', 'analytics'));

create index if not exists erp_records_user_module_idx
    on public.erp_records (user_id, module);

create index if not exists erp_records_record_gin_idx
    on public.erp_records using gin (record jsonb_path_ops);

create index if not exists erp_records_mov_type_date_idx
    on public.erp_records (user_id, module, (record ->> 'type'), (record ->> 'date'));

-- Keep updated_at automatically synced on record updates
create or replace function public.set_erp_records_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists trg_erp_records_updated_at on public.erp_records;
create trigger trg_erp_records_updated_at
    before update on public.erp_records
    for each row
    execute function public.set_erp_records_updated_at();

grant select, insert, update, delete on public.erp_records to authenticated;
grant usage on schema public to authenticated;

alter table public.erp_records enable row level security;

drop policy if exists "Users can read their own ERP records" on public.erp_records;
create policy "Users can read their own ERP records"
    on public.erp_records for select
    to authenticated
    using (auth.uid()::text = user_id::text);

drop policy if exists "Users can create their own ERP records" on public.erp_records;
create policy "Users can create their own ERP records"
    on public.erp_records for insert
    to authenticated
    with check (auth.uid()::text = user_id::text);

drop policy if exists "Users can update their own ERP records" on public.erp_records;
create policy "Users can update their own ERP records"
    on public.erp_records for update
    to authenticated
    using (auth.uid()::text = user_id::text)
    with check (auth.uid()::text = user_id::text);

drop policy if exists "Users can delete their own ERP records" on public.erp_records;
create policy "Users can delete their own ERP records"
    on public.erp_records for delete
    to authenticated
    using (auth.uid()::text = user_id::text);

-- Allows authenticated users to permanently delete their own ERP data and auth account
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'Not authenticated';
    end if;

    delete from public.erp_records where user_id::text = uid::text;
    delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;

-- ============================================================================
-- Client Access Codes (16-Character License Keys) & Admin Management
-- ============================================================================
create table if not exists public.access_codes (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    status text not null default 'active' check (status in ('active', 'revoked')),
    assigned_email text,
    client_note text,
    created_at timestamptz not null default now()
);

-- Safe idempotent column additions if public.access_codes already existed
alter table public.access_codes add column if not exists status text not null default 'active';
alter table public.access_codes add column if not exists assigned_email text;
alter table public.access_codes add column if not exists client_note text;
alter table public.access_codes add column if not exists created_at timestamptz not null default now();

do $$
declare
    v_conname text;
begin
    for v_conname in
        select c.conname
          from pg_constraint c
          join pg_class t on t.oid = c.conrelid
          join pg_namespace n on n.oid = t.relnamespace
         where n.nspname = 'public'
           and t.relname = 'access_codes'
           and c.contype = 'c'
           and pg_get_constraintdef(c.oid) ilike '%status%'
    loop
        execute format('alter table public.access_codes drop constraint if exists %I', v_conname);
    end loop;
end $$;

alter table public.access_codes
    add constraint access_codes_status_check
    check (status::text in ('active', 'revoked'));

create index if not exists access_codes_code_idx
    on public.access_codes (code);

create index if not exists access_codes_assigned_email_idx
    on public.access_codes (lower(assigned_email::text));

create index if not exists access_codes_created_at_idx
    on public.access_codes (created_at desc);

grant select, insert, update, delete on public.access_codes to authenticated;

alter table public.access_codes enable row level security;

drop policy if exists "Admin can manage all access codes" on public.access_codes;
create policy "Admin can manage all access codes"
    on public.access_codes for all
    to authenticated
    using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'imadelghaidouni8@gmail.com')
    with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'imadelghaidouni8@gmail.com');

drop policy if exists "Clients can read their own bound access code" on public.access_codes;
create policy "Clients can read their own bound access code"
    on public.access_codes for select
    to authenticated
    using (lower(coalesce(assigned_email::text, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Atomically verifies a 16-character access code and permanently binds it on first client use
create or replace function public.verify_and_claim_access_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_email text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
    v_code text := upper(btrim(coalesce(p_code, '')));
    v_row public.access_codes%rowtype;
begin
    if v_email = '' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'not_authenticated',
            'message', 'Authentication session is required to validate an access code.'
        );
    end if;

    if v_email = 'imadelghaidouni8@gmail.com' then
        return jsonb_build_object('ok', true, 'admin', true);
    end if;

    if v_code = '' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'missing_code',
            'message', 'Please enter your 16-character access code (XXXX-XXXX-XXXX-XXXX).'
        );
    end if;

    select *
      into v_row
      from public.access_codes
     where upper(btrim(code::text)) = v_code
     for update;

    if not found then
        return jsonb_build_object(
            'ok', false,
            'reason', 'invalid_code',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if coalesce(v_row.status::text, '') <> 'active' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'revoked',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if v_row.assigned_email is not null and btrim(v_row.assigned_email::text) <> '' then
        if lower(btrim(v_row.assigned_email::text)) <> v_email then
            return jsonb_build_object(
                'ok', false,
                'reason', 'already_claimed',
                'message', 'Access Denied: A valid 16-character license code is required.'
            );
        end if;

        return jsonb_build_object('ok', true, 'newly_bound', false, 'code', v_row.code::text);
    end if;

    update public.access_codes
       set assigned_email = v_email
     where id::text = v_row.id::text;

    return jsonb_build_object('ok', true, 'newly_bound', true, 'code', v_row.code::text);
end;
$$;

revoke all on function public.verify_and_claim_access_code(text) from public;
grant execute on function public.verify_and_claim_access_code(text) to authenticated;

-- Verifies a 16-character license code BEFORE account sign-up (blocks uninvited public self-registration)
create or replace function public.check_registration_access_code(p_code text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_email text := lower(btrim(coalesce(p_email, '')));
    v_code text := upper(btrim(coalesce(p_code, '')));
    v_row public.access_codes%rowtype;
begin
    if v_email = 'imadelghaidouni8@gmail.com' then
        return jsonb_build_object('ok', true, 'admin', true);
    end if;

    if v_code = '' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'missing_code',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    select *
      into v_row
      from public.access_codes
     where upper(btrim(code::text)) = v_code;

    if not found or coalesce(v_row.status::text, '') <> 'active' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'invalid_or_revoked',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if v_row.assigned_email is not null and btrim(v_row.assigned_email::text) <> '' then
        if lower(btrim(v_row.assigned_email::text)) <> v_email then
            return jsonb_build_object(
                'ok', false,
                'reason', 'already_claimed',
                'message', 'Access Denied: A valid 16-character license code is required.'
            );
        end if;
    end if;

    return jsonb_build_object('ok', true, 'code', v_row.code::text);
end;
$$;

revoke all on function public.check_registration_access_code(text, text) from public;
grant execute on function public.check_registration_access_code(text, text) to anon, authenticated;

-- Verifies whether the signed-in client still holds an active bound access code
create or replace function public.verify_client_license()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_email text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
begin
    if v_email = '' then
        return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
    end if;

    if v_email = 'imadelghaidouni8@gmail.com' then
        return jsonb_build_object('ok', true, 'admin', true);
    end if;

    if exists (
        select 1
          from public.access_codes
         where lower(btrim(coalesce(assigned_email::text, ''))) = v_email
           and status::text = 'active'
    ) then
        return jsonb_build_object('ok', true, 'admin', false);
    end if;

    return jsonb_build_object(
        'ok', false,
        'reason', 'revoked_or_missing',
        'message', 'Access Denied: A valid 16-character license code is required.'
    );
end;
$$;

revoke all on function public.verify_client_license() from public;
grant execute on function public.verify_client_license() to authenticated;
