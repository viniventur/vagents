<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="O ícone do vAgents: um V formado por dois subagentes ligados ao agente principal">

# vAgents

**As sessões do Claude Code que estão abertas, numa tela só.**

O que cada sessão está fazendo, quanto falta do plano, a árvore dos subagentes<br>
e quem está esperando por você, ao vivo, e a resposta num popup, sem caçar terminal.

<br>

[![Baixar para Windows](https://img.shields.io/badge/Baixar_para_Windows-0088B0?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyNCAyNCcgZmlsbD0nbm9uZScgc3Ryb2tlPSd3aGl0ZScgc3Ryb2tlLXdpZHRoPScyLjQnIHN0cm9rZS1saW5lY2FwPSdyb3VuZCcgc3Ryb2tlLWxpbmVqb2luPSdyb3VuZCc+PHBhdGggZD0nTTEyIDN2MTInLz48cGF0aCBkPSdtNyAxMCA1IDUgNS01Jy8+PHBhdGggZD0nTTUgMjFoMTQnLz48L3N2Zz4=)](../../releases/latest)

![Windows 10 e 11](https://img.shields.io/badge/Windows-10%20%C2%B7%2011-4b4745?style=flat-square&labelColor=201E1D)
![Instalador de 2 MB](https://img.shields.io/badge/instalador-2%20MB-4b4745?style=flat-square&labelColor=201E1D)
![8 MB na bandeja](https://img.shields.io/badge/na%20bandeja-8%20MB-4b4745?style=flat-square&labelColor=201E1D)
![Para o Claude Code 2.1](https://img.shields.io/badge/Claude%20Code-2.1-4b4745?style=flat-square&labelColor=201E1D)
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-4b4745?style=flat-square&labelColor=201E1D)
![Feito com Tauri 2, Rust e React](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-4b4745?style=flat-square&labelColor=201E1D&logo=tauri&logoColor=white)

</div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/tela-escuro.webp">
  <img src="docs/tela-claro.webp" alt="O vAgents com quatro sessões de exemplo em dois grupos: uma esperando resposta, uma migrando dados com um subagente que criou outro, uma parada e uma encerrada">
</picture>

<p align="center">
  <a href="#baixar-e-instalar"><b>Baixar</b></a> &nbsp;·&nbsp;
  <a href="#primeiros-passos">Primeiros passos</a> &nbsp;·&nbsp;
  <a href="#o-que-ele-faz">O que ele faz</a> &nbsp;·&nbsp;
  <a href="#perguntas-frequentes">Perguntas</a> &nbsp;·&nbsp;
  <a href="#privacidade-e-segurança">Privacidade</a> &nbsp;·&nbsp;
  <a href="#desenvolver">Desenvolver</a>
</p>

<details>
<summary><b>In English</b></summary>
<br>

vAgents is a Windows desktop app that shows every Claude Code session open on your machine, live, on
one screen. Each session is a card with its topic, your last request and its state (running, waiting
for you, waiting on a background shell, idle or ended), plus the tree from the main agent down to its subagents (and the ones they
spawn), with each agent's current step. When Claude splits the work into tasks, the card also shows the
plan: the current stage, how many tasks are done, a bar with one cell per task and what's being done
now, or every stage with its tasks and times; the agent tree can sit below the header and the plan, or
to their right, so a long plan doesn't make the card too tall. When a session starts waiting for you, a small popup slides in
from the corner, with a short chime, without stealing focus; turn on "Responder pelo popup" and Claude
Code's questions, permission prompts and plan approvals open in a popup (a Dynamic-Island-like pill at
the top center, or a card in the corner) that you answer with a click or the 1-9 keys, with the
sketch of each option side by side when Claude draws them, while the terminal keeps working too. Switch between the map and a tree list
(collapse or expand each item, or everything at once). Group sessions on the fly (drag a card into a
group, or set a rule per folder), place the cards wherever you like on the map (one click puts them
back in the automatic layout), give each group and each card a color of your own (any color, or its
hex), rename them, and name each Claude Code account. Closing the window
leaves it in the tray at about 8 MB. It reads the files Claude Code already writes; the only hook is
the popup's PermissionRequest hook, added to each account's settings.json when you turn it on and
removed when you turn it off. No account, no network. Built with Tauri 2, Rust and React; the interface is in Brazilian
Portuguese. [Download the latest installer](../../releases/latest).

</details>

## Por quê

Com o Claude Code, é comum ter três ou quatro sessões abertas, cada uma soltando subagentes. Elas
ficam espalhadas em abas de terminal, e a que travou esperando uma resposta sua passa despercebida por
meia hora. O vAgents junta tudo numa tela: o que cada sessão está fazendo, quem ela pôs para trabalhar
e quem precisa de você agora.

## Baixar e instalar

1. **Baixe** o `vAgents_x.y.z_x64-setup.exe` na [página da versão mais recente](../../releases/latest).
2. **Abra o instalador.** Ele instala só para você, sem pedir administrador, em `%LOCALAPPDATA%\vAgents`.
3. **Abra o vAgents** pelo menu Iniciar. Ele acha sozinho as sessões do Claude Code desta máquina.

> [!IMPORTANT]
> O instalador ainda não tem assinatura de código, por isso o Windows pode mostrar **"O Windows
> protegeu o computador"**. Clique em **Mais informações** e depois em **Executar assim mesmo**.

- **Sistema:** Windows 10 ou 11, de 64 bits. O WebView2 já vem no Windows 11; no 10, o instalador o
  baixa se faltar.
- **Claude Code:** 2.1 ou mais novo (testado no 2.1.345). O vAgents só lê os arquivos que ele grava;
  veja [De onde vêm os dados](#de-onde-vêm-os-dados).
- **Atualizar:** quando sai uma versão nova, a barra de cima avisa. Baixe e rode o instalador novo: os
  grupos, os nomes e as preferências ficam.
- **Desinstalar:** Configurações → Apps → vAgents.

## Primeiros passos

1. **Abra o vAgents** com algumas sessões do Claude Code rodando. Cada uma vira uma caixa, com a árvore
   dos subagentes dela, e a barra de cima conta quantas estão rodando, esperando você, com um shell
   rodando, paradas ou encerradas. Prefere uma lista? Clique em **Lista**, no alto.
2. **Organize.** Arraste uma sessão pelo cabeçalho até o aviso "solte aqui para criar um grupo com ela"
   e dê um nome ao grupo (a paleta ao lado do nome escolhe a cor dele). As próximas você arrasta
   para dentro dele, e cada card fica onde você o soltar.
3. **Clique numa sessão** para ver tudo dela no painel ao lado.
4. **Feche a janela.** O vAgents fica na bandeja e avisa, com um popup no canto da tela, quando alguma
   sessão esperar por você ou terminar o que estava fazendo. Para conferir como ele é, use o "Testar"
   de cada aviso nos Ajustes.

## O que ele faz

### A árvore de cada sessão, ao vivo

Cada sessão é uma caixa com o **tema** (o título que o Claude dá a ela, ou o nome que você der), a
**descrição** (o seu último pedido) e o **estado**. Quando o Claude termina a vez mas deixa um shell
rodando em segundo plano (o "1 shell still running" do terminal), o estado é **Shell rodando**, com o
ponto vazado: a sessão não está parada de verdade, porque o Claude volta a trabalhar quando o shell
acabar. Dentro, a árvore: do agente principal saem os
subagentes, e deles os que eles criaram, cada um com o tipo, o tempo e o passo atual
(`Bash: pnpm test`, `Read: checkout.ts`). Os que estão rodando ficam em cima; depois vêm os que
terminaram, do mais recente ao mais antigo. As ligações dos que estão rodando ganham pontos correndo,
o card do agente principal, enquanto ele roda, ganha uma luz que dá a volta nele, e a sessão que
espera por você pulsa em magenta. Um subagente parado no meio (pelo Esc, ou pelo agente que o lançou)
aparece como **Interrompido**, mesmo com a sessão ainda trabalhando.

Um **Workflow** (a ferramenta que orquestra vários subagentes por um script) vira um cartão próprio,
ligado ao agente principal, com o título do script e o agente que está rodando agora. Os agentes do
Workflow saem desse cartão, cada um com a fase ("Planejar", "Implementar", "Revisar") no lugar do tipo,
e terminam quando o Workflow registra o resultado deles.

![Uma sessão esperando resposta, com três subagentes concluídos e dois rodando, as ligações animadas](docs/arvore.webp)

Os concluídos antigos se recolhem num "+N", que abre num clique. Com muitos filhos (um workflow de
cem agentes, por exemplo), a árvore vira colunas ligadas por um barramento, sem cruzar as caixas. Os
números da barra de cima enquadram as sessões de cada estado, e o atalho com o nome da sessão que
espera por você leva direto a ela.

### No mapa ou numa lista

**Mapa** e **Lista**, no alto, trocam a visualização (a escolha fica guardada). A lista mostra o mesmo
que o mapa, como um explorador de arquivos: os grupos, dentro deles as sessões, e dentro de cada sessão
a árvore dos subagentes, com colunas para o projeto, o estado, o passo atual e o tempo. A seta de cada
item recolhe ou expande só ele, e **Recolher tudo** e **Expandir tudo** fazem isso com a lista inteira,
grupos incluídos. Dá para andar pelo teclado (as setas, e Enter abre os detalhes), e os números da barra
de cima rolam até as sessões de cada estado e as fazem piscar.

![A lista: Recolher tudo deixa só os grupos; abrir um grupo e uma sessão mostra a árvore dos subagentes, e Expandir tudo abre o resto](docs/lista.webp)

### O plano de cada sessão

Quando o Claude divide um trabalho em tarefas (com as ferramentas de tarefas do Claude Code), o card da
sessão ganha o **plano**, embaixo do cabeçalho: a etapa em que ela está, quantas tarefas já foram feitas
("4 de 8"), uma barra com um quadradinho por tarefa, separada por etapa (cheio: feita; em ciano: em
andamento; vazado: por fazer) e, embaixo dela, três linhas: **Agora**, a tarefa em andamento, com a
descrição dela; **Antes**, a última concluída; e **Depois**, a próxima por fazer, cada uma com a etapa
dela na frente ("Etapa 12 › Fase 13: admin só pela VPN"). Sem nenhuma em andamento, a do meio é a que
vem **A seguir**; numa sessão parada, a do meio diz onde ela **Parou**. O
clique na barra abre o painel já no plano, com cada etapa, as tarefas dela, quanto cada uma levou e de
que horas a que horas foi cada etapa. A lista ganha a coluna **Progresso**, com a mesma barra. Quando
não há lugar para um quadradinho por tarefa, a barra mostra um trecho por etapa, que enche; e, com mais
de 15 etapas (ou menos, na coluna estreita da lista), uma faixa só. O plano vai junto no "Salvar como" e
na impressão.

Nos Ajustes, **Mostrar o plano** liga e desliga tudo isso, e **No mapa** escolhe como o card o mostra:
**resumido**, com a barra e as tarefas de antes, de agora e de depois, ou **completo**, com cada etapa,
as tarefas e os horários dentro do card, como no painel (a árvore dos subagentes começa logo embaixo).

Com o plano comprido, o card fica alto. O botão ao lado da paleta, no canto do card (aparece quando o
mouse passa por ele), leva a árvore dos subagentes para a **direita** do cabeçalho e do plano: o card
fica mais largo e bem mais baixo. O mesmo botão a traz de volta para baixo. Cada card guarda a sua
escolha, e **Agentes no card do mapa**, nos Ajustes, escolhe o padrão dos outros.

![Uma sessão rodando com o plano completo no card: 2 de 6 tarefas feitas, a Etapa 1 (Preparar) concluída em 8 minutos, a Etapa 2 (Migrar) em andamento desde 18:46 e a Etapa 3 (Conferir) por fazer; embaixo, a árvore dos subagentes, com um Workflow de três revisões](docs/plano.webp)

Para ligar: nos modelos novos, o Claude Code vem com essas ferramentas desligadas. Acrescente ao
`settings.json` de cada conta (`~/.claude/settings.json`; numa segunda conta, o da pasta dela):

```json
{
  "env": { "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1" }
}
```

E, para as tarefas virem em etapas, peça isso no `CLAUDE.md` global da conta (`~/.claude/CLAUDE.md`):

```text
Quando dividir um trabalho em tarefas (TaskCreate), agrupe-as em etapas: ponha o nome da etapa em
metadata.etapa (ex.: {"etapa": "Implementar"}) e comece o título com "Etapa N · ", com o mesmo N em
todas as tarefas da mesma etapa. O vAgents mostra o progresso de cada sessão por essas etapas.
```

Vale para as sessões abertas depois disso. Sem o pedido das etapas, as tarefas aparecem todas juntas,
numa etapa só. E o Claude só monta a lista em trabalhos de vários passos: numa pergunta rápida, a
sessão continua sem plano.

### Quem está esperando por você

<img src="docs/aviso-entrando.webp" width="392" align="right" alt="O popup de aviso entrando no canto da tela: Esperando uma resposta sua, Checkout com Pix, loja-web, clique para abrir">

Quando uma sessão começa a esperar por você (uma pergunta, uma permissão), um popup pequeno desliza no
canto da tela, com um toque curto. Ele **não rouba o foco** do que você está fazendo, some sozinho em
alguns segundos (e espera enquanto o mouse está em cima) e, com um clique, abre o vAgents naquela
sessão.

Quando uma sessão termina o que estava fazendo e fica parada, pronta para o próximo pedido, vem o mesmo
popup, em cinza, com quanto tempo ela trabalhou ("Terminou em 4 min"). Ele só vem depois de 15 s de
trabalho (numa resposta rápida você ainda está olhando) e espera os subagentes e os shells em segundo
plano acabarem. Depois de uma espera, a conta recomeça na sua resposta.

Cada um dos dois avisos tem, nos Ajustes, a sua chave, o seu som e um "Testar"; no menu da bandeja, a
chave. O som é um dos seis do vAgents (madeira com uma ou duas batidas, sino, sino descendo, gota e
acorde), nenhum ou um arquivo seu: MP3, WAV, OGG ou M4A, de até 5 MB. De saída, são batidas curtas de
madeira: duas para "esperando você" e uma para "terminou", para dar para saber qual chegou sem olhar. O arquivo vira um toque curto, de até 5 s, sem o silêncio das pontas e no mesmo
volume dos outros. Escolher um som na lista já toca ele.

Com o Windows numa apresentação ou num jogo em tela cheia, ele fica quieto. O ícone da bandeja e o da
barra de tarefas ganham um ponto magenta enquanto alguém espera, e o título da janela diz quantas.

<br clear="right">

### Responder sem ir ao terminal

<p align="center">
  <img src="docs/pergunta.webp" width="49%" alt="A ilha do topo com uma pergunta do Claude Code: onde guardar o QR Code do Pix, com três opções numeradas e a resposta escrita">
  &nbsp;
  <img src="docs/permissao.webp" width="44%" alt="O popup no canto pedindo para editar um arquivo, com o que sai e o que entra, e as opções permitir, aceitar as próximas edições e negar">
</p>

Ligue **Responder pelo popup** nos Ajustes, e o que o Claude Code pergunta abre num popup, para
responder sem sair do que você está fazendo:

- **As perguntas** (o AskUserQuestion): uma opção ou várias, com a descrição de cada uma, e "Outra
  resposta…" para escrever a sua. Com duas a quatro perguntas, uma depois da outra.
- **As permissões:** o comando, a edição (o que sai e o que entra), o arquivo, a página. Permitir,
  sempre permitir (as mesmas sugestões do terminal, como "Sempre permitir Bash(npm test) neste
  projeto"), ou negar dizendo o que fazer em vez disso.
- **O plano pronto:** o plano em markdown, para aprovar, aprovar aceitando as edições, ou continuar
  planejando com o que mudar.

Quando o Claude desenha as opções de uma pergunta (um esboço de cada tela, um diagrama, um trecho de
código), o popup alarga e mostra o desenho ao lado delas, como no terminal: passe o mouse pelas opções,
ou ande com as setas, e o desenho troca. A resposta leva o desenho que você escolheu.

<p align="center">
  <img src="docs/desenhos.webp" width="92%" alt="A ilha com a pergunta Como fica o Pix na tela de pagamento?: o ponteiro passa pelas opções Ao lado do resumo, Em tela cheia e Só o copia e cola, e o esboço de cada tela troca ao lado delas">
</p>

Ele abre na **ilha do topo**, escura, no meio da tela, ou **no canto**, como os avisos (você escolhe
nos Ajustes), sem roubar o foco. As teclas 1 a 9 escolhem, como no terminal; Esc o recolhe numa
pílula. Com várias esperando, vem uma de cada vez ("1 de 3"), e o nome da sessão no alto abre ela no
vAgents. O aviso de "esperando você" daquela sessão não vem junto.

O terminal continua valendo: a pergunta aparece nos dois, e a primeira resposta é a que conta. Se você
respondeu no terminal, ou fechou a sessão, o popup some sozinho; "Responder no terminal" o fecha e deixa
a pergunta só lá. Com o vAgents fechado, tudo fica como sempre foi.

Por trás, é um hook do Claude Code (o `PermissionRequest`), que o vAgents põe no `settings.json` de
cada conta quando você liga a opção e tira quando você desliga, sem mexer no resto do arquivo (e com
uma cópia do arquivo de antes, `settings.json.antes-do-vagents`). O hook só conversa com o vAgents
desta máquina, em `127.0.0.1`.

### Organizar na hora

No mapa, arraste o card (de qualquer lugar dele) e solte onde quiser: lado a lado, um embaixo do
outro, do jeito que fizer sentido para você. Ele fica onde você o deixou, e o card que cresce (porque a
sessão criou mais subagentes) empurra o vizinho, em vez de ficar por cima dele.

Os grupos também mudam de lugar: arraste o grupo pelo cabeçalho, com todos os cards dele, e deixe-o ao
lado de outro, embaixo, onde quiser (o "Sem grupo" também). Perto de outro grupo, ele se encaixa,
alinhado; solto por cima de outro, ele vai para o lado livre mais perto. Cada grupo tem a largura dos
seus cards, então os pequenos cabem lado a lado. **Reorganizar**, no alto, devolve à organização
automática só os cards, só os grupos ou tudo.

![O card "Relatório de outubro" arrastado para o lado do "Tema escuro do blog"; depois, "Só os cards", no menu do Reorganizar, devolve os dois à organização automática](docs/mover.webp)

Solto em outro grupo, o card muda de grupo; em "sem grupo", sai do grupo; no aviso "solte aqui para
criar um grupo com ela", cria um grupo novo, que já nasce com o nome aberto para você digitar. Na lista,
arraste a linha da sessão do mesmo jeito. Duplo clique renomeia o grupo ou a sessão (apagar o nome volta
ao título do Claude); os botões do grupo sobem, descem, recolhem e apagam (no mapa, as setas saem depois que você arruma os grupos à mão).

![Uma sessão arrastada até o aviso de criar um grupo, que nasce e recebe o nome Finanças](docs/organizar.webp)

No painel da sessão, **"sempre pôr neste grupo as sessões abertas em <pasta>"** cria uma regra: as
sessões que você abrir depois naquela pasta (ou numa subpasta) já entram no grupo. A escolha feita
numa sessão vale mais que a regra.

### Cores

Por padrão, tudo fica com as cores de sempre; a cor é só se você quiser. A paleta ao lado do nome do
grupo abre o seletor de cor: escolha qualquer cor na área de cor e na faixa de matiz, numa das cores
prontas, ou digite o hex. O quadro do grupo fica com um tom dela, e a borda também; a paleta vira um
quadradinho com a cor escolhida. O "Sem grupo" também tem a sua paleta: com uma cor, ele continua
tracejado, com a borda na cor e um tom leve dela no fundo. Cada card pode ter a sua cor do mesmo jeito:
a paleta aparece no canto do card quando o mouse passa por ele (e também no painel da sessão, e antes
do nome, na lista). A faixa no alto do card continua mostrando o estado da sessão. **Usar o padrão**
volta à cor de sempre.

![O seletor de cor do grupo "Loja online": arrastar na área de cor pinta o grupo na hora; depois, o card "Checkout com Pix" fica azul pelo hex](docs/cores.webp)

### Tudo de uma sessão, num clique

O painel mostra o seu último pedido inteiro, o plano (quando há um), o passo atual, a pasta, a branch,
o modelo, o modo de permissão, quantos subagentes rodam e terminaram, e a conta. Numa sessão encerrada,
ele copia o comando para retomá-la (`claude --resume …`, já na pasta e na conta certas).

![O painel de uma sessão: o grupo, a regra da pasta, o último pedido, o passo atual e os detalhes](docs/painel.webp)

### Salvar e imprimir

O botão direito abre o menu do vAgents: **Salvar como** imagem (PNG), PDF, Markdown ou JSON, e
**Imprimir** (também no Ctrl+P). Sai um documento com todas as sessões à mostra, cada uma com tudo o que
o painel mostra e a árvore inteira dos subagentes, no tema de agora (claro ou escuro). Os três pontinhos
do painel fazem o mesmo só com aquela sessão. O JSON traz os dados como o app os lê, com as datas em ISO,
para outro programa.

### Do seu jeito

<p align="center">
  <img src="docs/ajustes.webp" width="46%" alt="Os Ajustes: o tema, o aviso com som, abrir com o Windows, as sessões encerradas e as contas">
  &nbsp;
  <img src="docs/contas.webp" width="50%" alt="As contas do Claude Code: cada pasta de configuração com um nome e o comando que abre o Claude nela">
</p>

- **Contas do Claude Code:** usa mais de uma? O vAgents acha todas (a `CLAUDE_CONFIG_DIR` e as pastas
  `.claude` e `.claude-*` do seu usuário). Em "Contas do Claude Code…", dê a cada uma um nome e o
  comando que abre o Claude nela.
- **Tema:** claro ou escuro, no botão do sol e da lua; nos Ajustes, também "Como o Windows".
- **Plano:** ligado ou desligado e, no mapa, resumido (a barra) ou completo (as etapas e as tarefas).
- **Agentes no card:** embaixo do cabeçalho e do plano, ou à direita deles. É o padrão; o botão no canto
  de cada card muda só aquele card.
- **Avisos:** o de "esperando você" e o de "terminou", cada um com a sua chave e o seu som (um dos do
  vAgents, nenhum ou um arquivo seu); as sessões encerradas ficam na lista por 1, 3 ou 24 horas.
- **Responder pelo popup:** ligado ou desligado (vem desligado), na ilha do topo ou no canto, com um
  "Testar". Se não der para pôr o hook numa conta (um `settings.json` que não é um JSON válido, por
  exemplo), os Ajustes dizem qual e por quê, e o arquivo fica como estava.
- **Versão nova:** quando sai uma, uma pílula discreta na barra de cima ("Versão 0.2.0 disponível") abre a
  página dela, com as novidades e o instalador; o x dispensa aquela versão. Dá para desligar a consulta.

### Leve na bandeja

Fechar a janela tira a tela da memória: na bandeja, o vAgents usa uns **8 MB** e continua de olho nas
sessões e avisando. Com a janela aberta, uns 300 MB, quase tudo do WebView2 (o motor do Edge que
desenha a tela); reabrir leva menos de um segundo. "Abrir com o Windows", nos Ajustes, liga junto com o
computador, só na bandeja.

## Perguntas frequentes

<details>
<summary><b>É de graça?</b></summary>
<br>

Sim. O código é aberto, com a [licença MIT](LICENSE).

</details>

<details>
<summary><b>Funciona no Mac ou no Linux?</b></summary>
<br>

Ainda não. O instalador é só para Windows: a bandeja, o popup, o som e a checagem dos processos foram
feitos e testados lá. A leitura das sessões (`src-tauri/sessoes`) não depende do Windows.

</details>

<details>
<summary><b>Meus dados vão para algum lugar?</b></summary>
<br>

Não. Sem conta, sem servidor, sem telemetria. O vAgents só lê os arquivos que o Claude Code grava na
sua pasta de usuário, e guarda o que é seu em `%APPDATA%\br.com.viniciusventura.vagents\`. A única
conexão é a consulta às versões novas no GitHub, que não manda nada seu e dá para desligar. Veja
[Privacidade e segurança](#privacidade-e-segurança).

</details>

<details>
<summary><b>Por que o Windows avisa na instalação?</b></summary>
<br>

O instalador não tem assinatura de código, que é cara para um projeto pessoal. Em "O Windows protegeu o
computador", clique em **Mais informações → Executar assim mesmo**. O código está todo aqui, para quem
quiser conferir ou [gerar o próprio instalador](#desenvolver).

</details>

<details>
<summary><b>Meu Claude Code fica numa pasta diferente. Ele acha?</b></summary>
<br>

Ele acha sozinho a `CLAUDE_CONFIG_DIR` e as pastas `.claude` e `.claude-*` da sua pasta de usuário que
tenham `projects` ou `sessions`. Para observar outras pastas, crie o `vagents.config.json` na pasta de
dados (`%APPDATA%\br.com.viniciusventura.vagents\`):

```json
{
  "pastas": ["D:/claude/pessoal", "D:/claude/trabalho"],
  "retencaoHoras": 24
}
```

Com `"pastas"`, valem exatamente as listadas; `"retencaoHoras"` diz por quanto tempo uma sessão
encerrada continua na lista. O nome e o comando de cada conta continuam em "Contas do Claude Code…",
nos Ajustes.

</details>

<details>
<summary><b>Uma sessão aparece com o estado errado, ou não aparece.</b></summary>
<br>

O vAgents lê arquivos internos do Claude Code, que não são uma API: uma atualização pode mudá-los. Ele
foi feito e testado no Claude Code 2.1.319. Se algo parar de bater depois de atualizar o Claude Code,
[abra uma issue](../../issues) com a versão; o conserto fica num lugar só, `src-tauri/sessoes`.

</details>

<details>
<summary><b>O plano de uma sessão não aparece.</b></summary>
<br>

O plano é a lista de tarefas que o Claude monta com o TaskCreate. Nos modelos novos, essas ferramentas
vêm desligadas: ligue-as com o `CLAUDE_CODE_ENABLE_TODO_TOOLS` (veja
[O plano de cada sessão](#o-plano-de-cada-sessão)) e abra uma sessão nova. Mesmo ligadas, o Claude só
monta a lista quando o trabalho tem vários passos.

</details>

<details>
<summary><b>O que o "Responder pelo popup" muda no meu Claude Code?</b></summary>
<br>

Só o `settings.json` de cada conta: entra um grupo em `hooks.PermissionRequest` que chama o próprio
`vagents.exe --responder`. O resto do arquivo fica como estava, na mesma ordem, e a primeira mudança
guarda uma cópia, `settings.json.antes-do-vagents`. Desligar a opção tira o grupo. O Claude Code relê o
arquivo sozinho: vale até para as sessões que já estavam abertas.

Com o vAgents fechado, o hook sai em menos de meio segundo, sem resposta, e a pergunta fica só no
terminal, como sempre. Se você atualizar o vAgents para outra pasta, ele acerta o caminho no hook na
próxima abertura.

</details>

<details>
<summary><b>O popup não apareceu.</b></summary>
<br>

Confira, nos Ajustes, se o aviso está ligado, e use o "Testar" dele. Com o Windows em apresentação, num
jogo em tela cheia ou com a tela bloqueada, o aviso fica quieto de propósito. Uma janela que você mesmo
abriu no terminal (como o `/config`) também não avisa. O de "terminou" não vem para um trabalho de menos
de 15 s, nem enquanto algum subagente da sessão ainda roda.

O popup da pergunta segue a mesma regra: numa apresentação, em tela cheia ou com a tela bloqueada, a
pergunta espera, e ele abre quando o Windows voltar a aceitar avisos (se você não respondeu no terminal
antes). Ele só vem nas sessões abertas depois de ligar a opção? Não: o Claude Code relê o hook em todas.
Mas uma pergunta que já estava na tela antes de ligar fica só no terminal.

</details>

## Privacidade e segurança

- **Nada seu sai do computador.** Sem telemetria e sem atualização automática. A única conexão é uma
  consulta, no máximo a cada 6 h, à [última versão do vAgents](https://api.github.com/repos/viniventur/vagents/releases/latest)
  na API pública do GitHub, para mostrar a pílula de versão nova; ela não manda dado nenhum seu e se
  desliga nos Ajustes ("Avisar quando sair uma versão nova"). Um link (como o do site do autor) abre no
  seu navegador, nunca dentro do app.
- **Ele só lê.** Os históricos do Claude Code têm tudo o que você conversou com ele; o vAgents os lê
  para montar a tela e não escreve neles nem os copia para lugar nenhum. A única escrita na pasta do
  Claude Code é o hook do "Responder pelo popup", no `settings.json`, quando você liga a opção.
- **A ponte do popup só escuta em `127.0.0.1`**, numa porta que muda a cada abertura e com um token
  novo, guardados no `ponte.json` da pasta do app: um pedido sem o token não é atendido, e nada chega
  de outra máquina.
- **A interface é fechada**: só conversa com o núcleo pelo IPC do Tauri, a política de conteúdo (CSP) só
  aceita o que vem do próprio app (e, de fora, só a API do GitHub) e a janela não navega para fora dele.
- **"Abrir com o Windows"** grava a entrada de sempre em `HKCU\...\Run`, e só quando você liga.

### De onde vêm os dados

Para a tela, nada de hooks: o vAgents lê, a cada segundo, o que o Claude Code já grava. A única
configuração é a do plano, que precisa das ferramentas de tarefas ligadas
([O plano de cada sessão](#o-plano-de-cada-sessão)). O hook só entra com o
[Responder pelo popup](#responder-sem-ir-ao-terminal), e só para as perguntas.

| Arquivo | O que dá |
| --- | --- |
| `<config>/sessions/<pid>.json` | as sessões abertas e o estado: `status` = `busy`, `shell` (parada, com um shell em segundo plano rodando), `idle` ou `waiting` (com `waitingFor`) |
| `<config>/projects/<pasta>/<sessão>.jsonl` | o histórico: `ai-title` (tema), `last-prompt` (descrição), o passo atual, o modelo e a branch |
| `<config>/projects/<pasta>/<sessão>/subagents/agent-<id>.meta.json` | cada subagente: tipo, descrição, `spawnDepth`, `toolUseId` (quem o criou) e `finished` |
| `<config>/projects/<pasta>/<sessão>/subagents/agent-<id>.jsonl` | o passo atual de cada subagente e se ele foi parado no meio |
| `<config>/projects/<pasta>/<sessão>/subagents/workflows/<run>/` | os agentes de um Workflow (os mesmos dois arquivos) e o `journal.jsonl`, que diz quais terminaram |
| `<config>/tasks/<sessão>/<id>.json` | a lista de tarefas da sessão: o título, o estado, o que está em andamento (`activeForm`) e a etapa (`metadata.etapa`); os horários vêm do resultado do TaskCreate e do TaskUpdate no histórico |

Os históricos são lidos do fim para o começo e depois só no que cresce, então arquivos de dezenas de
MB não pesam.

## Desenvolver

Precisa do Windows, do [Node](https://nodejs.org) 22+ com o [pnpm](https://pnpm.io) e do
[Rust](https://rustup.rs) com o toolchain MSVC (o do Visual Studio Build Tools).

```sh
pnpm install
pnpm app          # o vAgents em desenvolvimento (Tauri + Vite, com recarga)
pnpm dev          # só a interface no navegador, com sessões de exemplo (bom para mexer no visual)
pnpm app:build    # o instalador, em src-tauri\target\release\bundle\nsis\
```

```sh
pnpm test && pnpm typecheck
pnpm test:rust    # a leitura das sessões (src-tauri/sessoes) e a casca
```

<details>
<summary><b>Inspecionar o app de verdade</b></summary>
<br>

Com o DevTools remoto do WebView2, dá para inspecionar e dirigir o app em `http://127.0.0.1:9333` (pelo
`edge://inspect` ou pelo protocolo do DevTools), com as suas sessões reais. Em `pnpm dev`, `?aviso` na
URL mostra o popup de exemplo, e `?aviso=terminou`, o de uma sessão que terminou; `?versao-nova`
mostra a pílula de versão nova. `?pergunta` mostra a janela da pergunta com uma de exemplo, e
`?pergunta=varias`, `=permissao`, `=edicao`, `=plano`, `=desenho` ou `=todas`, as outras;
`&posicao=canto` a põe no canto, e `&recolhida`, a pílula.

```sh
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333 pnpm app
```

Feche antes o vAgents instalado: os dois usam o mesmo identificador, e o de desenvolvimento só traria a
janela do instalado. Há também um teste, desligado por padrão, que lê as sessões reais desta máquina
(só leitura):

```sh
cargo test --manifest-path src-tauri/sessoes/Cargo.toml --test dados_reais -- --ignored --nocapture
```

</details>

<details>
<summary><b>Publicar uma versão</b></summary>
<br>

Suba a versão em `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`, anote no
[CHANGELOG](CHANGELOG.md), gere o instalador com `pnpm app:build` e anexe-o a uma Release do GitHub:

```sh
gh release create v0.8.4 src-tauri/target/release/bundle/nsis/vAgents_0.8.4_x64-setup.exe --title "vAgents 0.8.4" --notes-file docs/release-0.8.4.md
```

O botão "Baixar para Windows" aponta para a Release mais recente.

</details>

<details>
<summary><b>Por dentro</b></summary>
<br>

- **[Tauri 2](https://tauri.app)**: o núcleo em Rust lê as sessões numa linha de fundo, fica na bandeja,
  mostra o popup e toca o som. O Tauri usa o WebView2 que já vem no Windows, então o instalador tem 2 MB.
- **React 19, Vite, Tailwind 4 e [React Flow](https://reactflow.dev)** na interface. A organização é um
  JSON, sem banco.

```
src-tauri/sessoes/   a leitura das sessões do Claude Code (Rust, sem Tauri, com testes próprios)
  registry.rs        sessions/<pid>.json: as sessões abertas e o estado
  transcript.rs      o que interessa nos históricos (tema, pedido, passo atual)
  subagents.rs       os subagentes e quem criou quem
  workflows.rs       os runs de Workflow, cada um com os seus agentes
  tarefas.rs         tasks/<sessão>/: o plano, em etapas, com os horários tirados do histórico
  monitor.rs         o retrato de todas as sessões, a cada segundo, só quando muda
src-tauri/src/
  lib.rs             a janela, os comandos, as contas e a linha que acompanha as sessões
  janela.rs          a bandeja, o ponto de "esperando você" e a janela que é criada e destruída
  aviso.rs           o popup, os toques (sintetizados na hora, ou o seu arquivo) e o "não incomodar"
  avisos.rs          quando avisar (a sessão que passou a esperar ou que terminou, sem rajadas)
  hook.rs            o hook PermissionRequest no settings.json de cada conta: pôr, tirar e conferir
  ponte.rs           a ponte (TCP em 127.0.0.1, com token) e o vagents.exe --responder que o hook chama
  pergunta.rs        a fila das perguntas e a janela delas, na ilha do topo ou no canto
src/
  layout.ts          as caixas, as árvores, os grupos, o "pente" das ligações e os cards e grupos arrumados à mão
  lib/lista.ts       a lista: as linhas, o recolher e o expandir
  lib/plano.ts       o plano resumido: a etapa de agora, quanto falta e as tarefas de antes, de agora e de depois
  lib/organizacao.ts os grupos, os nomes, as cores, o lugar dos cards e dos grupos e as regras por pasta
  lib/cor.ts         o hex e as contas do seletor de cor (matiz, saturação e brilho)
  lib/toque.ts       o seu arquivo de som virando um toque (WAV curto, sem silêncio, no volume certo)
  nodes.tsx, App.tsx a tela; Lista.tsx, a lista; SeletorDeCor.tsx, o seletor de cor
  Plano.tsx          o plano no painel e no documento do "Salvar como"
  Aviso.tsx          o popup; ContasDoClaude.tsx, as contas
  Pergunta.tsx       a janela da pergunta: as escolhas, a permissão e o plano
  lib/pergunta.ts    o que cada pergunta pede e a resposta que volta ao Claude Code
  lib/markdown.ts    o markdown do plano, sem biblioteca
  demo.ts            as sessões de exemplo do pnpm dev
```

</details>

## Licença

O código é [MIT](LICENSE). O símbolo (o V de agentes) e a identidade visual são da marca
[Vinícius Ventura](https://viniciusventura.com.br) e não entram na licença: num fork, troque o ícone
(`src-tauri/icons/fonte.svg`, que o `pnpm tauri icon` transforma no resto e o `pnpm icone`, depois
dele, no `icon.ico` com todos os tamanhos do Windows), o símbolo (`src/Marca.tsx`)
e o crédito (`src/Credito.tsx`).

A fonte é a [Source Serif 4](https://github.com/adobe-fonts/source-serif) (SIL Open Font License), os
ícones são do [Phosphor](https://phosphoricons.com) (MIT) e o canvas é do
[React Flow](https://reactflow.dev) (MIT). As sessões nas imagens são de exemplo. vAgents não é um
produto da Anthropic; Claude e Claude Code são marcas dela.

<br>

<p align="center">
  <sub>Feito por <a href="https://viniciusventura.com.br">Vinícius Ventura</a></sub>
</p>
