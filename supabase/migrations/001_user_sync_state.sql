-- WordListener Web: per-user sync blob (v1)
create table if not exists public.user_sync_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null,
  revision int not null default 1,
  updated_at timestamptz not null default now(),
  device_id text
);

alter table public.user_sync_state enable row level security;

create policy "Users can read own sync state"
  on public.user_sync_state
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own sync state"
  on public.user_sync_state
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own sync state"
  on public.user_sync_state
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.set_user_sync_state_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_sync_state_updated_at on public.user_sync_state;

create trigger user_sync_state_updated_at
  before update on public.user_sync_state
  for each row
  execute function public.set_user_sync_state_updated_at();
