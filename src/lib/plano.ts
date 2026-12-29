// O plano de uma sessão (a lista de tarefas do Claude Code, em etapas) resumido para a tela: quanto já
// foi feito, em que etapa ele está e o que está em andamento. O card, o painel, a lista e o documento
// tiram daqui o que mostram.

import type { PlanView, SessionView, StageView, TaskStatus, TaskView } from '../../shared/model.ts'
import { duration, plural } from '../text.ts'

export interface EtapaResumida {
  etapa: StageView
  /** "Etapa 2 · Implementar", "Implementar", "Etapa 2"; as tarefas sem etapa, "Outras tarefas" (ou "Tarefas", se só houver elas). */
  rotulo: string
  estado: TaskStatus
  feitas: number
  total: number
  /** Quando a primeira tarefa dela começou. */
  comecou?: number
  /** Quando a última terminou (só com todas concluídas). */
  terminou?: number
}

export interface ResumoDoPlano {
  etapas: EtapaResumida[]
  feitas: number
  total: number
  /** A tarefa em andamento (a primeira, se houver mais de uma). */
  atual: TaskView | null
  /** A primeira pendente, na ordem do plano. */
  proxima: TaskView | null
  /** A etapa em que o plano está: a da tarefa em andamento, senão a primeira com tarefa por fazer. null com tudo feito. */
  indiceAtual: number | null
  completo: boolean
}

/**
 * Como o card do mapa mostra o plano (nos Ajustes): resumido (a etapa de agora, a barra e a tarefa em
 * andamento, com a de antes e a de depois) ou completo (todas as etapas e as tarefas, com os horários,
 * como no painel).
 */
export type FormaDoPlano = 'resumido' | 'completo'
export const FORMAS_DO_PLANO: readonly FormaDoPlano[] = ['resumido', 'completo']
/** O plano na tela: numa das formas, ou escondido (desligado nos Ajustes). */
export type ModoDoPlano = FormaDoPlano | 'oculto'

/** O que a linha de baixo do plano diz, e com que tom. */
export interface AgoraDoPlano {
  tipo: 'andamento' | 'proxima' | 'parou' | 'pronto'
  texto: string
}

export function rotuloDaEtapa(etapa: StageView, sozinha: boolean): string {
  if (etapa.number !== undefined && etapa.name) return `Etapa ${etapa.number} · ${etapa.name}`
  if (etapa.name) return etapa.name
  if (etapa.number !== undefined) return `Etapa ${etapa.number}`
  return sozinha ? 'Tarefas' : 'Outras tarefas'
}

/** Concluída com todas as tarefas concluídas; em andamento com alguma em andamento, ou com umas feitas e outras não; pendente se nenhuma começou. */
function estadoDaEtapa(tarefas: TaskView[]): TaskStatus {
  if (tarefas.length > 0 && tarefas.every((t) => t.status === 'done')) return 'done'
  if (tarefas.some((t) => t.status !== 'pending')) return 'running'
  return 'pending'
}

function menor(valores: (number | undefined)[]): number | undefined {
  const xs = valores.filter((v): v is number => v !== undefined)
  return xs.length ? Math.min(...xs) : undefined
}

function maior(valores: (number | undefined)[]): number | undefined {
  const xs = valores.filter((v): v is number => v !== undefined)
  return xs.length ? Math.max(...xs) : undefined
}

export function resumirPlano(plano: PlanView): ResumoDoPlano {
  const sozinha = plano.stages.length === 1
  const etapas: EtapaResumida[] = plano.stages.map((etapa) => {
    const estado = estadoDaEtapa(etapa.tasks)
    return {
      etapa,
      rotulo: rotuloDaEtapa(etapa, sozinha),
      estado,
      feitas: etapa.tasks.filter((t) => t.status === 'done').length,
      total: etapa.tasks.length,
      comecou: menor(etapa.tasks.map((t) => t.startedAt ?? t.finishedAt)),
      terminou: estado === 'done' ? maior(etapa.tasks.map((t) => t.finishedAt)) : undefined,
    }
  })
  const tarefas = plano.stages.flatMap((e) => e.tasks)
  const total = tarefas.length
  const feitas = tarefas.filter((t) => t.status === 'done').length
  const atual = tarefas.find((t) => t.status === 'running') ?? null
  const proxima = tarefas.find((t) => t.status === 'pending') ?? null
  const comAtual = atual ? etapas.findIndex((e) => e.etapa.tasks.includes(atual)) : -1
  const comPendente = etapas.findIndex((e) => e.estado !== 'done')
  const indiceAtual = comAtual >= 0 ? comAtual : comPendente >= 0 ? comPendente : null
  return { etapas, feitas, total, atual, proxima, indiceAtual, completo: total > 0 && feitas === total }
}

/** "3 de 7". */
export function textoDasFeitas(r: ResumoDoPlano): string {
  return `${r.feitas} de ${r.total}`
}

/** A etapa em que o plano está ("Etapa 2 · Implementar"), ou "Plano concluído". */
export function textoDaEtapa(r: ResumoDoPlano): string {
  if (r.completo) return 'Plano concluído'
  const etapa = r.indiceAtual === null ? undefined : r.etapas[r.indiceAtual]
  return etapa?.rotulo ?? 'Tarefas'
}

/**
 * O que está em andamento ("Integrando com o gateway"), o que vem a seguir (com a sessão ainda aberta) ou
 * como ela parou: com tarefas por fazer, numa sessão parada ou encerrada, ou com tudo concluído.
 */
export function agoraDoPlano(r: ResumoDoPlano, sessao: Pick<SessionView, 'status'>): AgoraDoPlano {
  if (r.completo) return { tipo: 'pronto', texto: `${plural(r.total, 'tarefa concluída', 'tarefas concluídas')}` }
  const parada = sessao.status === 'idle' || sessao.status === 'ended'
  const faltam = r.total - r.feitas
  if (r.atual && !parada) return { tipo: 'andamento', texto: r.atual.activeForm ?? r.atual.title }
  if (parada) return { tipo: 'parou', texto: `Parou com ${plural(faltam, 'tarefa por fazer', 'tarefas por fazer')}` }
  return { tipo: 'proxima', texto: r.proxima ? `A seguir: ${r.proxima.title}` : 'Sem tarefa em andamento' }
}

/** Uma linha do resumo do plano no card: a tarefa de antes, a de agora e a de depois. */
export interface LinhaDoFoco {
  papel: 'antes' | 'agora' | 'depois'
  /** "Antes", "Agora", "Parou" (em andamento numa sessão parada), "A seguir" (nenhuma em andamento) ou "Depois". */
  rotulo: string
  tarefa: TaskView
  /**
   * A etapa em que a tarefa está, para vir antes do título: "Etapa 2 · Implementar", ou só "Etapa 13" quando
   * o título já começa com o nome dela ("Fase 14: travas…" na etapa "Etapa 13 · Fase 14"). Sem número nem
   * nome, nada.
   */
  etapa?: string
  /** Na linha de agora: a descrição da tarefa, quando ela diz mais que o título. */
  descricao?: string
  /** Na linha de agora: a tarefa está em andamento, e a sessão não parou. */
  viva?: boolean
}

/**
 * O plano em volta de onde ele está, para o resumo do card: a tarefa em andamento (ou, sem nenhuma, a
 * próxima por fazer), a última concluída antes dela e a primeira por fazer depois dela, na ordem do plano.
 * Vazio com tudo feito. Sem a sessão, o rótulo de agora não sabe se ela parou (basta para a altura).
 */
export function focoDoPlano(r: ResumoDoPlano, sessao?: Pick<SessionView, 'status'>): LinhaDoFoco[] {
  const foco = r.atual ?? r.proxima
  if (r.completo || !foco) return []
  const tarefas = r.etapas.flatMap((e) => e.etapa.tasks)
  const etapaDe = (t: TaskView) => {
    const etapa = r.etapas.find((e) => e.etapa.tasks.includes(t))?.etapa
    return etapa && etapaAntesDoTitulo(etapa, t.title)
  }
  const i = tarefas.indexOf(foco)
  const antes = tarefas.slice(0, i).findLast((t) => t.status === 'done')
  const depois = tarefas.slice(i + 1).find((t) => t.status !== 'done')
  const parada = sessao?.status === 'idle' || sessao?.status === 'ended'
  const descricao = foco.description?.trim()
  const linhas: LinhaDoFoco[] = []
  if (antes) linhas.push({ papel: 'antes', rotulo: 'Antes', tarefa: antes, etapa: etapaDe(antes) })
  linhas.push({
    papel: 'agora',
    rotulo: foco.status === 'running' ? (parada ? 'Parou' : 'Agora') : 'A seguir',
    tarefa: foco,
    etapa: etapaDe(foco),
    viva: foco.status === 'running' && !parada,
    descricao: descricao && descricao !== foco.title ? descricao : undefined,
  })
  if (depois) linhas.push({ papel: 'depois', rotulo: 'Depois', tarefa: depois, etapa: etapaDe(depois) })
  return linhas
}

/** O título começa com o nome da etapa ("Fase 14: travas" na etapa "Fase 14"; "Fase 140" não conta)? */
function comecaCom(titulo: string, nome: string): boolean {
  const t = titulo.toLocaleLowerCase('pt-BR')
  const n = nome.toLocaleLowerCase('pt-BR')
  return t.startsWith(n) && !/[\p{L}\p{N}]/u.test(t.charAt(n.length))
}

/** A etapa antes do título de uma tarefa dela, sem repetir o nome que o título já traz. */
export function etapaAntesDoTitulo(etapa: StageView, titulo: string): string | undefined {
  const nome = etapa.name && !comecaCom(titulo, etapa.name) ? etapa.name : undefined
  if (etapa.number !== undefined) return nome ? `Etapa ${etapa.number} · ${nome}` : `Etapa ${etapa.number}`
  return nome
}

/** Com mais tarefas que isso, a barra deixa de ter um quadradinho por tarefa. */
export const MAX_CELULAS = 40
/** Com mais etapas que isso, os respiros entre elas picotam a barra, em qualquer largura: ela vira uma faixa só. */
export const MAX_TRECHOS = 15
/** Os respiros da barra, em px: entre uma etapa e outra, e entre as tarefas de uma etapa (os do CSS). */
export const RESPIRO_ENTRE_ETAPAS = 5
export const RESPIRO_ENTRE_TAREFAS = 2
/** O menor quadradinho (ou trecho) que ainda se lê como um, em px. */
export const MIN_CELULA = 4

/**
 * Como a barra do plano se desenha: um quadradinho por tarefa, um trecho por etapa (que enche conforme as
 * tarefas dela) ou uma faixa contínua (feito, em andamento e o que falta). Sem a largura, como no card e no
 * painel, só contam o número de etapas e o de tarefas; com ela (a lista, onde a coluna é fixa), vale a forma
 * mais detalhada em que cada pedaço ainda tem MIN_CELULA, com os respiros.
 */
export type FormaDaBarra = 'tarefas' | 'etapas' | 'continua'

export function formaDaBarra(r: ResumoDoPlano, largura = Infinity): FormaDaBarra {
  const etapas = r.etapas.filter((e) => e.total > 0)
  if (etapas.length > MAX_TRECHOS) return 'continua'
  const entreEtapas = Math.max(0, etapas.length - 1) * RESPIRO_ENTRE_ETAPAS
  const entreTarefas = Math.max(0, r.total - etapas.length) * RESPIRO_ENTRE_TAREFAS
  if (r.total <= MAX_CELULAS && (largura - entreEtapas - entreTarefas) / r.total >= MIN_CELULA) return 'tarefas'
  const menor = Math.min(...etapas.map((e) => e.total))
  if (((largura - entreEtapas) * menor) / r.total >= MIN_CELULA) return 'etapas'
  return 'continua'
}

/** O texto curto de uma etapa para a dica da barra: "Etapa 1 · Entender: 2 de 2". */
export function dicaDoPlano(r: ResumoDoPlano): string {
  return r.etapas.map((e) => `${e.rotulo}: ${e.feitas} de ${e.total}`).join('\n')
}

/** "14:05". */
export function hora(at: number | undefined): string {
  if (!at) return ''
  return new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Quanto a tarefa levou (concluída) ou já leva (em andamento, até `agora`). */
export function tempoDaTarefa(t: TaskView, agora: number): string {
  if (t.status === 'done' && t.startedAt && t.finishedAt) return duration(t.finishedAt - t.startedAt)
  if (t.status === 'running' && t.startedAt) return duration(agora - t.startedAt)
  return ''
}

/** "14:02 → 14:08 · 6 min 10 s" numa etapa concluída; "desde 14:08" numa em andamento; nada numa por fazer. */
export function tempoDaEtapa(e: EtapaResumida): string {
  if (e.estado === 'done' && e.comecou && e.terminou) return `${hora(e.comecou)} → ${hora(e.terminou)} · ${duration(e.terminou - e.comecou)}`
  if (e.estado === 'running' && e.comecou) return `desde ${hora(e.comecou)}`
  return ''
}

/** O plano numa linha: "3 de 7 tarefas concluídas · Etapa 2 · Implementar · Integrando com o gateway". */
export function resumoDoPlano(r: ResumoDoPlano, sessao: Pick<SessionView, 'status'>): string {
  const feitas = `${r.feitas} de ${plural(r.total, 'tarefa concluída', 'tarefas concluídas')}`
  if (r.completo) return feitas
  const etapa = r.indiceAtual === null ? undefined : r.etapas[r.indiceAtual]
  const partes = [feitas, r.etapas.length > 1 ? etapa?.rotulo : undefined, agoraDoPlano(r, sessao).texto]
  return partes.filter(Boolean).join(' · ')
}
