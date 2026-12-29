import { describe, expect, it } from 'vitest'
import type { PlanView, StageView, TaskView } from '../shared/model.ts'
import {
  agoraDoPlano,
  etapaAntesDoTitulo,
  focoDoPlano,
  formaDaBarra,
  resumirPlano,
  resumoDoPlano,
  rotuloDaEtapa,
  tempoDaEtapa,
  tempoDaTarefa,
  textoDaEtapa,
  textoDasFeitas,
} from '../src/lib/plano.ts'

const MIN = 60_000
const AGORA = 1_000_000_000

const tarefa = (id: string, status: TaskView['status'], extra: Partial<TaskView> = {}): TaskView => ({ id, title: `Tarefa ${id}`, status, ...extra })
const etapa = (number: number | undefined, name: string | undefined, tasks: TaskView[]): StageView => ({ number, name, tasks })
const plano = (...stages: StageView[]): PlanView => ({ stages, updatedAt: AGORA })

/** Três etapas: a 1 feita, a 2 no meio (uma feita, uma em andamento, uma por fazer), a 3 por fazer. */
const noMeio = plano(
  etapa(1, 'Entender', [
    tarefa('1', 'done', { startedAt: AGORA - 30 * MIN, finishedAt: AGORA - 25 * MIN }),
    tarefa('2', 'done', { startedAt: AGORA - 25 * MIN, finishedAt: AGORA - 20 * MIN }),
  ]),
  etapa(2, 'Implementar', [
    tarefa('3', 'done', { startedAt: AGORA - 20 * MIN, finishedAt: AGORA - 12 * MIN }),
    tarefa('4', 'running', { startedAt: AGORA - 12 * MIN, activeForm: 'Integrando o gateway' }),
    tarefa('5', 'pending'),
  ]),
  etapa(3, 'Validar', [tarefa('6', 'pending'), tarefa('7', 'pending')]),
)

describe('o resumo do plano', () => {
  it('conta as tarefas, acha a em andamento, a próxima e a etapa de agora', () => {
    const r = resumirPlano(noMeio)
    expect([r.feitas, r.total, r.completo]).toEqual([3, 7, false])
    expect(r.atual?.id).toBe('4')
    expect(r.proxima?.id).toBe('5')
    expect(r.indiceAtual).toBe(1)
    expect(r.etapas.map((e) => [e.rotulo, e.estado, e.feitas, e.total])).toEqual([
      ['Etapa 1 · Entender', 'done', 2, 2],
      ['Etapa 2 · Implementar', 'running', 1, 3],
      ['Etapa 3 · Validar', 'pending', 0, 2],
    ])
    expect(textoDasFeitas(r)).toBe('3 de 7')
    expect(textoDaEtapa(r)).toBe('Etapa 2 · Implementar')
  })

  it('a etapa com umas feitas e nenhuma em andamento conta como em andamento, e é a de agora', () => {
    const r = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done')]), etapa(2, 'B', [tarefa('2', 'done'), tarefa('3', 'pending')])))
    expect(r.atual).toBeNull()
    expect(r.etapas[1]?.estado).toBe('running')
    expect(r.indiceAtual).toBe(1)
  })

  it('os horários de uma etapa: do primeiro começo ao último fim', () => {
    const [feita, andamento, porFazer] = resumirPlano(noMeio).etapas
    expect(feita?.comecou).toBe(AGORA - 30 * MIN)
    expect(feita?.terminou).toBe(AGORA - 20 * MIN)
    expect(tempoDaEtapa(feita!)).toMatch(/^\d\d:\d\d → \d\d:\d\d · 10 min 00 s$/)
    expect(andamento?.terminou).toBeUndefined()
    expect(tempoDaEtapa(andamento!)).toMatch(/^desde \d\d:\d\d$/)
    expect(tempoDaEtapa(porFazer!)).toBe('')
  })

  it('o tempo de uma tarefa: quanto levou, ou quanto já leva', () => {
    expect(tempoDaTarefa(tarefa('1', 'done', { startedAt: AGORA - 5 * MIN, finishedAt: AGORA - 2 * MIN }), AGORA)).toBe('3 min 00 s')
    expect(tempoDaTarefa(tarefa('2', 'running', { startedAt: AGORA - 90_000 }), AGORA)).toBe('1 min 30 s')
    expect(tempoDaTarefa(tarefa('3', 'pending'), AGORA)).toBe('')
    expect(tempoDaTarefa(tarefa('4', 'done'), AGORA)).toBe('')
  })

  it('tudo feito: "Plano concluído"', () => {
    const r = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done')]), etapa(2, 'B', [tarefa('2', 'done')])))
    expect(r.completo).toBe(true)
    expect(r.indiceAtual).toBeNull()
    expect(textoDaEtapa(r)).toBe('Plano concluído')
  })
})

describe('os nomes das etapas', () => {
  it('com número e nome, só o nome, só o número, ou sem nada', () => {
    expect(rotuloDaEtapa(etapa(2, 'Implementar', []), false)).toBe('Etapa 2 · Implementar')
    expect(rotuloDaEtapa(etapa(undefined, 'Implementar', []), false)).toBe('Implementar')
    expect(rotuloDaEtapa(etapa(2, undefined, []), false)).toBe('Etapa 2')
    // As tarefas sem etapa: "Tarefas" quando são o plano inteiro, "Outras tarefas" junto de etapas.
    expect(rotuloDaEtapa(etapa(undefined, undefined, []), true)).toBe('Tarefas')
    expect(rotuloDaEtapa(etapa(undefined, undefined, []), false)).toBe('Outras tarefas')
  })
})

describe('o que o plano diz agora', () => {
  it('em andamento, o activeForm da tarefa (ou o título, sem ele)', () => {
    const r = resumirPlano(noMeio)
    expect(agoraDoPlano(r, { status: 'running' })).toEqual({ tipo: 'andamento', texto: 'Integrando o gateway' })
    // Esperando você: a tarefa continua em andamento.
    expect(agoraDoPlano(r, { status: 'waiting' }).tipo).toBe('andamento')
    const semActiveForm = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'running')])))
    expect(agoraDoPlano(semActiveForm, { status: 'running' }).texto).toBe('Tarefa 1')
  })

  it('entre uma tarefa e outra, a próxima', () => {
    const r = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'pending')])))
    expect(agoraDoPlano(r, { status: 'running' })).toEqual({ tipo: 'proxima', texto: 'A seguir: Tarefa 2' })
  })

  it('parada ou encerrada com tarefas por fazer: quantas ficaram', () => {
    const r = resumirPlano(noMeio)
    expect(agoraDoPlano(r, { status: 'idle' })).toEqual({ tipo: 'parou', texto: 'Parou com 4 tarefas por fazer' })
    expect(agoraDoPlano(r, { status: 'ended' }).tipo).toBe('parou')
    const umaSo = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'pending')])))
    expect(agoraDoPlano(umaSo, { status: 'ended' }).texto).toBe('Parou com 1 tarefa por fazer')
  })

  it('tudo feito', () => {
    const r = resumirPlano(plano(etapa(undefined, undefined, [tarefa('1', 'done'), tarefa('2', 'done')])))
    expect(agoraDoPlano(r, { status: 'idle' })).toEqual({ tipo: 'pronto', texto: '2 tarefas concluídas' })
  })

  it('numa linha, para o Markdown', () => {
    expect(resumoDoPlano(resumirPlano(noMeio), { status: 'running' })).toBe('3 de 7 tarefas concluídas · Etapa 2 · Implementar · Integrando o gateway')
    // Uma etapa só: o nome dela não diz nada a mais.
    const unica = resumirPlano(plano(etapa(undefined, undefined, [tarefa('1', 'done'), tarefa('2', 'pending')])))
    expect(resumoDoPlano(unica, { status: 'idle' })).toBe('1 de 2 tarefas concluídas · Parou com 1 tarefa por fazer')
    const pronto = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done')])))
    expect(resumoDoPlano(pronto, { status: 'idle' })).toBe('1 de 1 tarefa concluída')
  })
})

describe('o resumo do card: antes, agora e depois', () => {
  const linhas = (r: ReturnType<typeof resumirPlano>, status: 'running' | 'idle' = 'running') =>
    focoDoPlano(r, { status }).map((f) => [f.papel, f.rotulo, f.tarefa.id])

  it('em andamento: a última concluída antes, a de agora e a primeira por fazer depois, mesmo em outra etapa', () => {
    expect(linhas(resumirPlano(noMeio))).toEqual([
      ['antes', 'Antes', '3'],
      ['agora', 'Agora', '4'],
      ['depois', 'Depois', '5'],
    ])
    const fimDaEtapa = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'running')]), etapa(2, 'B', [tarefa('3', 'pending')])))
    expect(linhas(fimDaEtapa).map(([papel, , id]) => [papel, id])).toEqual([
      ['antes', '1'],
      ['agora', '2'],
      ['depois', '3'],
    ])
    expect(focoDoPlano(resumirPlano(noMeio), { status: 'running' })[1]?.viva).toBe(true)
  })

  it('numa sessão parada, a de agora "Parou"; sem nenhuma em andamento, a próxima "A seguir"', () => {
    const parada = focoDoPlano(resumirPlano(noMeio), { status: 'idle' })[1]
    expect([parada?.rotulo, parada?.viva]).toEqual(['Parou', false])
    const entreUmaEOutra = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'pending'), tarefa('3', 'pending')])))
    expect(linhas(entreUmaEOutra)).toEqual([
      ['antes', 'Antes', '1'],
      ['agora', 'A seguir', '2'],
      ['depois', 'Depois', '3'],
    ])
  })

  it('na primeira não há antes, na última não há depois, e com tudo feito não há linha', () => {
    expect(linhas(resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'running'), tarefa('2', 'pending')]))))).toEqual([
      ['agora', 'Agora', '1'],
      ['depois', 'Depois', '2'],
    ])
    expect(linhas(resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'running')]))))).toEqual([
      ['antes', 'Antes', '1'],
      ['agora', 'Agora', '2'],
    ])
    expect(focoDoPlano(resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done')]))))).toEqual([])
  })

  it('fora de ordem: antes pula as que não terminaram, depois pula as já feitas', () => {
    const r = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done'), tarefa('2', 'pending'), tarefa('3', 'running'), tarefa('4', 'done'), tarefa('5', 'pending')])))
    expect(linhas(r).map(([papel, , id]) => [papel, id])).toEqual([
      ['antes', '1'],
      ['agora', '3'],
      ['depois', '5'],
    ])
  })

  it('a descrição vai só na de agora, e só quando diz mais que o título', () => {
    const com = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'done', { description: 'x' }), tarefa('2', 'running', { description: ' Canário e links. ' })])))
    expect(focoDoPlano(com).map((f) => f.descricao)).toEqual([undefined, 'Canário e links.'])
    const repetida = resumirPlano(plano(etapa(1, 'A', [tarefa('1', 'running', { description: 'Tarefa 1' })])))
    expect(focoDoPlano(repetida)[0]?.descricao).toBeUndefined()
  })

  it('cada linha traz a etapa dela antes do título, sem repetir o nome que o título já tem', () => {
    expect(focoDoPlano(resumirPlano(noMeio)).map((f) => f.etapa)).toEqual(['Etapa 2 · Implementar', 'Etapa 2 · Implementar', 'Etapa 2 · Implementar'])
    // Como no plano real: a etapa 13 se chama "Fase 14", e o título começa com isso.
    const real = resumirPlano(
      plano(
        etapa(12, undefined, [tarefa('16', 'done', { title: 'Fase 13: admin só pela VPN' })]),
        etapa(13, 'Fase 14', [tarefa('17', 'running', { title: 'Fase 14: travas e avaliação da IA' })]),
        etapa(14, 'Stripe', [tarefa('18', 'pending', { title: 'Bloco 2: Stripe' })]),
      ),
    )
    expect(focoDoPlano(real).map((f) => f.etapa)).toEqual(['Etapa 12', 'Etapa 13', 'Etapa 14 · Stripe'])
  })
})

describe('a etapa antes do título', () => {
  it('o número e o nome; o nome some quando o título já começa com ele; sem nada, nada', () => {
    expect(etapaAntesDoTitulo(etapa(2, 'Implementar', []), 'Tratar o webhook')).toBe('Etapa 2 · Implementar')
    expect(etapaAntesDoTitulo(etapa(13, 'Fase 14', []), 'Fase 14: travas')).toBe('Etapa 13')
    expect(etapaAntesDoTitulo(etapa(13, 'fase 14', []), 'Fase 14 · travas')).toBe('Etapa 13')
    // "Fase 1" não é o começo de "Fase 14".
    expect(etapaAntesDoTitulo(etapa(1, 'Fase 1', []), 'Fase 14: travas')).toBe('Etapa 1 · Fase 1')
    expect(etapaAntesDoTitulo(etapa(undefined, 'Validar', []), 'Testar')).toBe('Validar')
    expect(etapaAntesDoTitulo(etapa(3, undefined, []), 'Testar')).toBe('Etapa 3')
    expect(etapaAntesDoTitulo(etapa(undefined, undefined, []), 'Testar')).toBeUndefined()
  })
})

describe('a forma da barra', () => {
  /** Um plano com etapas de tantas tarefas, todas por fazer. */
  const comEtapas = (...tamanhos: number[]) => {
    let id = 0
    return resumirPlano(plano(...tamanhos.map((n, i) => etapa(i + 1, undefined, Array.from({ length: n }, () => tarefa(String(++id), 'pending'))))))
  }

  it('sem a largura (o card, o painel): um quadradinho por tarefa até 40, depois um trecho por etapa', () => {
    expect(formaDaBarra(comEtapas(2, 3, 2))).toBe('tarefas')
    expect(formaDaBarra(comEtapas(20, 20))).toBe('tarefas')
    expect(formaDaBarra(comEtapas(20, 21))).toBe('etapas')
  })

  it('com mais de 15 etapas, uma faixa só, mesmo no card e no painel', () => {
    const iguais = (etapas: number, tarefas: number) => comEtapas(...Array.from({ length: etapas }, () => tarefas))
    expect(formaDaBarra(iguais(15, 1))).toBe('tarefas')
    expect(formaDaBarra(iguais(15, 3))).toBe('etapas')
    expect(formaDaBarra(iguais(16, 1))).toBe('continua')
    expect(formaDaBarra(iguais(16, 3))).toBe('continua')
  })

  it('na lista, a forma mais detalhada que cabe: quadradinhos, trechos por etapa ou uma faixa só', () => {
    // 7 tarefas em 3 etapas: 10 px de respiro entre as etapas, 8 entre as tarefas; sobram 7 px por tarefa.
    expect(formaDaBarra(comEtapas(2, 3, 2), 70)).toBe('tarefas')
    // 14 tarefas em 4 etapas: os quadradinhos teriam 2,5 px; os trechos, 11 px ou mais.
    expect(formaDaBarra(comEtapas(3, 4, 4, 3), 70)).toBe('etapas')
    // Como no plano real: 21 tarefas em 17 etapas; só os respiros entre as etapas já passam de 70 px.
    expect(formaDaBarra(comEtapas(2, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1), 70)).toBe('continua')
  })
})
