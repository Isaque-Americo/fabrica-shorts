-- Correção (02/12/2026): representante não conseguia ligar pedido a uma conta de lojista.
-- A regra comparava o nome da loja com s.data->>'cliente' (campo que não existe) e recusava sempre.
-- Agora compara com o cliente do pedido. Como catalogo_lojas só mostra ao representante as lojas DELE,
-- ele só consegue ligar pedido às próprias lojas (testado: loja de outro representante é recusada).
alter policy docs_representative_insert_assigned_order on public.docs with check (
  (col = 'pedidos')
  and ((data ->> 'repId') = (select p.rep_id from public.user_profiles p where p.user_id = (select auth.uid()) and p.role = 'representante'))
  and ((owner_id is null) or exists (select 1 from public.catalogo_lojas s where s.id = docs.owner_id::text and (s.data ->> 'nome') = (docs.data ->> 'cliente')))
);
