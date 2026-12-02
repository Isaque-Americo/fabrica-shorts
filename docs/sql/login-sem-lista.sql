-- Fecha a lista pública de lojistas e representantes usada antes no login.
-- Rodar SÓ depois que o app que não chama mais login_options estiver no ar.
revoke execute on function public.login_options(text) from public, anon, authenticated;

-- Para desfazer:
-- grant execute on function public.login_options(text) to anon, authenticated;

-- ATUALIZAÇÃO 01/12/2026: a pedido do dono, a lista de nomes voltou ao login (usuários esquecem o usuário).
-- Foi rodado: grant execute on function public.login_options(text) to anon, authenticated;
