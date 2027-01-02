# Mudanças

## 0.8.5 - 2027-01-02

- **O popup da pergunta não fica mais preso na tela:** às vezes, o popup continuava aberto e clicável
  depois de a pergunta ser respondida, com o cartão cortado. Duas partes do app abriam a janela ao mesmo
  tempo, nasciam duas iguais, uma em cima da outra, e a de baixo ficava fora do controle do app. Agora só
  uma abre de cada vez, a janela confere as perguntas de novo ao terminar de abrir e, sem pergunta
  esperando, o app fecha a que tiver ficado aberta.

## 0.8.4 - 2026-12-29

- **A barra do card e do painel com muitas etapas:** com dezenas de etapas, a barra do plano no mapa e no
  painel virava uma fileira de pedacinhos, com espaços quase do tamanho deles. Com mais de 15 etapas, ela
  agora é uma faixa só, como na lista: o feito, o que está em andamento e o que falta. Até 15, continua
  separada por etapa.

## 0.8.3 - 2026-12-18

- **A barra da lista com muitas etapas:** na coluna Progresso, com muitas etapas e tarefas, os respiros
  entre as etapas tomavam a barra e os quadradinhos viravam risquinhos. Agora a barra escolhe a forma mais
  detalhada que cabe: um quadradinho por tarefa; senão, um trecho por etapa, que enche conforme as
  tarefas dela; senão, uma faixa só, com o feito, o que está em andamento e o que falta.

## 0.8.2 - 2026-12-18

- **O plano resumido diz onde a sessão está:** embaixo da barra, o card mostra três linhas: **Agora**, a
  tarefa em andamento, com a descrição dela; **Antes**, a última concluída; e **Depois**, a próxima por
  fazer. Cada uma vem com a etapa dela na frente ("Etapa 12 › Fase 13: admin só pela VPN"), sem repetir o
  nome que o título já traz. Sem tarefa em andamento, a do meio é a que vem **A seguir**; numa sessão
  parada, ela diz onde a sessão **Parou**. Passar o mouse numa linha mostra o título e a descrição inteiros.
- **O nome da etapa que o metadata numera de outro jeito:** com o título "Etapa 13 · …" e a etapa
  "Fase 14" no metadata, a etapa aparece como "Etapa 13 · Fase 14", e não mais só "Etapa 13".

## 0.8.1 - 2026-12-17

- **A cor do "Sem grupo":** o "Sem grupo" ganha a paleta no cabeçalho, como os grupos, no mapa e na lista.
  Com uma cor, ele continua tracejado, com a borda na cor e um tom leve dela no fundo. A cor aparece também
  no minimapa e no documento de salvar e imprimir.

## 0.8.0 - 2026-12-16

- **Mover os grupos:** no mapa, o grupo inteiro arrasta pelo cabeçalho, com todos os cards, e fica onde
  você o soltar: lado a lado, um embaixo do outro, do jeito que fizer sentido (o "Sem grupo" também).
  Perto de outro grupo, ele se encaixa: topo com topo, base com base, logo ao lado, logo embaixo. Solto
  por cima de outro, é ele que vai para o lado livre mais perto; e o grupo que cresce empurra o vizinho,
  como os cards. O Esc cancela.
- **Cada grupo do tamanho dos seus cards:** a faixa do grupo tinha a largura do mapa todo; agora tem a dos
  cards dela (com um mínimo para o cabeçalho caber), e os grupos pequenos cabem lado a lado.
- **O Reorganizar escolhe o quê:** o botão abre um menu com "Só os cards", "Só os grupos" e "Tudo". Com os
  grupos arrumados à mão, as setas de subir e descer saem do mapa (na lista, continuam e mudam a ordem).

## 0.7.0 - 2026-12-11

- **Responder pelo popup:** com a opção ligada nos Ajustes, o que o Claude Code pergunta abre num popup,
  para responder sem ir ao terminal: as perguntas do AskUserQuestion (uma opção ou várias, ou a resposta
  escrita, com até quatro perguntas, uma depois da outra), as permissões (o comando, a edição com o que
  sai e o que entra, o arquivo, a página; permitir, sempre permitir com as sugestões do terminal, ou negar
  dizendo o que fazer em vez disso) e o plano pronto (aprovar, aprovar aceitando as edições ou continuar
  planejando). As teclas 1 a 9 escolhem; Esc recolhe numa pílula; com várias esperando, vem uma de cada
  vez. O aviso de "esperando você" daquela sessão não vem junto.
- **Os desenhos das opções:** quando o Claude desenha as opções de uma pergunta (o `preview`: um esboço
  de cada tela, um diagrama, um trecho de código), o popup alarga e mostra, ao lado das opções, o desenho
  da que está sob o mouse ou com o foco (as setas andam por elas), como o terminal. A resposta leva o
  desenho escolhido, como a do terminal.
- **Na ilha do topo ou no canto:** nos Ajustes, o popup abre numa ilha escura no meio do topo da tela ou
  no canto de baixo, como os avisos, sem roubar o foco, com um "Testar".
- **O terminal continua valendo:** a pergunta aparece nos dois, e a primeira resposta conta. Respondida
  no terminal, ou com a sessão fechada, o popup some sozinho. Com o vAgents fechado, fica tudo como antes.
- **Como funciona:** ligar a opção põe um hook `PermissionRequest` no `settings.json` de cada conta do
  Claude Code (com uma cópia do arquivo de antes, `settings.json.antes-do-vagents`), que chama o próprio
  `vagents.exe --responder`; ele fala com o app por uma ponte em `127.0.0.1`, com um token novo a cada
  abertura. Desligar tira o hook, sem mexer no resto do arquivo. Vem desligado.
- **O card arrasta de qualquer lugar:** o card só arrastava pelo cabeçalho, e com o plano (resumido ou,
  pior, completo, quando as etapas são quase o card inteiro) ou com muitos agentes parecia preso. Agora
  arrasta de qualquer lugar: o cabeçalho, o plano, o fundo e os agentes. O clique continua abrindo o
  painel (no plano, já nele) ou o agente.

## 0.6.0 - 2026-12-11

- **Os agentes à direita:** com o plano completo, o card ficava muito alto, porque a árvore dos
  subagentes começava embaixo de todas as etapas. Um botão novo no canto do card, ao lado da paleta
  (aparece quando o mouse passa por ele), leva a árvore para a direita do cabeçalho e do plano: o card
  fica mais largo e bem mais baixo (o "Checkout com Pix" de exemplo cai de ~1060 para ~640 px). O mesmo
  botão a traz de volta para baixo. Cada card guarda a sua escolha no organizacao.json.
- **O padrão nos Ajustes:** "Agentes no card do mapa" escolhe embaixo (como antes) ou à direita para os
  cards que você não mudou pelo botão. O card que volta ao padrão pelo botão passa a seguir os Ajustes.
- **Os Ajustes rolam** numa janela baixa, em vez de passar da borda de baixo da tela.

## 0.5.1 - 2026-12-10

- **O ícone nítido:** com os ícones grandes da área de trabalho, ou com a tela em 125%, 150% ou 200%, o
  Windows não achava o tamanho certo no ícone do app e ampliava um menor, que ficava borrado. Agora o
  ícone tem um desenho para cada tamanho, de 16 a 256 px, e sai nítido na área de trabalho, na barra de
  tarefas e no Explorador. Se, depois de instalar, o atalho continuar com o ícone antigo, é o cache de
  ícones do Windows: `ie4uinit.exe -show` o renova.
- **O plano no README:** uma imagem do plano completo no card, com as etapas, as tarefas e os horários.

## 0.5.0 - 2026-12-10

- **O plano de cada sessão:** quando o Claude divide o trabalho em tarefas (o TaskCreate do Claude
  Code), o card mostra o plano embaixo do cabeçalho: a etapa em que a sessão está, quantas tarefas já
  foram feitas, uma barra com um quadradinho por tarefa, separada por etapa, e o que ela está fazendo
  agora. Parada ou encerrada, a sessão diz quantas tarefas ficaram por fazer. O clique na barra abre o
  painel já no plano, com cada etapa, as tarefas e os horários (quanto cada tarefa levou, de que horas a
  que horas foi cada etapa). A lista ganha a coluna **Progresso**, e o plano vai junto no "Salvar como"
  (no Markdown, com as tarefas marcadas) e na impressão.
- **O plano nos Ajustes:** "Mostrar o plano" liga e desliga tudo isso (desligado, ele sai do card, do
  painel, da lista e dos documentos do "Salvar como"; o JSON continua com os dados). E, no mapa, o card
  mostra o plano **resumido**, com a barra, ou **completo**: cada etapa com as tarefas e os horários,
  como no painel, e a árvore dos subagentes logo embaixo. Vem ligado e resumido.
- **As etapas** vêm de um pedido no `CLAUDE.md`: o título da tarefa começa com "Etapa N · " e o nome da
  etapa vai em `metadata.etapa`. Sem ele, as tarefas aparecem numa etapa só.
- **Para ligar:** nos modelos novos, as ferramentas de tarefas do Claude Code vêm desligadas; o
  `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` no `env` do `settings.json` as liga. O README mostra os dois passos.
- **O passo atual** diz "Tarefa nova: …" e "Atualizando a lista de tarefas", no lugar dos nomes
  internos das ferramentas (TaskCreate, TaskUpdate).
- **Os Ajustes por cima do painel:** com o painel de uma sessão aberto, os Ajustes abriam embaixo dele.

## 0.4.0 - 2026-12-06

- **O subagente parado não fica mais "rodando":** um subagente parado no meio (pelo Esc, ou pelo
  agente que o lançou) continuava como rodando, com o "Pensando…", enquanto a sessão trabalhava, por
  horas. Agora ele aparece como **Interrompido**: o histórico dele termina no "[Request interrupted by
  user]", e é isso que conta.
- **Os Workflows aparecem:** os agentes de um Workflow (a ferramenta que orquestra vários subagentes
  por um script) ficam numa pasta à parte, e o vAgents não os via; o "1 rodando" apontava para outro
  agente. Agora cada run é um cartão ligado ao agente principal, com o título do script e o agente que
  roda agora ("Implementar: tarefa 3"). Os agentes saem dele, cada um com a fase no lugar do tipo, e
  contam como concluídos quando o Workflow registra o resultado. Um agente calado por mais de 15
  minutos, sem resultado, conta como interrompido.
- **O último passo de um subagente** diz "Entregando o resultado", no lugar do nome interno da
  ferramenta (StructuredOutput, SubagentHandback).

## 0.3.2 — 2026-12-03

- **Zoom com a pinça do touchpad:** abrir e fechar os dois dedos no touchpad do notebook não fazia nada
  no mapa. Agora aproxima e afasta, acompanhando os dedos, com o ponto embaixo do cursor parado no
  lugar. O Ctrl + roda do mouse dá o mesmo zoom da roda sozinha.
- **Só o mapa muda de tamanho:** a pinça fora do mapa (na barra, no painel ou na lista) e o Ctrl + "+",
  "-" e "0" não aumentam nem diminuem a janela inteira.

## 0.3.1 — 2026-11-27

- **Shell rodando:** quando o Claude termina a vez mas deixa um shell rodando em segundo plano (o
  "1 shell still running" do terminal), a sessão aparecia como parada. Agora ela tem um estado só
  dela, **Shell rodando**, com um azul acinzentado e o ponto vazado: no card, na lista, na barra de
  cima, no painel, no documento e na dica da bandeja. O agente principal diz "Esperando um shell em
  segundo plano", porque o Claude volta a trabalhar quando ele acabar.
- **O aviso de "terminou"** espera o shell em segundo plano acabar, como já esperava os subagentes.

## 0.3.0 — 2026-11-14

- **Salvar e imprimir:** o botão direito abre o menu do vAgents, no lugar do menu do navegador (o
  "Voltar", o "Salvar como" de página e o "Mais ferramentas" dele não serviam aqui). Ficam o
  **Atualizar**, o **Salvar como** (imagem PNG, PDF, Markdown ou JSON) e o **Imprimir** (também no
  Ctrl+P), e o **Copiar** quando há texto selecionado. Nos campos de texto continua o menu do Windows.
- **O documento:** o PNG, o PDF e a impressão saem iguais: as sessões à mostra, nos grupos, cada uma com
  tudo o que o painel mostra e a árvore inteira dos subagentes, no tema de agora (claro ou escuro), em
  A4 com o fundo até a borda. O JSON traz os dados como o app os lê, com as datas em ISO.
- **Os três pontinhos do painel:** salvar ou imprimir só aquela sessão.
- **Salvo:** a janela de salvar do Windows e, no fim, um recado com o "Mostrar na pasta".
- **O card estreito legível:** numa sessão sem subagentes, o projeto, a branch e a conta viravam
  "vag…", "m…" e "Trab…". Agora o estado e a idade ficam em cima e o resto desce para uma linha só dele.
  Na lista, a branch e a conta quebram a linha em vez de cortar.

## 0.2.1 — 2026-11-10

- **Sem travar com muitos avisos:** a partir do 4º popup seguido (clicando várias vezes no "Testar",
  por exemplo), o app travava inteiro. Agora o mais antigo sai, o novo entra e o canto nunca passa de
  3 popups.
- **Sai o mais antigo de verdade:** sem lugar no canto, sai o popup mais antigo (antes, sempre o de
  baixo, que podia ser o mais novo).
- **O seletor de cor com nome longo:** um card ou grupo de nome comprido alargava o gradiente, as cores
  e o "Pronto" para fora do quadro; agora o título termina em "…" (o nome inteiro aparece ao passar o
  mouse).

## 0.2.0 — 2026-11-10

- **O aviso de "terminou":** a sessão que termina o que estava fazendo (15 s ou mais de trabalho, sem
  subagente rodando) vira o mesmo popup do "esperando você", em cinza, com quanto tempo ela trabalhou.
  Tem a sua chave nos Ajustes e no menu da bandeja.
- **Um som para cada aviso:** madeira com uma ou duas batidas (o novo padrão), sino, sino descendo,
  gota, acorde, nenhum ou um arquivo seu (MP3, WAV, OGG ou M4A), que vira um toque curto, no mesmo
  volume dos outros. Escolher na lista já toca.
- **Os Ajustes dos avisos:** os dois num bloco só, cada um com a cor do popup dele, o som e o "Testar".
- **Versão nova:** uma pílula discreta na barra de cima avisa quando sai uma versão, e o × a dispensa.
  O app consulta a API pública do GitHub no máximo a cada 6 h, sem mandar nada seu: é a única conexão
  dele, e se desliga nos Ajustes.

## 0.1.1 — 2026-11-09

- **Os mais recentes em cima:** entre os subagentes de um mesmo pai, os que estão rodando vêm
  primeiro, depois os que terminaram, do mais recente ao mais antigo (no mapa e na lista).
- **O agente principal rodando:** uma luz dá a volta no card dele, como os pontos que correm nas
  ligações dos subagentes.
- **A paleta:** sem cor escolhida, o botão de cor do grupo e do card mostra o ícone da paleta (antes,
  um quadrado tracejado que não dizia para que servia).

## 0.1.0 — 2026-11-09

A primeira versão.

- **As sessões do Claude Code, ao vivo:** uma caixa por sessão, com o tema, o seu último pedido e o
  estado (rodando, esperando você, parada, encerrada), de todas as contas (`~/.claude` e `~/.claude-*`).
- **A árvore dos subagentes:** do agente principal aos subagentes e aos que eles criaram, com o passo
  atual de cada um; os concluídos antigos num "+N".
- **O aviso de "esperando você":** um popup pequeno no canto, com um toque curto, que não rouba o foco
  e respeita apresentações e tela cheia; o clique abre a sessão.
- **No mapa ou numa lista:** a lista em árvore (grupos, sessões e subagentes, com colunas), com
  recolher e expandir cada item ou tudo de uma vez, e o teclado para andar por ela.
- **Organizar na hora:** grupos com nome, arrastar sessões entre grupos, regra por pasta, renomear
  sessões; no mapa, cada card fica onde você o solta, e "Reorganizar" volta ao automático.
- **Cores:** cada grupo e cada card pode ter a sua cor (qualquer uma, ou o hex), escolhida num seletor
  de cor; sem escolha, tudo fica como sempre, e a faixa do estado no alto do card não muda.
- **Contas do Claude Code:** acha sozinho todas as pastas de configuração; nos Ajustes, cada uma ganha
  um nome e o comando que abre o Claude nela.
- **Leve:** fechar a janela deixa o app na bandeja, com uns 8 MB; abrir com o Windows (opcional).
- **Temas claro e escuro**, no visual da família de apps da marca.
