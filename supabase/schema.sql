-- Nextup sync schema.
-- Run this once: Supabase dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.nextup_items (
  user_id    uuid   not null references auth.users (id) on delete cascade,
  id         text   not null,
  data       jsonb  not null,
  updated_at bigint not null,
  deleted_at bigint,
  primary key (user_id, id)
);

create index if not exists nextup_items_user_idx on public.nextup_items (user_id);

-- Each person can only ever see and change their own rows.
alter table public.nextup_items enable row level security;

drop policy if exists "nextup_select_own" on public.nextup_items;
create policy "nextup_select_own" on public.nextup_items
  for select using (auth.uid() = user_id);

drop policy if exists "nextup_insert_own" on public.nextup_items;
create policy "nextup_insert_own" on public.nextup_items
  for insert with check (auth.uid() = user_id);

drop policy if exists "nextup_update_own" on public.nextup_items;
create policy "nextup_update_own" on public.nextup_items
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "nextup_delete_own" on public.nextup_items;
create policy "nextup_delete_own" on public.nextup_items
  for delete using (auth.uid() = user_id);

-- Live updates between devices.
do $$
begin
  alter publication supabase_realtime add table public.nextup_items;
exception when duplicate_object then null;
end $$;
