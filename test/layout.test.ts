import { describe, expect, it } from 'vitest'
import type { AgentView, PlanView, SessionView, Snapshot } from '../shared/model.ts'
import {
  PLANO_COMPLETO,
  PLANO_RESUMIDO,
  SEM_GRUPO,
  SIZE,
  alturaDaCabeca,
  alturaDoPlano,
  areaNoPonto,
  buildGraph,
  collapse,
  countAgents,
  medidasDoCard,
  perColumn,
  porRecencia,
  roundedPath,
} from '../src/layout.ts'
import { VAZIA, alternarLugarDosAgentes, alternarRecolhido, criarGrupo, moverSessao } from '../src/lib/organizacao.ts'
import type { ModoDoPlano } from '../src/lib/plano.ts'

const agent = (id: string, status: AgentView['status'], updatedAt: number, parentId: string | null = null): AgentView => ({
  id,
  parentId,
  description: id,
  agentType: 'general-purpose',
  status,
  startedAt: updatedAt - 1000,
  updatedAt,
  depth: parentId ? 2 : 1,
})

const session = (key: string, status: SessionView['status'], agents: AgentView[] = [], updatedAt = 1_000_000): SessionView => ({
  key,
  sessionId: key,
  configDir: 'cfg',
  account: 'Pessoal',
  cwd: 'D:\\x',
  project: 'x',
  title: key,
  status,
  updatedAt,
  agents,
})

const snap = (sessions: SessionView[]): Snapshot => ({ generatedAt: 1_000_000, configDirs: ['cfg'], retentionMs: 0, sessions })
const opts = { expanded: new Set<string>(), endedWindowMs: 3_600_000, selectedId: null }

describe('collapse', () => {
  it('mostra os que rodam e os 3 concluídos mais recentes (os mais recentes em cima); o resto vai para o "+N"', () => {
    const list = [agent('r1', 'running', 50), ...Array.from({ length: 6 }, (_, i) => agent(`d${i}`, 'done', i))]
    const { shown, hidden } = collapse(list, false)
    expect(shown.map((a) => a.id)).toEqual(['r1', 'd5', 'd4', 'd3'])
    expect(hidden.map((a) => a.id).sort()).toEqual(['d0', 'd1', 'd2'])
    // Aberto, mostra todos, na mesma ordem.
    expect(collapse(list, true).shown.map((a) => a.id)).toEqual(['r1', 'd5', 'd4', 'd3', 'd2', 'd1', 'd0'])
  })

  it('os que rodam vêm primeiro (o que começou por último em cima), depois os que terminaram por último', () => {
    const lista = [
      { ...agent('velho', 'running', 90), startedAt: 10 },
      { ...agent('acabou-agora', 'done', 100), startedAt: 5 },
      { ...agent('novo', 'running', 80), startedAt: 60 },
      { ...agent('interrompido', 'interrupted', 95), startedAt: 20 },
      { ...agent('antigo', 'done', 30), startedAt: 1 },
    ]
    expect(porRecencia(lista).map((a) => a.id)).toEqual(['novo', 'velho', 'acabou-agora', 'interrompido', 'antigo'])
  })

  it('não cria um "+1"', () => {
    const list = Array.from({ length: 4 }, (_, i) => agent(`d${i}`, 'done', i))
    expect(collapse(list, false).hidden).toEqual([])
  })
})

describe('countAgents', () => {
  it('conta os agentes de um Workflow, mas não o cartão do run', () => {
    const lista = [
      agent('a1', 'interrupted', 10),
      { ...agent('wf_1', 'running', 50), agentType: 'workflow' },
      { ...agent('w1', 'done', 20, 'wf_1'), agentType: 'Implementar' },
      { ...agent('w2', 'running', 50, 'wf_1'), agentType: 'Revisar' },
    ]
    expect(countAgents(lista)).toEqual({ running: 1, done: 1, interrupted: 1 })
  })
})

describe('buildGraph', () => {
  it('deixa cada árvore dentro da sua caixa e as caixas sem se sobrepor', () => {
    const many = Array.from({ length: 12 }, (_, i) => agent(`a${i}`, i < 10 ? 'running' : 'done', i))
    const graph = buildGraph(
      snap([
        session('s1', 'running', many),
        session('s2', 'waiting', [agent('b', 'running', 1), agent('c', 'running', 2, 'b')]),
        session('s3', 'idle'),
      ]),
      opts,
    )
    const boxes = graph.nodes.filter((n) => n.type === 'session')
    expect(boxes).toHaveLength(3)
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.position.x + (a.width ?? 0) <= b.position.x ||
          b.position.x + (b.width ?? 0) <= a.position.x ||
          a.position.y + (a.height ?? 0) <= b.position.y ||
          b.position.y + (b.height ?? 0) <= a.position.y
        expect(apart).toBe(true)
      }
    }
    for (const node of graph.nodes) {
      if (node.type === 'session') continue
      const key = node.id.split(':')[1]
      const box = boxes.find((b) => b.id === `s:${key}`)!
      expect(node.position.x).toBeGreaterThanOrEqual(box.position.x)
      expect(node.position.y).toBeGreaterThanOrEqual(box.position.y + SIZE.head)
      expect(node.position.x + (node.width ?? 0)).toBeLessThanOrEqual(box.position.x + (box.width ?? 0))
      expect(node.position.y + (node.height ?? 0)).toBeLessThanOrEqual(box.position.y + (box.height ?? 0))
    }
    // O neto "c" se liga ao "b", não ao principal.
    expect(graph.edges.some((e) => e.source === 'a:s2:b' && e.target === 'a:s2:c')).toBe(true)
    // 12 à mostra: não cabem numa coluna de 10, e nenhum some.
    expect(graph.nodes.filter((n) => n.type === 'agent' && n.id.startsWith('a:s1:'))).toHaveLength(12)
    // Em duas colunas as ligações viram pente; numa coluna só, continuam curvas.
    const s1 = graph.edges.filter((e) => e.source === 'm:s1')
    expect(s1.every((e) => e.data?.route !== undefined)).toBe(true)
    expect(s1.filter((e) => e.data?.route?.laneK === null)).toHaveLength(10)
    expect(graph.edges.filter((e) => e.source === 'm:s2').every((e) => e.data?.route === undefined)).toBe(true)
  })

  it('a sessão com plano ganha a barra embaixo do cabeçalho, e a árvore começa depois dela', () => {
    const comPlano: SessionView = {
      ...session('p', 'running', [agent('x', 'running', 1)]),
      plan: { stages: [{ number: 1, name: 'Ler', tasks: [{ id: '1', title: 'Ler', status: 'running' }] }], updatedAt: 0 },
    }
    const semPlano = session('q', 'running', [agent('x', 'running', 1)])
    // Só a tarefa de agora, sem descrição: a barra e uma linha.
    const resumido = PLANO_RESUMIDO.topo + PLANO_RESUMIDO.linha + PLANO_RESUMIDO.fim
    expect(alturaDaCabeca(comPlano)).toBe(SIZE.head + resumido)
    expect(alturaDaCabeca(semPlano)).toBe(SIZE.head)
    const graph = buildGraph(snap([comPlano, semPlano]), opts)
    const no = (id: string) => graph.nodes.find((n) => n.id === id)!
    expect(no('s:p').height).toBe((no('s:q').height ?? 0) + resumido)
    // O agente principal (e o resto da árvore) fica abaixo da barra.
    expect(no('m:p').position.y - no('s:p').position.y).toBe(SIZE.head + resumido)
    expect(no('m:q').position.y - no('s:q').position.y).toBe(SIZE.head)
    expect(no('a:p:x').position.y).toBeGreaterThanOrEqual(no('s:p').position.y + SIZE.head + resumido)
  })

  it('no plano resumido, o card ganha uma linha para a tarefa de antes, a de depois e a descrição da de agora', () => {
    const l = PLANO_RESUMIDO
    const comPlano = (plan: PlanView): SessionView => ({ ...session('p', 'running'), plan })
    const tarefas = (...status: ('done' | 'running' | 'pending')[]): PlanView => ({
      stages: [{ number: 1, tasks: status.map((st, i) => ({ id: String(i + 1), title: `T${i + 1}`, status: st })) }],
      updatedAt: 0,
    })
    expect(alturaDoPlano(comPlano(tarefas('done', 'running', 'pending')))).toBe(l.topo + 3 * l.linha + l.fim)
    expect(alturaDoPlano(comPlano(tarefas('running', 'pending')))).toBe(l.topo + 2 * l.linha + l.fim)
    expect(alturaDoPlano(comPlano(tarefas('done', 'done')))).toBe(l.topo + l.linha + l.fim)
    const comDescricao = tarefas('done', 'running')
    comDescricao.stages[0]!.tasks[1]!.description = 'O que ela faz'
    expect(alturaDoPlano(comPlano(comDescricao))).toBe(l.topo + 2 * l.linha + l.descricao + l.fim)
  })

  it('no plano completo, o card cresce linha por linha; com o plano desligado, fica sem ele', () => {
    const plano: PlanView = {
      stages: [
        { number: 1, name: 'Ler', tasks: [{ id: '1', title: 'Ler', status: 'done', startedAt: 1_000, finishedAt: 61_000 }] },
        {
          number: 2,
          name: 'Fazer',
          tasks: [
            { id: '2', title: 'Fazer A', status: 'running', startedAt: 61_000 },
            { id: '3', title: 'Fazer B', status: 'pending' },
          ],
        },
        { number: 3, name: 'Ver', tasks: [{ id: '4', title: 'Ver', status: 'pending' }] },
      ],
      updatedAt: 0,
    }
    const s: SessionView = { ...session('p', 'running', [agent('x', 'running', 1)]), plan: plano }
    const l = PLANO_COMPLETO
    // As três etapas, os horários das duas que começaram, as quatro tarefas e os respiros entre as etapas.
    const completo = l.topo + 3 * l.etapa + 2 * l.tempo + 4 * l.tarefa + 2 * l.respiro + l.fim
    expect(alturaDoPlano(s, 'completo')).toBe(completo)
    // Antes (Ler), agora (Fazer A) e depois (Fazer B).
    expect(alturaDoPlano(s, 'resumido')).toBe(PLANO_RESUMIDO.topo + 3 * PLANO_RESUMIDO.linha + PLANO_RESUMIDO.fim)
    expect(alturaDoPlano(s, 'oculto')).toBe(0)
    expect(alturaDoPlano(session('q', 'idle'), 'completo')).toBe(0)

    const no = (modo: ModoDoPlano, id: string) => buildGraph(snap([s]), { ...opts, plano: modo }).nodes.find((n) => n.id === id)!
    expect(no('completo', 'm:p').position.y - no('completo', 's:p').position.y).toBe(SIZE.head + completo)
    expect(no('oculto', 'm:p').position.y - no('oculto', 's:p').position.y).toBe(SIZE.head)
    expect((no('completo', 's:p').height ?? 0) - (no('oculto', 's:p').height ?? 0)).toBe(completo)
    expect(no('completo', 's:p').data).toMatchObject({ plano: 'completo' })
    expect(no('oculto', 's:p').data).toMatchObject({ plano: 'oculto' })
  })

  it('com os agentes à direita, a árvore começa no alto, ao lado do cabeçalho e do plano, e o card fica mais baixo', () => {
    const plano: PlanView = {
      stages: [{ number: 1, name: 'Fazer', tasks: Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, title: `T${i}`, status: 'pending' as const })) }],
      updatedAt: 0,
    }
    const s: SessionView = { ...session('p', 'running', [agent('x', 'running', 1), agent('y', 'done', 2)]), plan: plano }
    const no = (o: Parameters<typeof buildGraph>[1], id: string) => buildGraph(snap([s]), o).nodes.find((n) => n.id === id)!
    const embaixo = { ...opts, plano: 'completo' as const }
    const direita = { ...embaixo, agentes: 'direita' as const }
    const cabeca = alturaDaCabeca(s, 'completo')

    // Embaixo (o padrão): a árvore depois do cabeçalho e do plano.
    expect(no(embaixo, 'm:p').position.x).toBe(SIZE.pad)
    expect(no(embaixo, 'm:p').position.y).toBeGreaterThanOrEqual(cabeca)
    expect(no(embaixo, 's:p').data).toMatchObject({ agentes: 'embaixo' })

    // À direita: a árvore começa no alto, depois da coluna, e o card tem a altura da mais alta das duas.
    const m = no(direita, 'm:p')
    const card = no(direita, 's:p')
    expect(card.data).toMatchObject({ agentes: 'direita' })
    expect(m.position.x).toBe(SIZE.coluna + SIZE.gapColuna)
    expect(m.position.y).toBeLessThan(cabeca)
    expect(no(direita, 'a:p:x').position.x).toBe(SIZE.coluna + SIZE.gapColuna + SIZE.mainW + SIZE.gapX)
    expect(card.width).toBe(SIZE.coluna + SIZE.gapColuna + SIZE.mainW + SIZE.gapX + SIZE.agentW + SIZE.pad)
    expect(card.height).toBe(cabeca + SIZE.fimDaColuna)
    expect(card.height!).toBeLessThan(no(embaixo, 's:p').height!)

    // A escolha do card (o botão dele) vale mais que o padrão dos Ajustes.
    const org = alternarLugarDosAgentes(VAZIA, 'p', 'direita')
    expect(no({ ...direita, organizacao: org }, 's:p').data).toMatchObject({ agentes: 'embaixo' })
    expect(no({ ...direita, organizacao: org }, 'm:p').position.x).toBe(SIZE.pad)
  })

  it('à direita, sem plano, a árvore alta manda na altura do card', () => {
    const s = session('q', 'running', Array.from({ length: 4 }, (_, i) => agent(`a${i}`, 'running', i)))
    const arvore = { w: 700, h: 500 }
    expect(medidasDoCard(s, arvore, 'oculto', 'direita')).toEqual({
      w: SIZE.coluna + SIZE.gapColuna + 700 + SIZE.pad,
      h: 500 + 2 * SIZE.pad,
      arvore: { x: SIZE.coluna + SIZE.gapColuna, y: SIZE.pad },
    })
    expect(medidasDoCard(s, arvore, 'oculto', 'embaixo')).toEqual({
      w: 700 + 2 * SIZE.pad,
      h: SIZE.head + 500 + SIZE.pad,
      arvore: { x: SIZE.pad, y: SIZE.head },
    })
  })

  it('com muitos filhos, as colunas crescem para o bloco não virar uma faixa', () => {
    expect(perColumn(4)).toBe(SIZE.perCol)
    expect(perColumn(109)).toBe(17)
  })

  it('o caminho do pente arredonda as curvas e ignora pontos repetidos', () => {
    expect(roundedPath([[0, 0], [10, 0], [10, 0], [20, 0]])).toBe('M 0 0 L 20 0')
    expect(roundedPath([[0, 0], [40, 0], [40, 40]], 10)).toBe('M 0 0 L 30 0 Q 40 0 40 10 L 40 40')
  })

  it('esconde as encerradas fora da janela escolhida', () => {
    const sessions = [session('nova', 'ended', [], 1_000_000 - 60_000), session('velha', 'ended', [], 1_000_000 - 7_200_000)]
    expect(buildGraph(snap(sessions), opts).sessions.map((s) => s.key)).toEqual(['nova'])
    expect(buildGraph(snap(sessions), { ...opts, endedWindowMs: 0 }).sessions).toEqual([])
  })
})

describe('grupos', () => {
  const tres = [session('s1', 'running'), session('s2', 'idle'), session('s3', 'waiting')]
  const comGrupos = () => {
    let org = criarGrupo(VAZIA, 'Trabalho', 'trab').org
    org = criarGrupo(org, 'Vazio', 'vaz').org
    org = moverSessao(org, 's1', 'trab')
    return moverSessao(org, 's3', 'trab')
  }

  it('cada sessão fica dentro da faixa do seu grupo; o resto vai para "sem grupo"', () => {
    const graph = buildGraph(snap(tres), { ...opts, organizacao: comGrupos() })
    // De cima para baixo, na ordem dos grupos (a ordem da lista é outra: é a do DOM, que fica estável).
    const faixas = graph.nodes.filter((n) => n.type === 'lane').sort((a, b) => a.position.y - b.position.y)
    expect(faixas.map((f) => f.id)).toEqual(['g:trab', 'g:vaz', `g:${SEM_GRUPO}`])
    const dentro = (sessaoId: string, faixaId: string) => {
      const s = graph.nodes.find((n) => n.id === sessaoId)!
      const f = faixas.find((n) => n.id === faixaId)!
      return (
        s.position.x >= f.position.x &&
        s.position.y >= f.position.y + SIZE.laneHead &&
        s.position.x + (s.width ?? 0) <= f.position.x + (f.width ?? 0) &&
        s.position.y + (s.height ?? 0) <= f.position.y + (f.height ?? 0)
      )
    }
    expect(dentro('s:s1', 'g:trab')).toBe(true)
    expect(dentro('s:s3', 'g:trab')).toBe(true)
    expect(dentro('s:s2', `g:${SEM_GRUPO}`)).toBe(true)
    // O grupo vazio continua lá, como alvo para arrastar.
    expect(faixas.find((f) => f.id === 'g:vaz')?.height).toBe(SIZE.laneHead + SIZE.laneEmpty)
    // As faixas não se sobrepõem.
    for (let i = 1; i < faixas.length; i++) {
      const a = faixas[i - 1]!
      expect(faixas[i]!.position.y).toBeGreaterThanOrEqual(a.position.y + (a.height ?? 0))
    }
  })

  it('o grupo recolhido mostra só o cabeçalho, com a contagem', () => {
    const graph = buildGraph(snap(tres), { ...opts, organizacao: alternarRecolhido(comGrupos(), 'trab') })
    expect(graph.nodes.some((n) => n.id === 's:s1')).toBe(false)
    const faixa = graph.nodes.find((n) => n.id === 'g:trab')!
    expect(faixa.height).toBe(SIZE.laneHead)
    expect(faixa.type === 'lane' && faixa.data.contagem).toEqual({ waiting: 1, running: 1, shell: 0, idle: 0, ended: 0 })
  })

  it('acha o grupo sob o ponto do arraste', () => {
    const graph = buildGraph(snap(tres), { ...opts, organizacao: comGrupos() })
    const vazio = graph.areas.find((a) => a.id === 'vaz')!
    expect(areaNoPonto(graph.areas, vazio.x + 10, vazio.y + 10)).toBe('vaz')
    expect(areaNoPonto(graph.areas, -50, -50)).toBeNull()
  })
})
