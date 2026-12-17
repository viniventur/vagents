# A cor do "Sem grupo"

Data: 2026-12-16. Branch: `feat/mover-grupos` (depois do 0.8.0). Versão: 0.8.1.

## O que é

Os grupos têm uma cor que você escolhe pelo botão de cor do cabeçalho. O "Sem grupo" não tem esse botão:
ele não é um grupo guardado (não está em `org.grupos`), e todo o código da cor lê `g?.cor`. Esta mudança
dá ao "Sem grupo" a sua cor, escolhida do mesmo jeito.

## Para você

- O cabeçalho do "Sem grupo" ganha o botão de cor, antes do nome, no mapa e na Lista, como os grupos. Ele
  abre o mesmo seletor, com o título `Cor do “Sem grupo”`; **Usar o padrão** tira a cor.
- Com uma cor, o "Sem grupo" continua com cara de "Sem grupo" (o usuário escolheu o "tracejado
  colorido"):
  - a borda continua tracejada, na cor (a mesma mistura da borda dos grupos:
    `color-mix(in oklab, cor 55%, var(--faixa))`);
  - o fundo, que hoje é transparente, ganha um tom leve da cor por cima do mapa:
    `color-mix(in oklab, cor calc(var(--tom-faixa) / 2), transparent)`;
  - o nome continua em itálico, cinza.
- Arrastando o "Sem grupo", ele fica opaco como hoje (borda sólida), já com o tom da cor:
  `color-mix(in oklab, cor var(--tom-faixa), var(--faixa))`.
- Quando ele é o destino de um card arrastado (`is-alvo`), o destaque ciano vem por cima da cor, como nos
  grupos.
- No minimapa, a faixa do "Sem grupo" aparece com a cor, como a de um grupo colorido.
- No documento de salvar e imprimir, a seção do "Sem grupo" já tem o mesmo quadro dos grupos (lá ela nunca
  foi tracejada); com uma cor, ela pega a cor como um grupo (`tem-cor`). O JSON exportado continua listando
  só os grupos de verdade, e o Markdown não tem as cores dos grupos.
- Sem grupos, o "Sem grupo" nem aparece (o mapa e a lista mostram as sessões soltas); a cor fica guardada e
  volta quando você criar um grupo.

## Por dentro

### A organização (`src/lib/organizacao.ts`)

- `Organizacao.corDoSemGrupo?: string` ("#rrggbb"), ao lado de `lugaresDosGrupos`.
- O `normalizar` aceita só uma string que o `normalizarHex` valida; qualquer outra coisa some. Fica mesmo
  sem grupos.
- `definirCorDoSemGrupo(org, cor: string | null): Organizacao`, no molde do `definirCorDoGrupo`: `null` tira
  o campo; uma cor inválida devolve o `org` sem mudar; a válida entra normalizada.
- `corDoSemGrupo(org): string | null`, no molde do `corDaSessao`.
- O Rust não muda: ele guarda a organização como `serde_json::Value`.

### A cor já resolvida em cada seção

Os componentes recebem a cor pronta, a do grupo ou a do "Sem grupo", em vez de cada um ler `g?.cor`:

- `LaneNodeData.cor: string | null` (no `buildGraph`: `grupo ? grupo.cor ?? null : corDoSemGrupo(org)`).
  O `LaneNode` usa `data.cor` para a classe `tem-cor` e o `--cor-grupo`; o `corNoMinimapa` também.
- `SecaoDaLista.cor: string | null` (`src/lib/lista.ts`), usado pela `SecaoDaLista` no `Lista.tsx`.
- `SecaoNoDocumento.cor: string | null` (`src/lib/exportar.ts`), usado pelo `Documento.tsx`.

### O botão e o seletor

- `AlvoDaCor` ganha `{ tipo: 'sem-grupo' }`.
- O `CabecalhoDoGrupo` recebe a cor (`cor: string | null`) e mostra o `BotaoDeCor` também sem grupo, com o
  rótulo `Cor do Sem grupo` e o alvo `{ tipo: 'sem-grupo' }`. O botão continua fora do arraste (os botões não
  arrastam o grupo).
- No `App.tsx`, o `mudarCor` chama o `definirCorDoSemGrupo` para esse alvo, e o `noSeletor` dá o título
  `Cor do “Sem grupo”` com a cor de agora.

### O CSS (`src/styles/index.css`)

- Mapa: `.faixa.is-sem-grupo.tem-cor` com o fundo e a borda acima (a borda segue tracejada). O
  `.react-flow__node.is-arrastando .faixa.is-sem-grupo` passa a ter, com cor, o fundo opaco tingido. O
  `.faixa.is-alvo` precisa continuar por cima: a regra nova não pode ganhar dele na especificidade (por
  exemplo, `:not(.is-alvo)`).
- Lista: `.lista-secao.is-sem-grupo.tem-cor` do mesmo jeito, com o `.lista-secao.is-alvo` por cima.
- Documento: nada novo; o `.documento-grupo.com-cabeca.tem-cor` já serve.

## Testes

- `normalizar`: guarda uma cor válida (normalizada), descarta a inválida e a de tipo errado, mantém a cor
  sem grupos.
- `definirCorDoSemGrupo`: põe, troca, tira com `null`, e não muda nada com uma cor inválida.
- A cor chega já resolvida: na faixa do "Sem grupo" do `buildGraph`, na seção da Lista e na seção do
  documento; e a de um grupo continua chegando do grupo.

## Entrega

- Na branch `feat/mover-grupos` (a `main` já foi trazida para ela; o próximo squash leva só isto).
- Versão 0.8.1 (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, a linha do `vagents`
  no `src-tauri/Cargo.lock`), a entrada no CHANGELOG, `docs/release-0.8.1.md` e uma frase no README, na seção "Cores", onde
  fala da cor dos grupos.
- O `docs/arquitetura.json` não muda. O release só sai se você pedir.
