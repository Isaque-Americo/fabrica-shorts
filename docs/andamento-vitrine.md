# Andamento do app OUTLINE (atualizado em 02/12/2026)

Arquivo de continuidade: ler isto antes de retomar. Tudo abaixo está publicado (main) e no Supabase.

## Resumo do estado atual

- **Vitrine pública:** 9 refs do catálogo 26/27 (Ergonomic Flex 1010/1020/1030, Techno Light 4010/4020/5060, Malha Active 5010/5040/5070). Cartões e página do modelo abrem na foto do short; fotos com modelo, short e bolsos nas miniaturas. 5050 (tactel pesado) fora da vitrine e exclusivo do Uberdan.
- **Cores padrão:** Preto, Marinho, Chumbo, Verde militar (outras só com estoque).
- **Login:** lista de nomes para lojista/representante (caixa de seleção); admin digita e-mail. "Esqueci minha senha" com código por e-mail (Gmail). "Quero me cadastrar" com campos do cadastro do admin; lojista obrigado a ter representante; admin recebe e-mail a cada cadastro.
- **Senhas:** mínimo 10, maiúscula, minúscula, número (Supabase + app); senha inicial forte gerada na ativação.
- **Painéis:** admin (meta do mês, atrasados, parados, estoque baixo, modelos mais pedidos, comissões com Já pago/A pagar), representante e "Meu resumo" do lojista.
- **Pedidos:** PDF, WhatsApp (compartilha PDF no celular) e e-mail com PDF automático ao criar (enviar-pedido). Banco força pedido de não-admin como Pendente e com preço do cadastro (pedido-seguro).
- **Funções no Supabase:** gerenciar-acesso, recuperar-senha, novo-cadastro, enviar-pedido, ler-pedido, gerenciar-administradores. Temporárias desativadas (410): carga-fotos, teste-acesso (podem ser apagadas no painel).
- **SQL aplicado:** ver docs/sql/ (cada arquivo diz o que faz e como desfazer).

## Pendências do dono

- Preço e consumo das refs novas sem preço: 1020, 1030, 4010, 4020, 5040 (até isso ficam fora do catálogo e dos pedidos).
- Rendimento da Malha Active (era calculado com 170 g/m², tecido é 140).
- E-mail de 2 lojistas que estão sem e-mail no cadastro.
- Tabela de medidas e modelagem na página de cada modelo.
- Ideia futura: WhatsApp automático (API paga), separar vitrine do app.

---

# Andamento da vitrine (parada em 29/11/2026)

Arquivo de continuidade: ler isto antes de retomar o trabalho na vitrine.

## Estado atual

- Branch de trabalho: `claude/eloquent-davinci-698liw`.
- **Prontos na branch, ainda NÃO publicados** (esperando o dono aprovar):
  - `60f453b`: seção "Modelos" sem preço. Foto grande sem moldura, nome e "Ref." embaixo, contagem "Modelos (n)", ordenar por referência ou nome. Preço também saiu do passo 01 e do rodapé, e a consulta da vitrine não pede mais preço.
  - `7bd78ea`: página de cada modelo (`#modelo/REF`). Fotos de frente e costas à esquerda; nome, referência, tamanhos e botões de entrar à direita. Voltar do navegador funciona.
- No ar (main): logo em quadradinhos como pista de corrida (ciclo de entrada e saída pelo caminho inverso), título que corre letra por letra, cursor nas letras e no logo, botões magnéticos, barra do topo só com "OUTLINE" que some ao rolar, faixa de 3 passos em ciclo, ajustes de celular, seta de voltar entre vitrine e login.

## Decisões do dono

- Preço não aparece na vitrine pública; só depois do login.
- Cores da marca ficam (laranja e preto). A direção "Mesa limpa" foi testada e retirada.
- Toda publicação: mostrar print ou GIF antes, publicar só com aprovação, e sempre acompanhar o deploy depois do merge na main.
- Na página do modelo ele quer: tecido, descrição e guia de medidas.

## Próximo passo (onde paramos)

Referência analisada: página de produto da Alpha. Relatório: https://claude.ai/artifact/7XrSyMZNASX699jvZE7Cor

Sugestão feita ao dono, aguardando resposta:

1. **Feito em 30/11 (na branch, aguardando publicação)**, na página do modelo:
   - galeria em grade no computador, carrossel no celular e zoom ao clicar (com miniaturas; Esc fecha);
   - tamanhos em duas linhas (P–GG e G1–G4), só leitura;
   - barra fixa no celular: "Entrar para ver preço e pedir".
2. **Depois, com mudança no banco** (precisa de aprovação; regra do projeto: não escrever no banco sem o dono):
   - campos novos no cadastro de produtos: descrição, composição, modelagem, cuidados de lavagem, fotos extras com ordem, agrupador de cores;
   - tabela de medidas cadastrada por grade e ligada a vários modelos;
   - liberar tecido e os campos novos na vista pública `vitrine` do Supabase.
3. Ponto de segurança: a vista pública `vitrine` ainda entrega preço via API, mesmo sem aparecer na tela. Para esconder de verdade, é preciso alterar a vista (mudança no banco, com aprovação).

## Pendências

- Laranja aparecendo vermelho no celular do dono: foi colocado `color-scheme`/`theme-color`; falta ele confirmar no aparelho, e dizer o navegador e se o modo escuro está ligado.
- Skill `review-animations` (de emilkowalski/skills) está em `.claude/skills/review-animations/`.

## 30/11: campos da vitrine no cadastro e alerta de segurança

- Cadastro de produtos ganhou o grupo "Página do modelo na vitrine (opcional)": descrição, tecido, composição, modelagem, modelo veste, cuidados, cores, até 3 destaques e tabela de medidas (cintura, quadril, comprimento por tamanho). Fica em `produto.vit` (não muda a estrutura do banco).
- Página do modelo mostra o que estiver preenchido: destaques com ícone, cores, caixa "Tabela de medidas" (abre a tabela), descrição e ficha técnica.
- A página só recebe esses campos depois de rodar `docs/sql/vitrine-detalhes.sql` (ainda NÃO executado).
- **Segurança (urgente):** a vista `vitrine` dava a `anon` e `authenticated` permissão de INSERT/UPDATE/DELETE, com dono postgres e sem security_invoker, ou seja, passando por cima do RLS de `docs`. A parte 1 do SQL revoga isso. Precisa de aprovação do dono para rodar.
- Ordem: publicar o app (que não pede mais preço à vitrine) e só depois rodar a parte 2 do SQL (que tira o preço da vista). A parte 1 pode rodar já.

## 30/11: aplicado

- PR #32 publicado (deploy ok): seção Modelos sem preço, página de cada modelo, campos da vitrine no cadastro.
- SQL aplicado no Supabase: vista `vitrine` só leitura para anon/authenticated, sem preço, com a coluna `vit`. Conferido: lista ok, `vit` vem, `preco` não existe mais, DELETE anônimo dá "permission denied".
- Próximo: o dono preenche os campos da vitrine no cadastro do 1010; fotos com modelo ficam para quando Canva ou Gemini (cobrança) liberarem.
- Pendente sugerido: auditar as outras vistas públicas (ex.: catalogo_produtos, catalogo_representantes) com o mesmo problema de permissão.

## 30/11: pente fino publicado

- PR #35: formulários em passos com resumo ao vivo (material, ficha, representante, entrada, pedidos, cadastros).
- PR #36: leitor de PDF sob demanda, fonte de ícones sem uso removida, nomes em botões de símbolo, grade do pedido na largura toda, login de lojista/representante pelo usuário digitado.
- Banco: `docs/sql/login-sem-lista.sql` aplicado (login_options fechado para anon/authenticated).
- Vistas catalogo_* auditadas: ok (invoker, só leitura, só autenticado).
- Pendente do dono: ligar proteção contra senhas vazadas no painel do Supabase; fotos dos modelos.

## 30/11: senhas

- Regra de senha no Supabase: mín. 10, maiúscula, minúscula e número. App alinhado.
- gerenciar-acesso v9: senha inicial forte e única por conta (janela Conta ativada).
- recuperar-senha v1 + tabela codigos_senha (docs/sql/codigos-senha.sql): Esqueci minha senha para todos, código no e-mail do cadastro via Gmail (segredos GMAIL_USER e GMAIL_APP_PASSWORD).
- Falta: teste real de envio com a conta do dono.

## 01/12: painéis publicados (onde paramos)

- PR #42: painel do admin (cartão Vendido com mês, valores no gráfico e etapas, setas, tabela de representantes).
- PR #43: admin com atrasados, entregas em 7 dias, parados, estoque baixo com nome, modelos mais pedidos; painel novo do representante; aba Meu resumo do lojista (abre primeiro).
- Banco: função public.mais_pedidos(dias) criada (docs/sql/mais-pedidos.sql), só para logados, devolve ref/nome/peças.
- Recuperação de senha testada pelo dono: funcionou (e-mail chegou).
- Falta: dono conferir os painéis com conta real de lojista e representante.
- Ideias pendentes: meta de vendas do mês (barra no cartão Vendido); marcar comissão paga; separar vitrine do app quando entrarem as fotos; fotos dos modelos.

## 01/12: meta e comissão

- PR #44: meta de vendas do mês (config tipo meta: padrao + meses AAAA-MM), barra no cartão Vendido.
- PR #45: comissão paga em reps.data.pagos [{id,valor,data,obs}]; colunas Comissão/Já pago/A pagar, botão Pagar, histórico com desfazer; representante vê Comissão a receber.
- Próximo da lista: fotos dos modelos na vitrine (e separar vitrine do app junto).

## 01/12: textos da vitrine

- Gravado produto.vit nas 5 refs (1010, 5010, 5050, 5060, 5070): descrição, tecido, composição, cuidados, cores, 3 destaques. Sem medidas/modelagem (dono preenche). Composição do 5060 vazia no cadastro do tecido.
- Faltam fotos: 5050, 5060, 5070.

## 01/12: catálogo 26/27 aplicado

- 9 refs na vitrine: Ergonomic Flex 1010/1020/1030, Techno Light 4010/4020/5060, Malha Active 5010/5040/5070. 5050 (tactel pesado) fora da vitrine (naVitrine=false), só para o Uberdan.
- Tecidos renomeados com código e composição do catálogo; preço e rendimento iguais. Conferir rendimento da Malha Active (era 170 g/m², agora 140).
- Refs novas sem preço: ficam fora do catálogo e dos pedidos até ter preço (temPreco no app).
- Fotos: 18 recortes do catálogo entregues ao dono para subir pelo app.
- Pendente: preços e consumo das refs novas; restringir 5050 só aos lojistas do Uberdan (não feito).

## 01/12: 5050 exclusivo do Uberdan

- produto.data.reps=[rep_id] = exclusivo. Banco: gatilho sync_catalog_from_docs copia reps; política catalog_products_read só mostra para o rep listado e os lojistas dele (docs/sql/exclusivo-representante.sql). Testado.
- App: campo Disponível para no cadastro do produto (na branch).

## 01/12: fotos do catálogo na vitrine

- 18 fotos (frente/costas) das 9 refs gravadas em storage produtos + imgF/imgC, via função temporária carga-fotos (senha de uso único; já desativada, responde 410). Pode ser apagada no painel: Edge Functions > carga-fotos > Delete.
- Fotos antigas de 1010 e 5010 continuam no armazenamento (não apagadas).

## 01/12: fotos extras

- PR #48: produto.fotosExtra (cadastro + miniaturas na página do modelo). Vista vitrine ganhou coluna fotos.
- 1010 e 5010: fotos antigas do short voltaram como extras. 12 detalhes de bolso do catálogo enviados como extras nas 9 refs (função carga-fotos usada de novo e desativada, v4 responde 410).

## 01/12: teste completo lojista e representante

- Contas teste.rep/teste.loja criadas, testadas e apagadas (função teste-acesso, desativada). Contador de pedidos voltou para 10.
- Achado e corrigido: lojista/representante gravava pelo API pedido já Aprovado e com preço inventado. Gatilho docs_pedido_seguro (docs/sql/pedido-seguro.sql) força Pendente, recalcula preço e desconto Pix e recusa produto sem preço, exclusivo de outro rep e quantidade inválida.
- Observação: grade do pedido mostra 6 cores mesmo para refs só Preto (cores vêm do padrão quando o produto não tem cores).

## 01/12: cores

- PR #49: CORES_BASE = Preto, Marinho, Chumbo, Verde militar; outras só com estoque (5050 Gelo, 5060 Petróleo hoje).
- Vitrine: vit.cores das 9 refs = as 4 padrão.

## 01/12: fotos do short por IA

- PR #50: página do modelo abre na 1ª foto extra.
- 7 fotos do short geradas no Figma (arquivo 'Fotos shorts vitrine') e gravadas como 1ª foto extra de 1020, 1030, 4010, 4020, 5060, 5040, 5070 (servidor baixou do Figma; carga-fotos v6 desativada).

## 01/12: login

- Volta a lista de nomes no login de lojista/representante (pedido do dono; facilidade > risco de expor nomes). login_options liberado de novo para anon/authenticated.
- Marca do login: só OUTLINE, maior (sem logo e sem CONFECÇÃO). Esqueci minha senha visível para todos e já preenchido com o nome escolhido.

## 01/12: autocadastro

- Função solicitar_cadastro (docs/sql/autocadastro.sql, aplicada): pré-cadastro pendente pela tela de login, campos em lista fechada, usuário único, 10/hora.
- App (na branch): link Quero me cadastrar no login; painel avisa cadastros novos; aba Cadastros > Representante virou tabela com Criar representante (antes mostrava só o Uberdan).

## 01/12: pedido em PDF, WhatsApp e e-mail

- App (na branch): botões Baixar PDF (jsPDF sob demanda), WhatsApp (compartilha o PDF no celular; resumo em texto no computador) e Enviar por e-mail no pedido; e-mail automático ao criar.
- Função enviar-pedido (publicada): destinatários só dos cadastros (loja por store_name = cliente; rep por rep_id e aba Representantes); automático 1 vez por pedido; reenvio 1 a cada 2 min. Testada com contas temporárias (apagadas).
- Autocadastro: campos do cadastro do admin, lojista obriga representante (representantes_publicos), aviso por e-mail ao admin (função novo-cadastro).
- 2 lojistas sem e-mail no cadastro: não recebem o pedido por e-mail até completar.
