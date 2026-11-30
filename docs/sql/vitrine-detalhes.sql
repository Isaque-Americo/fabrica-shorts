-- Vitrine pública: correção de segurança + detalhes da página do modelo
-- NÃO foi executado. Rodar no SQL Editor do Supabase só depois de publicar a versão
-- do app que já não pede preço à vitrine (senão a vitrine antiga, que pede preço, quebra).

-- 1) SEGURANÇA (urgente, pode rodar já): a vista "vitrine" dava a visitantes sem login
--    permissão de inserir, alterar e APAGAR. Como a vista é do dono "postgres" e não usa
--    security_invoker, essas operações passam por cima do RLS da tabela docs.
revoke insert, update, delete, truncate, references, trigger
  on public.vitrine from anon, authenticated;

-- 2) Nova vitrine: sem preço (preço só depois do login) e com os detalhes da página do
--    modelo (campo data->'vit' do produto: descrição, tecido, composição, modelagem,
--    cuidados, cores, destaques, modelo veste, tabela de medidas).
begin;
drop view public.vitrine;
create view public.vitrine with (security_invoker = false) as
select id,
       data ->> 'ref'                    as ref,
       data ->> 'nome'                   as nome,
       nullif(data ->> 'imgF', '')       as img_frente,
       nullif(data ->> 'imgC', '')       as img_costas,
       coalesce(data -> 'vit', '{}'::jsonb) as vit
  from docs d
 where col = 'produtos';
revoke all on public.vitrine from anon, authenticated;
grant select on public.vitrine to anon, authenticated;
commit;
