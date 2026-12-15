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
