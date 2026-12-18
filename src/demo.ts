// Os dados de exemplo: a tela aberta num navegador comum (pnpm dev), fora do app, mostra estas sessões
// fictícias. Servem para mexer no visual sem o Claude Code e para as capturas do README.

import type { AgentView, PlanView, SessionView, Snapshot, StageView, TaskView } from '../shared/model.ts'
import type { Organizacao } from './lib/organizacao.ts'
import type { Pergunta } from './lib/pergunta.ts'

const MIN = 60_000
const CONFIG = 'C:\\Users\\voce\\.claude'

function agente(id: string, descricao: string, tipo: string, status: AgentView['status'], comecou: number, fim: number, atividade?: string, pai: string | null = null): AgentView {
  return { id, parentId: pai, description: descricao, agentType: tipo, model: 'claude-sonnet-5-5', status, startedAt: comecou, updatedAt: fim, activity: atividade, depth: pai ? 2 : 1 }
}

function tarefa(id: string, titulo: string, status: TaskView['status'], comecou?: number, fim?: number, fazendo?: string, descricao?: string): TaskView {
  return { id, title: titulo, description: descricao, status, activeForm: fazendo, createdAt: comecou, startedAt: comecou, finishedAt: fim }
}

function etapa(numero: number | undefined, nome: string | undefined, tarefas: TaskView[]): StageView {
  return { number: numero, name: nome, tasks: tarefas }
}

function plano(atualizado: number, ...etapas: StageView[]): PlanView {
  return { stages: etapas, updatedAt: atualizado }
}

function sessao(id: string, dados: Omit<SessionView, 'key' | 'sessionId' | 'configDir' | 'account'>): SessionView {
  return { key: `${CONFIG}|${id}`, sessionId: id, configDir: CONFIG, account: 'padrão', ...dados }
}

export function retratoDeExemplo(agora: number): Snapshot {
  const ha = (minutos: number) => agora - minutos * MIN
  return {
    generatedAt: agora,
    configDirs: [CONFIG],
    retentionMs: 24 * 60 * MIN,
    sessions: [
      sessao('checkout-pix', {
        cwd: 'D:\\projetos\\loja-web',
        project: 'loja-web',
        title: 'Checkout com Pix',
        lastPrompt: 'Integra o Pix no checkout e me pergunta antes de mexer no banco de produção.',
        activity: 'Fazendo uma pergunta para você',
        activityAt: ha(1),
        model: 'claude-opus-5-5',
        gitBranch: 'feat/pix',
        permissionMode: 'default',
        status: 'waiting',
        waitingFor: 'input needed',
        statusSince: ha(1),
        startedAt: ha(48),
        updatedAt: ha(1),
        agents: [
          agente('a0', 'Levantar os requisitos do Pix', 'general-purpose', 'done', ha(48), ha(47), 'Lista de requisitos pronta.'),
          agente('a00', 'Ler o código do carrinho', 'Explore', 'done', ha(48), ha(46), 'O carrinho fecha o pedido em 2 passos.'),
          agente('a1', 'Mapear o checkout atual', 'Explore', 'done', ha(46), ha(41), 'Achei 3 telas e 2 rotas de pagamento.'),
          agente('a2', 'Ler a documentação do Pix', 'general-purpose', 'done', ha(45), ha(38), 'Resumo pronto: QR dinâmico e webhook.'),
          agente('a3', 'Comparar os gateways', 'general-purpose', 'done', ha(44), ha(30), 'Tabela com taxas e prazos.'),
          agente('a4', 'Revisar o fluxo de pagamento', 'Explore', 'running', ha(12), ha(0), 'Grep: createPayment'),
          agente('a5', 'Escrever os testes do Pix', 'general-purpose', 'running', ha(9), ha(0), 'Bash: pnpm test checkout'),
        ],
        plan: plano(
          ha(1),
          etapa(1, 'Entender', [
            tarefa('1', 'Levantar os requisitos do Pix', 'done', ha(48), ha(46)),
            tarefa('2', 'Mapear o checkout atual', 'done', ha(46), ha(41)),
          ]),
          etapa(2, 'Implementar', [
            tarefa('3', 'Escolher o gateway', 'done', ha(41), ha(30)),
            tarefa('4', 'Gerar o QR Code dinâmico', 'done', ha(30), ha(18)),
            tarefa(
              '5',
              'Tratar o webhook de confirmação',
              'running',
              ha(12),
              undefined,
              'Tratando o webhook de confirmação',
              'Conferir a assinatura do banco, marcar o pedido como pago e avisar o carrinho.',
            ),
            tarefa('6', 'Criar a tabela de pagamentos', 'pending'),
          ]),
          etapa(3, 'Validar', [tarefa('7', 'Escrever os testes do Pix', 'pending'), tarefa('8', 'Testar na homologação', 'pending')]),
        ),
      }),
      sessao('pedidos', {
        cwd: 'D:\\projetos\\loja-api',
        project: 'loja-api',
        title: 'Migração dos pedidos',
        lastPrompt: 'Migra a tabela de pedidos para o schema novo sem derrubar a API.',
        activity: 'Subagente: Migrar a tabela de pedidos',
        activityAt: ha(6),
        model: 'claude-opus-5-5',
        gitBranch: 'main',
        status: 'running',
        statusSince: ha(20),
        startedAt: ha(25),
        updatedAt: ha(0),
        agents: [
          agente('b1', 'Mapear as dependências da tabela', 'Explore', 'done', ha(22), ha(15), '4 views e 2 triggers.'),
          agente('b2', 'Migrar a tabela de pedidos', 'general-purpose', 'running', ha(14), ha(0), 'Bash: Copia o lote 37 de 52'),
          agente('b3', 'Validar as contagens', 'general-purpose', 'running', ha(5), ha(0), 'Read: checagem.sql', 'b2'),
          // Um Workflow: o cartão do run e, ligados a ele, os agentes, cada um com a fase no lugar do tipo.
          agente('wf_revisao', 'Revisar a migração por três lentes', 'workflow', 'running', ha(10), ha(0), 'Revisar: Lente de desempenho'),
          agente('w1', 'Lente de correção', 'Revisar', 'done', ha(10), ha(4), 'Entregando o resultado', 'wf_revisao'),
          agente('w2', 'Lente de segurança', 'Revisar', 'done', ha(10), ha(3), 'Entregando o resultado', 'wf_revisao'),
          agente('w3', 'Lente de desempenho', 'Revisar', 'running', ha(9), ha(0), 'Read: indices.sql', 'wf_revisao'),
        ],
        plan: plano(
          ha(6),
          etapa(1, 'Preparar', [
            tarefa('1', 'Mapear as dependências da tabela', 'done', ha(22), ha(15)),
            tarefa('2', 'Criar o schema novo', 'done', ha(15), ha(14)),
          ]),
          etapa(2, 'Migrar', [
            tarefa('3', 'Copiar os pedidos em lotes', 'running', ha(14), undefined, 'Copiando os pedidos em lotes'),
            tarefa('4', 'Recriar as views e os triggers', 'pending'),
          ]),
          etapa(3, 'Conferir', [tarefa('5', 'Validar as contagens', 'pending'), tarefa('6', 'Revisar a migração', 'pending')]),
        ),
      }),
      sessao('vitrine', {
        cwd: 'D:\\projetos\\loja-web',
        project: 'loja-web',
        title: 'Fotos da vitrine',
        lastPrompt: 'Otimiza as fotos da vitrine e roda os testes de ponta a ponta.',
        activity: 'Os testes de ponta a ponta estão rodando em segundo plano.',
        activityAt: ha(3),
        model: 'claude-sonnet-5-5',
        gitBranch: 'feat/vitrine',
        status: 'shell',
        statusSince: ha(3),
        startedAt: ha(30),
        updatedAt: ha(3),
        agents: [agente('d1', 'Comprimir as fotos', 'general-purpose', 'done', ha(28), ha(12), '84 fotos, 61% menores.')],
      }),
      sessao('blog', {
        cwd: 'D:\\projetos\\blog',
        project: 'blog',
        title: 'Tema escuro do blog',
        lastPrompt: 'Ajusta o tema escuro do blog e confere o contraste dos links.',
        activity: 'Pronto: os links passam de 4,5:1 nos dois temas.',
        activityAt: ha(14),
        model: 'claude-sonnet-5-5',
        gitBranch: 'tema-escuro',
        status: 'idle',
        statusSince: ha(14),
        startedAt: ha(70),
        updatedAt: ha(14),
        agents: [],
        plan: plano(
          ha(14),
          etapa(undefined, undefined, [
            tarefa('1', 'Ajustar as cores do tema escuro', 'done', ha(68), ha(40)),
            tarefa('2', 'Conferir o contraste dos links', 'done', ha(40), ha(22)),
            tarefa('3', 'Atualizar as capturas do README', 'done', ha(22), ha(14)),
          ]),
        ),
      }),
      sessao('relatorio', {
        cwd: 'D:\\projetos\\financas',
        project: 'financas',
        title: 'Relatório de outubro',
        lastPrompt: 'Fecha o relatório de outubro com os gráficos por categoria.',
        activity: 'Relatório salvo em relatorios/2026-10.pdf.',
        activityAt: ha(55),
        model: 'claude-sonnet-5-5',
        status: 'ended',
        startedAt: ha(120),
        updatedAt: ha(55),
        agents: [
          agente('c1', 'Somar as despesas por categoria', 'general-purpose', 'done', ha(110), ha(95), 'Planilha conferida.'),
          agente('c2', 'Montar os gráficos', 'general-purpose', 'done', ha(94), ha(70), 'Gráficos em SVG.'),
        ],
        plan: plano(
          ha(55),
          etapa(1, 'Somar', [tarefa('1', 'Somar as despesas por categoria', 'done', ha(110), ha(95))]),
          etapa(2, 'Montar', [tarefa('2', 'Montar os gráficos', 'done', ha(94), ha(70)), tarefa('3', 'Gerar o PDF', 'done', ha(70), ha(56))]),
          etapa(3, 'Enviar', [tarefa('4', 'Enviar o relatório por e-mail', 'pending')]),
        ),
      }),
    ],
  }
}

export function organizacaoDeExemplo(): Organizacao {
  return {
    versao: 1,
    grupos: [
      { id: 'g-loja', nome: 'Loja online' },
      { id: 'g-pessoal', nome: 'Pessoal' },
    ],
    sessoes: {},
    pastas: { 'D:\\projetos\\loja-web': 'g-loja', 'D:\\projetos\\loja-api': 'g-loja', 'D:\\projetos\\blog': 'g-pessoal', 'D:\\projetos\\financas': 'g-pessoal' },
  }
}

/** As perguntas de exemplo da janela da pergunta, num navegador comum: `?pergunta` (as escolhas),
 *  `?pergunta=varias`, `?pergunta=permissao`, `?pergunta=edicao`, `?pergunta=plano`, `?pergunta=desenho` (as
 *  opções com o esboço de cada tela) ou `?pergunta=todas`; com `&posicao=canto`, no canto. */
export function perguntasDeExemplo(qual: string): Pergunta[] {
  const base = { chegou: Date.now(), sessao: 'exemplo', chave: '', titulo: 'Checkout com Pix', projeto: 'loja-web', sugestoes: [], teste: false }
  const escolha: Pergunta = {
    ...base,
    id: 1,
    ferramenta: 'AskUserQuestion',
    entrada: {
      questions: [
        {
          question: 'Onde guardo o QR Code do Pix enquanto o pagamento não confirma?',
          header: 'QR Code',
          multiSelect: false,
          options: [
            { label: 'No Redis', description: 'Expira sozinho em 15 min; some se o Redis reiniciar' },
            { label: 'No Postgres', description: 'Fica no histórico do pedido; precisa de uma limpeza' },
            { label: 'Só na memória', description: 'O mais simples; perde tudo num deploy' },
          ],
        },
      ],
    },
  }
  const varias: Pergunta = {
    ...base,
    id: 2,
    ferramenta: 'AskUserQuestion',
    entrada: {
      questions: [
        (escolha.entrada.questions as unknown[])[0],
        {
          question: 'Quais telas avisam quando o Pix cai?',
          header: 'Telas',
          multiSelect: true,
          options: [{ label: 'Carrinho' }, { label: 'Meus pedidos' }, { label: 'Painel da loja', description: 'Com som' }],
        },
      ],
    },
  }
  const permissao: Pergunta = {
    ...base,
    id: 3,
    ferramenta: 'Bash',
    entrada: { command: 'pnpm prisma migrate dev --name pix_qrcode', description: 'Cria a tabela do QR Code no banco de desenvolvimento' },
    sugestoes: [
      { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'pnpm prisma migrate dev:*' }], behavior: 'allow', destination: 'localSettings' },
    ],
  }
  const edicao: Pergunta = {
    ...base,
    id: 4,
    agente: 'general-purpose',
    ferramenta: 'Edit',
    entrada: {
      file_path: 'D:\\loja-web\\src\\pagamento\\pix.ts',
      old_string: 'const EXPIRA_EM = 10 * MIN',
      new_string: 'const EXPIRA_EM = 15 * MIN\nconst TENTATIVAS = 3',
    },
    sugestoes: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }],
  }
  const plano: Pergunta = {
    ...base,
    id: 5,
    ferramenta: 'ExitPlanMode',
    entrada: {
      plan: '## Pix no checkout\n\nTrocar o boleto pelo **Pix** no último passo, sem mexer no carrinho.\n\n1. Gerar o QR Code no `POST /pedidos/:id/pix`\n2. Guardar no Redis por 15 min\n3. Ouvir o webhook do banco e marcar o pedido como pago\n4. Avisar o carrinho e o painel da loja\n\n### Fora do plano\n\n- O estorno, que fica para depois',
      planFilePath: 'C:\\Users\\voce\\.claude\\plans\\pix.md',
    },
  }
  // Os desenhos das opções (o preview): um esboço de cada tela, para comparar.
  const desenho: Pergunta = {
    ...base,
    id: 6,
    ferramenta: 'AskUserQuestion',
    entrada: {
      questions: [
        {
          question: 'Como fica o Pix na tela de pagamento?',
          header: 'Layout',
          multiSelect: false,
          options: [
            {
              label: 'Ao lado do resumo',
              description: 'O QR Code e o total à vista juntos',
              preview: [
              "┌──────────────────────────────────────────┐",
              "│  Pagamento                               │",
              "├──────────────────────┬───────────────────┤",
              "│  Resumo do pedido    │   ▄▄▄▄▄▄▄▄▄▄▄     │",
              "│  2 itens   R$ 89,90  │   █ QR Code █     │",
              "│  Frete     R$ 12,00  │   ▀▀▀▀▀▀▀▀▀▀▀     │",
              "│  ────────────────    │                   │",
              "│  Total    R$ 101,90  │  Expira em 14:59  │",
              "│                      │ [ Copiar código ] │",
              "└──────────────────────┴───────────────────┘",
            ].join('\n'),
            },
            {
              label: 'Em tela cheia',
              description: 'Só o QR Code, grande',
              preview: [
              "┌──────────────────────────────┐",
              "│         Pague com Pix        │",
              "│                              │",
              "│         ▄▄▄▄▄▄▄▄▄▄▄▄         │",
              "│         █          █         │",
              "│         █  QR Code █         │",
              "│         █          █         │",
              "│         ▀▀▀▀▀▀▀▀▀▀▀▀         │",
              "│                              │",
              "│        Expira em 14:59       │",
              "│    [ Copiar o código Pix ]   │",
              "└──────────────────────────────┘",
            ].join('\n'),
            },
            {
              label: 'Só o copia e cola',
              description: 'No celular, sem o QR Code',
              preview: [
              "# No celular, sem o QR",
              "┌──────────────────────────────┐",
              "│  Total            R$ 101,90  │",
              "│                              │",
              "│  00020126580014br.gov.bcb... │",
              "│  [ Copiar o código Pix ]     │",
              "│                              │",
              "│  Abra o app do banco e cole  │",
              "└──────────────────────────────┘",
            ].join('\n'),
            },
          ],
        },
      ],
    },
  }
  const todas = [escolha, permissao, plano]
  const porNome: Record<string, Pergunta[]> = {
    varias: [varias],
    permissao: [permissao],
    edicao: [edicao],
    plano: [plano],
    desenho: [desenho],
    todas,
  }
  return porNome[qual] ?? [escolha]
}
