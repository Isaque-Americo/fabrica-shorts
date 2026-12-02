-- Bucket privado para anexos do Financeiro (notas de fornecedor, boletos, recibos). Aplicado em 2026-12-02.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('financeiro','financeiro',false,15728640,array['application/pdf','text/xml','application/xml','image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;
create policy financeiro_ver on storage.objects for select to authenticated using (bucket_id='financeiro' and private.pode('financeiro','ver'));
create policy financeiro_inserir on storage.objects for insert to authenticated with check (bucket_id='financeiro' and private.pode('financeiro','mexer'));
create policy financeiro_alterar on storage.objects for update to authenticated using (bucket_id='financeiro' and private.pode('financeiro','mexer'));
create policy financeiro_apagar on storage.objects for delete to authenticated using (bucket_id='financeiro' and private.pode('financeiro','mexer'));
-- e a coleção 'fin' na área 'financeiro': private.area_da_col ganhou "when 'fin' then 'financeiro'".
