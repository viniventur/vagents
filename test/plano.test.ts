import { describe, expect, it } from 'vitest'
import type { PlanView, StageView, TaskView } from '../shared/model.ts'
import {
  agoraDoPlano,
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
