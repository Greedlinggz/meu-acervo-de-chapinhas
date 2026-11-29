-- Banco do Meu Acervo de Chapinhas
-- Compatível com Supabase (PostgreSQL). Execute no SQL Editor do seu projeto.

create table if not exists public.chapinhas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  nome text not null,
  fabricante_tinta text,
  codigo_cor text,
  marca_veiculo text,
  modelo_veiculo text,
  ano_veiculo text,
  acabamento text,
  localizacao text,
  observacoes text,
  foto_path text,
  foto_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chapinhas_nome_nao_vazio check (length(trim(nome)) > 0)
);

alter table public.chapinhas
  add column if not exists foto_url text;

create index if not exists chapinhas_user_created_idx
  on public.chapinhas (user_id, created_at desc);

alter table public.chapinhas enable row level security;

drop policy if exists "Usuários leem suas chapinhas" on public.chapinhas;
create policy "Usuários leem suas chapinhas"
  on public.chapinhas for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Usuários adicionam suas chapinhas" on public.chapinhas;
create policy "Usuários adicionam suas chapinhas"
  on public.chapinhas for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Usuários alteram suas chapinhas" on public.chapinhas;
create policy "Usuários alteram suas chapinhas"
  on public.chapinhas for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Usuários removem suas chapinhas" on public.chapinhas;
create policy "Usuários removem suas chapinhas"
  on public.chapinhas for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.chapinhas to authenticated;

create or replace function public.atualizar_data_modificacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists chapinhas_atualizar_data_modificacao
  on public.chapinhas;
create trigger chapinhas_atualizar_data_modificacao
  before update on public.chapinhas
  for each row execute function public.atualizar_data_modificacao();

-- Bucket privado usado pelo site original para guardar fotos.
insert into storage.buckets (id, name, public)
values ('chapinhas', 'chapinhas', false)
on conflict (id) do update set public = false;

drop policy if exists "Usuários leem suas fotos de chapinhas" on storage.objects;
create policy "Usuários leem suas fotos de chapinhas"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Usuários enviam suas fotos de chapinhas" on storage.objects;
create policy "Usuários enviam suas fotos de chapinhas"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Usuários alteram suas fotos de chapinhas" on storage.objects;
create policy "Usuários alteram suas fotos de chapinhas"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Usuários removem suas fotos de chapinhas" on storage.objects;
create policy "Usuários removem suas fotos de chapinhas"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
