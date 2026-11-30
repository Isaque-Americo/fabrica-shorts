-- Códigos de recuperação de senha (usados só pela função recuperar-senha, com a chave de serviço).
-- Guarda o código embaralhado (sha-256), nunca o código em si.
create table if not exists public.codigos_senha (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  sent_at timestamptz not null default now(),
  sends_hour int not null default 1,
  hour_start timestamptz not null default now()
);
alter table public.codigos_senha enable row level security;
-- sem políticas: ninguém além da chave de serviço lê ou escreve
revoke all on public.codigos_senha from anon, authenticated, public;

-- Para desfazer:
-- drop table public.codigos_senha;
