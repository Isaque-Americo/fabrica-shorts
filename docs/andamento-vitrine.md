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
