# Mover os grupos no mapa

Data: 2026-12-16. Versão alvo: 0.8.0.

## O pedido

Poder mover e organizar os grupos inteiros no mapa, com todos os cards de uma vez. Por exemplo, deixar o
"Sem grupo" ao lado direito do "Governança", em vez de embaixo dele.

Hoje as faixas dos grupos ficam empilhadas, de cima para baixo, todas com a mesma largura (a do mapa
todo), e o "Sem grupo" é sempre a última. Para mudar a ordem, só há as setas de subir e descer de cada
grupo.

## As decisões

As decisões abaixo foram tomadas com o usuário.

- **Livre, como os cards.** O grupo vai para qualquer ponto do mapa. Não são colunas.
- **A largura de cada grupo é sempre a dos seus cards.** Vale também no automático, empilhado.
- **O Reorganizar vira um menu** com "Só os cards", "Só os grupos" e "Tudo".

## O que o usuário vê

### O arraste

- O grupo arrasta pelo cabeçalho: o nome, as contagens e o fundo do cabeçalho. O "Sem grupo" também
  arrasta.
- Os botões (recolher, cor, renomear, subir, descer, apagar) e o campo do nome em edição não arrastam.
- Até 6 px de movimento é clique. O duplo clique no nome continua renomeando.
- O cabeçalho mostra a mãozinha (`grab`). No nome fica o cursor de texto, que já indica que dá para
  renomear.
- Durante o arraste, a faixa, os cards dela e as ligações andam juntos, colados no ponteiro, por cima dos
  outros grupos.
- A faixa arrastada ganha a sombra de "levantada". O "Sem grupo", que normalmente é transparente e
  tracejado, ganha o fundo das faixas enquanto é arrastado, para não ficar transparente por cima de outro
  grupo.
- A tela não se reenquadra durante o arraste.
- O Esc cancela, e o grupo volta para onde estava.

### O encaixe

Durante o arraste, se uma borda do grupo fica a 12 px de tela (12 / zoom no canvas) de uma linha de
encaixe de outro grupo, ela gruda nessa linha. As linhas de encaixe são:

- **na horizontal:** esquerda com esquerda, direita com direita, logo à direita do outro (a direita dele
  mais `SIZE.laneGap`) e logo à esquerda dele (a esquerda dele menos a largura do grupo arrastado menos
  `SIZE.laneGap`);
- **na vertical:** topo com topo, base com base, logo embaixo do outro e logo em cima dele, também com
  `SIZE.laneGap` entre os dois.

Cada eixo encaixa sozinho, na linha mais próxima dentro do limite. Valem os outros grupos à mostra,
recolhidos ou não.

### Ao soltar

- O grupo fica onde caiu, já com o encaixe.
- Se ele cair por cima de outro grupo, quem anda é ele, e os outros ficam onde estão. Ele vai para o lado
  livre mais perto de onde caiu: à direita, abaixo, à esquerda ou acima de um dos outros grupos, com
  `SIZE.laneGap` de espaço, num canto que não sobreponha nenhum. Se nenhum desses cantos estiver livre, vale
  a regra do `afastar` dos cards: à direita do obstáculo, se estava mais à direita dele do que abaixo, e
  senão para baixo, até não haver mais sobreposição.
- Se o grupo terminou no mesmo canto em que estava, por exemplo depois do Esc ou de um arraste que voltou
  ao mesmo ponto, nada é gravado. No automático, os grupos continuam no automático.
- Arrastar um grupo tira a tela do modo acompanhar, como no arraste de card. O "Enquadrar tudo" volta a
  ligá-lo.

### Grupos arrumados à mão

- Enquanto nenhum grupo tem lugar marcado, vale o automático de hoje: as faixas empilhadas, na ordem dos
  grupos, com o "Sem grupo" por último.
- No primeiro arraste, todos os grupos à mostra (o "Sem grupo" também) ganham o lugar onde estão agora, e
  o arrastado ganha o lugar onde caiu. Assim nada pula.
- Com os grupos arrumados à mão, um grupo sem lugar marcado (um grupo novo) entra embaixo de todos, na
  esquerda do mais à esquerda, na ordem dos grupos. Com mais de um, um embaixo do outro.
- Um grupo que cresce (uma sessão nova, um card que aumenta) empurra o vizinho que ficaria por baixo ou ao
  lado dele, com o mesmo `afastar` dos cards, mas na ordem da diagonal: quem tem a menor soma x + y fica, e o
  outro anda. Assim o grupo que cresce para o lado empurra o vizinho da direita, mesmo que esteja um pouco
  mais baixo que ele. Isso acontece só no desenho: o lugar gravado não muda.

### A largura

- Cada faixa tem a largura dos seus cards: `max(SIZE.faixaMin, largura dos cards + 2 · SIZE.lanePad)`.
- O `SIZE.faixaMin` é a largura em que o cabeçalho cabe: recolher, cor, nome, total, contagens e ações.
  O ponto de partida é 560 px, a conferir no navegador. Ele também vale para a faixa vazia e para a
  recolhida.
- As prateleiras dentro do grupo continuam quebrando no mesmo limite de hoje (`rowLimit`).
- Empilhadas, no automático, as faixas ficam alinhadas à esquerda, com a borda da direita desigual.

### As setas de subir e descer

- No mapa, somem quando os grupos estão arrumados à mão, porque ali não mudariam nada visível.
- No automático, continuam.
- Na Lista, continuam sempre, porque mudam a ordem da Lista.

### O Reorganizar

O botão da barra abre um menu com três itens:

- **Só os cards:** o `reorganizar` de hoje. Os cards voltam às prateleiras automáticas, e os grupos ficam
  onde estão.
- **Só os grupos:** os grupos voltam a ficar empilhados, e os cards de cada um ficam onde estavam dentro
  dele.
- **Tudo:** as duas coisas.

Cada item fica desativado quando não há o que desfazer. O botão fica desativado quando nenhum dos dois
foi arrumado à mão. Qualquer item liga o modo acompanhar.

### O que não muda

- A Lista.
- O arraste de cards entre grupos, que já usa as áreas das faixas (agora com o `x` de cada uma).
- Sem nenhum grupo, não há faixas, e nada disso aparece.

## Por dentro

### `src/lib/organizacao.ts`

- O campo novo é opcional, para as organizações antigas continuarem valendo:
  `lugaresDosGrupos?: Record<string, { x: number; y: number }>`. A chave é o id do grupo, ou `""` para o
  "Sem grupo", a mesma marca do `Posicao.grupo`.
- O `normalizar` aceita só chaves `""` ou de grupos que existem, com `x` e `y` finitos e arredondados. Sem
  nenhuma entrada válida, o campo fica de fora.
- O `apagarGrupo` tira a entrada do grupo apagado.
- Funções novas, todas puras:
  - `posicionarGrupos(org, [{ grupo, x, y }])` marca o lugar de um ou mais grupos, com `""` para o "Sem
    grupo";
  - `temGruposArrumados(org)` diz se algum grupo tem lugar marcado;
  - `reorganizarGrupos(org)` tira todos os lugares dos grupos;
  - `lugarDoGrupo(org, id)` devolve o lugar marcado do grupo (ou do "Sem grupo"), se houver.
- O `reorganizar` de hoje continua sendo "só os cards". O "Tudo" chama os dois.
- O Rust guarda o arquivo como `serde_json::Value` e não precisa mudar.

### `src/layout.ts`

- `SIZE.faixaMin`.
- O `afastar` ganha o espaço como parâmetro, com o padrão `SIZE.folga`. As faixas usam `SIZE.laneGap`.
- O `buildGraph`, com grupos:
  - mede cada faixa (largura própria, altura de hoje);
  - no automático, empilha a partir de (0, 0);
  - arrumadas à mão, põe as marcadas no lugar delas e as outras embaixo, e passa o `afastar` em todas;
  - a origem dos cards de cada faixa passa a ser `(x + lanePad, y + laneHead)`;
  - as áreas (`areas`) levam o `x` e a largura de cada faixa;
  - o `boundsKey` usa a caixa que envolve todas as faixas.
- O `LaneNodeData` ganha `livre: boolean`: os grupos estão arrumados à mão.
- `deslocarGrupo(graph, id, x, y)`: o mesmo que o `deslocarSessao`, para a faixa `id` e todas as sessões
  dela. A faixa e os nós e as ligações das sessões andam juntos, com `zIndex + 10` e a classe
  `is-arrastando`. As rotas das ligações andam junto.
- `encaixarGrupo(caixa, outras, limite)` devolve o canto com o encaixe (veja "O encaixe").
- `lugarLivre(caixa, outras, espaco)` devolve o canto sem sobrepor nenhuma das outras (veja "Ao
  soltar").

### `src/nodes.tsx`

- O `CabecalhoDoGrupo` ganha a prop `setas` (padrão `true`). O `LaneNode` passa `!data.livre`.
- O cabeçalho da faixa no mapa chama `acoes.arrastarGrupo(id, e)` no `pointerdown`, menos quando o alvo
  está num `button`, `input`, `textarea`, `select`, `a` ou `[contenteditable]`.
- `Acoes` ganha `arrastarGrupo(id: string, e: ReactPointerEvent)`. O id é o do grupo, ou `SEM_GRUPO`.

### `src/App.tsx`

- O estado `grupoArrastado: { id, x, y } | null` desenha o `deslocarGrupo` (com
  `requestAnimationFrame` e `flushSync`, como no card).
- O efeito que reenquadra a tela não roda enquanto ele existe.
- O `arrastarGrupo` segue o modelo do `iniciarArraste`: o limite de 6 px, a classe `arrastando` no
  `<html>`, o Esc, o encaixe a cada movimento e, ao soltar, o `mudarOrg`. Na primeira vez, o `mudarOrg`
  fixa todas as faixas. Depois marca o `lugarLivre` do grupo solto.
- O Reorganizar abre o `Menu` com `lugar: { tipo: 'botao' }` e os três itens.

### `src/styles/index.css`

- `.faixa .faixa-cabeca { cursor: grab }`, com o `.faixa-nome` mantendo o cursor de texto.
- `.react-flow__node.is-arrastando .faixa`: a sombra grande e o fundo opaco, inclusive no
  `.is-sem-grupo`.

## Os testes

Em vitest, no estilo de `test/posicoes.test.ts` e `test/organizacao.test.ts`.

- **O `normalizar`** aceita os lugares válidos e descarta chaves de grupos que não existem e números que
  não são finitos.
- **O `apagarGrupo`** tira o lugar do grupo apagado.
- **O `reorganizarGrupos`** tira os lugares dos grupos e deixa os lugares dos cards.
- **O automático:**
  - as faixas ficam empilhadas em `x = 0`;
  - cada uma tem a largura dos seus cards, nunca menor que `faixaMin`;
  - `gruposLivres` é `false`.
- **Com os lugares marcados:**
  - cada faixa fica no seu lugar, e os cards dela andam junto;
  - as áreas levam o `x`;
  - um grupo sem lugar entra embaixo de todos;
  - uma faixa que cresce empurra a de baixo e a do lado.
- **O `encaixarGrupo`** gruda no topo e no "ao lado" dentro do limite, e não gruda fora dele.
- **O `lugarLivre`** tira o grupo de cima do outro, para o lado livre mais perto (também acima e à
  esquerda), e não mexe se não há sobreposição.
- **O `soltarGrupo`** fixa as faixas sem lugar onde estão e marca o lugar do grupo solto.
- **O `deslocarGrupo`** move a faixa, os cards e as rotas das ligações, e deixa os outros grupos com os
  mesmos objetos.

Depois dos testes, a conferência no navegador com o `pnpm dev` (os dados de exemplo têm dois grupos):

- arrastar o "Sem grupo" para a direita de um grupo;
- conferir o encaixe;
- soltar por cima de outro grupo;
- usar o Esc;
- usar os três itens do Reorganizar;
- conferir que as setas somem no mapa e continuam na Lista.

## A entrega

- A versão 0.8.0 em `package.json`, `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml`.
- A entrada no `CHANGELOG.md` e o `docs/release-0.8.0.md`, como nas versões anteriores.
- O trecho do README sobre os grupos.
- O mapa da arquitetura não muda: a mudança não traz serviço, porta nem dependência nova.
- Tudo vai na branch `feat/mover-grupos`, sem push.
