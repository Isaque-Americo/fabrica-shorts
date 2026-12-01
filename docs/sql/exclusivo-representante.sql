-- Referência exclusiva de representante(s): produto.data.reps = ["<rep_id>", ...]
-- Sem "reps" = todos veem. Com "reps", só o representante listado e os lojistas ligados a ele.
-- Aplicado em 01/12/2026 (5050 só para o Uberdan).
begin;
-- 1) o catálogo de lojista/representante passa a guardar a lista de representantes
create or replace function private.sync_catalog_from_docs()
 returns trigger language plpgsql security definer set search_path to '' as $function$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    IF OLD.col = 'produtos' THEN
      DELETE FROM private.catalog_products WHERE id = OLD.id;
    ELSIF OLD.col = 'reps' THEN
      DELETE FROM private.catalog_representatives WHERE id = OLD.id;
    END IF;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.col = 'produtos' THEN
      INSERT INTO private.catalog_products (id, data)
      VALUES (NEW.id, jsonb_strip_nulls(jsonb_build_object(
          'ref', NEW.data -> 'ref',
          'nome', NEW.data -> 'nome',
          'preco', NEW.data -> 'preco',
          'precoG', COALESCE(NEW.data -> 'precoG', NEW.data -> 'preco'),
          'reps', NEW.data -> 'reps')))
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data;
    ELSIF NEW.col = 'reps' THEN
      INSERT INTO private.catalog_representatives (id, data)
      VALUES (NEW.id, jsonb_build_object('nome', NEW.data -> 'nome', 'regiao', NEW.data -> 'regiao'))
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data;
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;
-- 2) lojista/representante só lê o produto exclusivo se for do seu representante
drop policy if exists catalog_products_read on private.catalog_products;
create policy catalog_products_read on private.catalog_products for select to authenticated using (
  exists (select 1 from public.user_profiles p
          where p.user_id = (select auth.uid())
            and p.role in ('lojista','representante')
            and (jsonb_typeof(catalog_products.data -> 'reps') is distinct from 'array'
                 or catalog_products.data -> 'reps' ? coalesce(p.rep_id, ''))));
-- 3) 5050 exclusivo do Uberdan (o update refaz a linha do catálogo pelo gatilho)
update public.docs set data = data || '{"reps":["84d4de48-586e-4177-88d1-e4802542fec1"]}'::jsonb where id = 'ref5050' and col = 'produtos';
commit;
-- Para desfazer o 5050: update public.docs set data = data - 'reps' where id = 'ref5050';
