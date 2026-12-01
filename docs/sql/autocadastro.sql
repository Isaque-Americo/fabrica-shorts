-- Autocadastro de lojista/representante pela tela de login (01/12/2026).
-- Grava um pré-cadastro PENDENTE em docs/cadastros; o administrador ativa pela aba Cadastros.
-- Proteções: campos em lista fechada e com tamanho limitado, usuário único e válido,
-- no máximo 10 autocadastros por hora no sistema todo (contra robôs).
create or replace function public.solicitar_cadastro(p jsonb)
returns text language plpgsql security definer set search_path to '' as $$
declare
  tipo text := p ->> 'tipo';
  u text := lower(trim(coalesce(p ->> 'username', '')));
  d jsonb := '{}'::jsonb; k text; v text;
  campos text[];
begin
  if tipo not in ('lojista', 'representante') then raise exception 'Escolha lojista ou representante.' using errcode = '22023'; end if;
  if u !~ '^[a-z0-9.]{3,30}$' then raise exception 'O usuário deve ter de 3 a 30 letras minúsculas, números ou ponto, sem espaço.' using errcode = '22023'; end if;
  if exists (select 1 from public.docs where col = 'cadastros' and lower(data ->> 'username') = u)
     or exists (select 1 from auth.users where lower(email) = u || '@fabrica.interno') then
    raise exception 'Esse usuário já existe. Escolha outro.' using errcode = '23505';
  end if;
  if (select count(*) from public.docs where col = 'cadastros' and data ->> 'origem' = 'autocadastro'
        and (data ->> 'updated_at')::timestamptz > now() - interval '1 hour') >= 10 then
    raise exception 'Muitos cadastros agora. Tente de novo mais tarde.' using errcode = '54000';
  end if;
  campos := case when tipo = 'lojista'
    then array['store_name','razaoSocial','cnpj','nome','email','telefone','municipio','uf','obs']
    else array['nome','cpf','email','fone','cidade','uf','regiao','obs'] end;
  foreach k in array campos loop
    v := left(trim(coalesce(p ->> k, '')), 160);
    if v <> '' then d := d || jsonb_build_object(k, v); end if;
  end loop;
  if tipo = 'lojista' and coalesce(d ->> 'store_name', '') = '' then raise exception 'Informe o nome da loja.' using errcode = '22023'; end if;
  if tipo = 'lojista' and length(regexp_replace(coalesce(d ->> 'cnpj', ''), '\D', '', 'g')) <> 14 then raise exception 'Informe um CNPJ com 14 números.' using errcode = '22023'; end if;
  if tipo = 'representante' and coalesce(d ->> 'nome', '') = '' then raise exception 'Informe seu nome.' using errcode = '22023'; end if;
  if coalesce(d ->> 'email', '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Informe um e-mail válido (é por ele que você recupera a senha).' using errcode = '22023'; end if;
  if d ? 'uf' then d := d || jsonb_build_object('uf', upper(left(d ->> 'uf', 2))); end if;
  insert into public.docs (col, data) values ('cadastros', d || jsonb_build_object(
    'username', u, 'tipoCadastro', tipo, 'acessoStatus', 'pendente', 'origem', 'autocadastro',
    'dadosPreenchidos', true, 'updated_at', now()));
  return u;
end $$;
revoke all on function public.solicitar_cadastro(jsonb) from public;
grant execute on function public.solicitar_cadastro(jsonb) to anon, authenticated;
-- Para desfazer: drop function public.solicitar_cadastro(jsonb);
