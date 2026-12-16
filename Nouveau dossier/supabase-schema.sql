create table if not exists public.erp_records (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    module text not null check (module in ('inventory', 'sales', 'orders', 'movements', 'branches', 'expenses', 'settings')),
    record jsonb not null,
    created_at timestamptz not null default now()
);

create index if not exists erp_records_user_module_idx
    on public.erp_records (user_id, module);

grant select, insert, update, delete on public.erp_records to authenticated;
grant usage on schema public to authenticated;

alter table public.erp_records enable row level security;

drop policy if exists "Users can read their own ERP records" on public.erp_records;
create policy "Users can read their own ERP records"
    on public.erp_records for select
    to authenticated
    using (auth.uid() = user_id);

drop policy if exists "Users can create their own ERP records" on public.erp_records;
create policy "Users can create their own ERP records"
    on public.erp_records for insert
    to authenticated
    with check (auth.uid() = user_id);

drop policy if exists "Users can update their own ERP records" on public.erp_records;
create policy "Users can update their own ERP records"
    on public.erp_records for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own ERP records" on public.erp_records;
create policy "Users can delete their own ERP records"
    on public.erp_records for delete
    to authenticated
    using (auth.uid() = user_id);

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

    delete from public.erp_records where user_id = uid;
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

create index if not exists access_codes_code_idx
    on public.access_codes (code);

create index if not exists access_codes_assigned_email_idx
    on public.access_codes (lower(assigned_email));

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
    using (lower(coalesce(assigned_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));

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
     where upper(btrim(code)) = v_code
     for update;

    if not found then
        return jsonb_build_object(
            'ok', false,
            'reason', 'invalid_code',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if v_row.status <> 'active' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'revoked',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if v_row.assigned_email is not null and btrim(v_row.assigned_email) <> '' then
        if lower(btrim(v_row.assigned_email)) <> v_email then
            return jsonb_build_object(
                'ok', false,
                'reason', 'already_claimed',
                'message', 'Access Denied: A valid 16-character license code is required.'
            );
        end if;

        return jsonb_build_object('ok', true, 'newly_bound', false, 'code', v_row.code);
    end if;

    update public.access_codes
       set assigned_email = v_email
     where id = v_row.id;

    return jsonb_build_object('ok', true, 'newly_bound', true, 'code', v_row.code);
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
     where upper(btrim(code)) = v_code;

    if not found or v_row.status <> 'active' then
        return jsonb_build_object(
            'ok', false,
            'reason', 'invalid_or_revoked',
            'message', 'Access Denied: A valid 16-character license code is required.'
        );
    end if;

    if v_row.assigned_email is not null and btrim(v_row.assigned_email) <> '' then
        if lower(btrim(v_row.assigned_email)) <> v_email then
            return jsonb_build_object(
                'ok', false,
                'reason', 'already_claimed',
                'message', 'Access Denied: A valid 16-character license code is required.'
            );
        end if;
    end if;

    return jsonb_build_object('ok', true, 'code', v_row.code);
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
         where lower(btrim(coalesce(assigned_email, ''))) = v_email
           and status = 'active'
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
