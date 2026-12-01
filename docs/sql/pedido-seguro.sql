-- Pedido seguro (aplicado em 01/12/2026, achado no teste com contas de lojista e representante):
-- pela API, lojista/representante conseguia gravar pedido já "Aprovado" e com preço inventado.
-- Agora, em pedido criado por quem NÃO é administrador de pedidos, o banco:
--   * força status "Pendente" e tira ordemId;
--   * recalcula o preço de cada item pelo cadastro (P–GG = preco, G1–G4 = precoG ou preco);
--   * recusa item com quantidade inválida, produto inexistente, sem preço ou exclusivo de outro representante;
--   * recalcula o desconto Pix (5%).
create or replace function private.pedido_seguro()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  it jsonb; novos jsonb := '[]'::jsonb; p jsonb; preco numeric; sub numeric := 0; q numeric; meu_rep text;
begin
  if new.col <> 'pedidos' or private.pode('pedidos', 'mexer') then return new; end if;
  select rep_id into meu_rep from public.user_profiles where user_id = (select auth.uid());
  for it in select * from jsonb_array_elements(coalesce(new.data -> 'itens', '[]'::jsonb)) loop
    q := (it ->> 'qtd')::numeric;
    if q is null or q <= 0 or q <> trunc(q) or q > 100000 then
      raise exception 'Quantidade inválida no pedido.' using errcode = '22023';
    end if;
    select d.data into p from public.docs d where d.col = 'produtos' and d.id = it ->> 'prodId';
    if p is null then raise exception 'Produto do pedido não encontrado.' using errcode = '22023'; end if;
    if jsonb_typeof(p -> 'reps') = 'array' and not (p -> 'reps' ? coalesce(meu_rep, '')) then
      raise exception 'Este produto não está disponível para você.' using errcode = '42501';
    end if;
    preco := case when (it ->> 'tam') in ('G1','G2','G3','G4')
                  then coalesce(nullif(p ->> 'precoG', '')::numeric, nullif(p ->> 'preco', '')::numeric)
                  else nullif(p ->> 'preco', '')::numeric end;
    if coalesce(preco, 0) <= 0 then raise exception 'Produto sem preço não pode entrar em pedido.' using errcode = '22023'; end if;
    novos := novos || jsonb_build_array(it || jsonb_build_object('preco', preco, 'qtd', q));
    sub := sub + q * preco;
  end loop;
  if jsonb_array_length(novos) = 0 then raise exception 'Informe ao menos um item.' using errcode = '22023'; end if;
  new.data := (new.data - 'ordemId') || jsonb_build_object(
    'itens', novos, 'status', 'Pendente',
    'desc', case when new.data ->> 'pag' = 'pix' then round(sub * 5) / 100 else 0 end);
  return new;
end $$;
drop trigger if exists docs_pedido_seguro on public.docs;
create trigger docs_pedido_seguro before insert on public.docs for each row execute function private.pedido_seguro();
-- Para desfazer: drop trigger docs_pedido_seguro on public.docs; drop function private.pedido_seguro();
