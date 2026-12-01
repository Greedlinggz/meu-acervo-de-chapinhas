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
  ano_veiculo text not null default '',
  acabamento text,
  localizacao text not null default '',
  observacoes text not null default '',
  foto_path text,
  foto_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chapinhas_nome_nao_vazio check (length(trim(nome)) > 0)
);

alter table public.chapinhas
  add column if not exists foto_url text;

alter table public.chapinhas
  alter column localizacao set default '';

update public.chapinhas
  set localizacao = ''
  where localizacao is null;

alter table public.chapinhas
  alter column localizacao set not null;

alter table public.chapinhas
  alter column ano_veiculo set default '';

update public.chapinhas
  set ano_veiculo = ''
  where ano_veiculo is null;

alter table public.chapinhas
  alter column ano_veiculo set not null;

alter table public.chapinhas
  alter column observacoes set default '';

update public.chapinhas
  set observacoes = ''
  where observacoes is null;

alter table public.chapinhas
  alter column observacoes set not null;

create index if not exists chapinhas_user_created_idx
  on public.chapinhas (user_id, created_at desc);

alter table public.chapinhas enable row level security;

create or replace function public.usuario_maior_de_idade()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  data_nascimento date;
begin
  select case
    when u.raw_user_meta_data->>'birth_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then (u.raw_user_meta_data->>'birth_date')::date
    else null
  end
  into data_nascimento
  from auth.users as u
  where u.id = (select auth.uid());

  return data_nascimento is not null
    and data_nascimento <= (current_date - interval '18 years')::date;
exception
  when invalid_datetime_format or datetime_field_overflow then
    return false;
end;
$$;

revoke all on function public.usuario_maior_de_idade() from public;
grant execute on function public.usuario_maior_de_idade() to authenticated;

drop policy if exists "Usuários leem suas chapinhas" on public.chapinhas;
create policy "Usuários leem suas chapinhas"
  on public.chapinhas for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários adicionam suas chapinhas" on public.chapinhas;
create policy "Usuários adicionam suas chapinhas"
  on public.chapinhas for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários alteram suas chapinhas" on public.chapinhas;
create policy "Usuários alteram suas chapinhas"
  on public.chapinhas for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.usuario_maior_de_idade())
  )
  with check (
    (select auth.uid()) = user_id
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários removem suas chapinhas" on public.chapinhas;
create policy "Usuários removem suas chapinhas"
  on public.chapinhas for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.usuario_maior_de_idade())
  );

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
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários enviam suas fotos de chapinhas" on storage.objects;
create policy "Usuários enviam suas fotos de chapinhas"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários alteram suas fotos de chapinhas" on storage.objects;
create policy "Usuários alteram suas fotos de chapinhas"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (select public.usuario_maior_de_idade())
  )
  with check (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (select public.usuario_maior_de_idade())
  );

drop policy if exists "Usuários removem suas fotos de chapinhas" on storage.objects;
create policy "Usuários removem suas fotos de chapinhas"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chapinhas'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (select public.usuario_maior_de_idade())
  );
