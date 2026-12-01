-- Ranking dos modelos mais pedidos por todas as lojas (para o painel do lojista).
-- Devolve só referência, nome e peças: nada de cliente, representante ou valor.
create or replace function public.mais_pedidos(dias int default 30)
returns table(ref text, nome text, pecas bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.data->>'ref', split_part(i->>'desc',' ',1)) as ref,
         coalesce(p.data->>'nome', '') as nome,
         sum(coalesce((i->>'qtd')::numeric,0))::bigint as pecas
  from public.docs d
  cross join lateral jsonb_array_elements(coalesce(d.data->'itens','[]'::jsonb)) i
  left join public.docs p on p.col = 'produtos' and p.id = i->>'prodId'
  where d.col = 'pedidos'
    and coalesce(d.data->>'status','Pendente') not in ('Cancelado','Recusado')
    and (d.data->>'data') ~ '^\d{4}-\d{2}-\d{2}$'
    and (d.data->>'data')::date >= current_date - least(greatest(dias,1),365)
    and auth.uid() is not null
  group by 1, 2
  order by 3 desc
  limit 8
$$;
revoke all on function public.mais_pedidos(int) from public, anon;
grant execute on function public.mais_pedidos(int) to authenticated;

-- Para desfazer:
-- drop function public.mais_pedidos(int);
