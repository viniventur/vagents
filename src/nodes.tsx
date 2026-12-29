import { Handle, Position, type NodeProps, type NodeTypes } from '@xyflow/react'
import {
  CaretDown,
  CaretRight,
  CaretUp,
  Check,
  CheckCircle,
  Palette,
  PencilSimple,
  SquareSplitHorizontal,
  SquareSplitVertical,
  Trash,
  X,
} from '@phosphor-icons/react'
import { Fragment, createContext, memo, useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { PlanView, SessionView, TaskStatus, TaskView } from '../shared/model.ts'
import { NowContext } from './hooks.ts'
import {
  PLANO_COMPLETO,
  PLANO_RESUMIDO,
  SEM_GRUPO,
  SIZE,
  alturaDoPlano,
  type AgentFlowNode,
  type Counts,
  type LaneFlowNode,
  type MainFlowNode,
  type MoreFlowNode,
  type SessionFlowNode,
  type StatusCounts,
} from './layout.ts'
import type { Grupo, LugarDosAgentes } from './lib/organizacao.ts'
import {
  agoraDoPlano,
  dicaDoPlano,
  focoDoPlano,
  formaDaBarra,
  resumirPlano,
  tempoDaEtapa,
  tempoDaTarefa,
  textoDaEtapa,
  textoDasFeitas,
  type ResumoDoPlano,
} from './lib/plano.ts'
import { AGENT_STATUS, ESPERANDO_SHELL, ORDEM_DOS_ESTADOS, SESSION_STATUS, duration, modelLabel, plural, relTime, waitingReason } from './text.ts'

/** De quem é a cor que o seletor está mudando: o quadro de um grupo, o do "sem grupo" ou o card de uma sessão. */
export type AlvoDaCor = { tipo: 'grupo'; id: string } | { tipo: 'sem-grupo' } | { tipo: 'sessao'; chave: string }

/** O que os nós pedem à tela (o App fornece): arrastar, renomear, colorir e mexer nos grupos. */
export interface Acoes {
  iniciarArraste: (sessao: SessionView, nome: string, e: ReactPointerEvent) => void
  /** O mesmo, a partir de um agente ou do "+N" do card (nós à parte, que só sabem a chave da sessão). */
  arrastarCard: (chave: string, e: ReactPointerEvent) => void
  /** Começa a arrastar um grupo inteiro pelo cabeçalho da faixa (o id do grupo, ou SEM_GRUPO). */
  arrastarGrupo: (id: string, e: ReactPointerEvent) => void
  renomearSessao: (chave: string, nome: string) => void
  editarGrupo: (id: string | null) => void
  renomearGrupo: (id: string, nome: string) => void
  recolherGrupo: (id: string) => void
  moverGrupo: (id: string, direcao: -1 | 1) => void
  apagarGrupo: (id: string) => void
  /** Abre (ou fecha, se já está aberto para o mesmo alvo) o seletor de cor junto do botão. */
  escolherCor: (alvo: AlvoDaCor, botao: HTMLElement, peloTeclado: boolean) => void
  /** Abre o painel da sessão no plano dela. */
  verPlano: (chave: string) => void
  /** Leva os agentes do card para o outro lado: de embaixo do cabeçalho para a direita, ou de volta. */
  alternarAgentes: (chave: string) => void
}

export const AcoesContext = createContext<Acoes | null>(null)

export function useAcoes(): Acoes {
  const acoes = useContext(AcoesContext)
  if (!acoes) throw new Error('AcoesContext sem provedor')
  return acoes
}

export function cls(...parts: (string | false | undefined | null)[]): string {
  return parts.filter(Boolean).join(' ')
}

/**
 * O botão da cor de um grupo ou de um card: o quadradinho cheio com a cor escolhida, ou o ícone da paleta
 * (a de sempre, sem cor escolhida). O clique abre o seletor e não chega ao que está embaixo (não arrasta
 * o card nem abre o painel); o mouse não tira o foco de onde ele está (o nome do grupo que você está
 * digitando, por exemplo).
 */
export function BotaoDeCor({
  cor,
  rotulo,
  className,
  aoClicar,
}: {
  cor: string | null
  rotulo: string
  className?: string
  aoClicar: (botao: HTMLElement, peloTeclado: boolean) => void
}) {
  return (
    <button
      type="button"
      className={cls('cor-botao nodrag nopan', cor ? 'tem-cor' : 'is-padrao', className)}
      style={cor ? ({ '--cor': cor } as CSSProperties) : undefined}
      aria-label={rotulo}
      title={cor ? `${rotulo}: ${cor}` : `${rotulo}: a de sempre. Clique para escolher outra.`}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.preventDefault()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        aoClicar(e.currentTarget, e.detail === 0)
      }}
    >
      {!cor && <Palette aria-hidden />}
    </button>
  )
}

/**
 * O botão do card que leva a árvore dos agentes para o outro lado: para a direita do cabeçalho e do plano
 * (o card fica mais largo e mais baixo) ou de volta para baixo deles. O ícone mostra para onde ela vai.
 * Como o da cor, não arrasta o card nem abre o painel.
 */
function BotaoDosAgentes({ lugar, aoClicar }: { lugar: LugarDosAgentes; aoClicar: () => void }) {
  const rotulo = lugar === 'embaixo' ? 'Pôr os agentes à direita' : 'Pôr os agentes embaixo'
  return (
    <button
      type="button"
      className="lado-botao nodrag nopan"
      aria-label={rotulo}
      title={rotulo}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.preventDefault()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        aoClicar()
      }}
    >
      {lugar === 'embaixo' ? <SquareSplitHorizontal aria-hidden /> : <SquareSplitVertical aria-hidden />}
    </button>
  )
}

/**
 * Os nós só leem o `data`: mudar de lugar (no arraste, a cada quadro) não redesenha o conteúdo deles, só
 * o invólucro do React Flow, que é quem posiciona.
 */
function soOData<P extends { data: unknown }>(antes: Readonly<P>, depois: Readonly<P>): boolean {
  return antes.data === depois.data
}

export function Selo({ status }: { status: SessionView['status'] }) {
  return (
    <span className={cls('selo', `is-${status}`)}>
      <span className="ponto ponto-vivo" aria-hidden />
      {SESSION_STATUS[status]}
    </span>
  )
}

/** Um texto que vira campo: Enter ou sair do campo grava, Esc desiste. */
export function TextoEditavel({
  valor,
  editando,
  aoComecar,
  aoTerminar,
  className,
  titulo,
}: {
  valor: string
  editando: boolean
  aoComecar: () => void
  aoTerminar: (novo: string | null) => void
  className?: string
  titulo?: string
}) {
  const campo = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState(valor)
  useEffect(() => {
    if (!editando) return
    setTexto(valor)
    requestAnimationFrame(() => {
      campo.current?.focus()
      campo.current?.select()
    })
  }, [editando, valor])
  if (!editando) {
    return (
      <span className={className} title={titulo ?? 'Duplo clique para renomear'} onDoubleClick={aoComecar}>
        {valor}
      </span>
    )
  }
  return (
    <input
      ref={campo}
      className={cls('editar-nome nodrag nopan nowheel', className)}
      value={texto}
      aria-label="Novo nome"
      onChange={(e) => setTexto(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') aoTerminar(texto)
        if (e.key === 'Escape') aoTerminar(null)
        e.stopPropagation()
      }}
      onBlur={() => aoTerminar(texto)}
    />
  )
}

export function idadeDaSessao(s: SessionView, now: number): string {
  if (s.status === 'ended') return `encerrada ${relTime(s.updatedAt, now)}`
  if (s.status === 'waiting' && s.statusSince) return `esperando ${relTime(s.statusSince, now)}`
  return s.startedAt ? `aberta ${relTime(s.startedAt, now)}` : ''
}

const SessionNode = memo(function SessionNode({ data }: NodeProps<SessionFlowNode>) {
  const now = useContext(NowContext)
  const acoes = useAcoes()
  const [editando, setEditando] = useState(false)
  const s = data.session
  return (
    // O card arrasta de qualquer lugar: o cabeçalho, o plano, o fundo entre os agentes e os próprios agentes
    // (que são nós à parte, por cima dele: veja o arrastarCard).
    <div
      className={cls('sessao nopan', `is-${s.status}`, `agentes-${data.agentes}`, data.selected && 'is-selected', data.cor && 'tem-cor')}
      style={data.cor ? ({ '--cor-cartao': data.cor } as CSSProperties) : undefined}
      onPointerDown={(e) => {
        if (e.button === 0 && !editando) acoes.iniciarArraste(s, data.nome, e)
      }}
    >
      {/* O cabeçalho e o plano. Com os agentes à direita, numa coluna da largura do layout (SIZE.coluna). */}
      <div className="sessao-coluna" style={data.agentes === 'direita' ? { width: SIZE.coluna } : undefined}>
        <header className="sessao-cabeca" title="Arraste para mudar o card de lugar, ou para outro grupo">
          <div className="sessao-meta">
            <Selo status={s.status} />
            {/* Onde ela roda: no card estreito, desce para uma linha só dela (index.css). */}
            <span className="sessao-onde">
              <span className="sessao-projeto" title={s.cwd}>
                {s.project}
              </span>
              {s.gitBranch && s.gitBranch !== 'HEAD' && (
                <span className="sessao-rotulo" title={`Branch: ${s.gitBranch}`}>
                  {s.gitBranch}
                </span>
              )}
              {data.multiConfig && (
                <span className="sessao-rotulo" title={`Conta: ${s.account}`}>
                  {s.account}
                </span>
              )}
            </span>
            <span className="sessao-idade">{idadeDaSessao(s, now)}</span>
            <span className="sessao-botoes">
              <BotaoDosAgentes lugar={data.agentes} aoClicar={() => acoes.alternarAgentes(s.key)} />
              <BotaoDeCor
                cor={data.cor}
                rotulo="Cor do card"
                className="cor-botao-cartao"
                aoClicar={(botao, peloTeclado) => acoes.escolherCor({ tipo: 'sessao', chave: s.key }, botao, peloTeclado)}
              />
            </span>
          </div>
          <h2 className="sessao-titulo">
            <TextoEditavel
              className="block truncate"
              valor={data.nome}
              editando={editando}
              aoComecar={() => setEditando(true)}
              aoTerminar={(novo) => {
                setEditando(false)
                if (novo !== null && novo.trim() !== data.nome) acoes.renomearSessao(s.key, novo.trim() === s.title ? '' : novo)
              }}
            />
          </h2>
          {s.lastPrompt ? (
            <p className="sessao-desc" title={s.lastPrompt}>
              {s.lastPrompt}
            </p>
          ) : (
            <p className="sessao-desc is-vazia">Sem pedido registrado ainda.</p>
          )}
        </header>
        {s.plan && data.plano === 'resumido' && <PlanoNoCartao sessao={s} plano={s.plan} />}
        {s.plan && data.plano === 'completo' && <PlanoCompletoNoCartao sessao={s} plano={s.plan} />}
      </div>
    </div>
  )
}, soOData)

/**
 * A barra do plano: um quadradinho por tarefa (cheio: concluída; em ciano: em andamento; vazado: por
 * fazer), com um respiro entre uma etapa e outra. Quando os quadradinhos não cabem (muitas tarefas, ou a
 * `largura` curta da lista), cada etapa vira um trecho que enche; e, com etapas demais ou sem lugar nem para
 * os trechos, a barra vira uma faixa só (formaDaBarra).
 */
export function BarraDoPlano({ resumo, className, largura }: { resumo: ResumoDoPlano; className?: string; largura?: number }) {
  const forma = formaDaBarra(resumo, largura)
  if (forma === 'continua') {
    return (
      <span className={cls('plano-barra', className)} aria-hidden>
        <FaixaDoPlano tarefas={resumo.etapas.flatMap((e) => e.etapa.tasks)} />
      </span>
    )
  }
  return (
    <span className={cls('plano-barra', className)} aria-hidden>
      {resumo.etapas.map((e, i) => (
        <span key={i} className="plano-trecho" style={{ flexGrow: e.total }}>
          {forma === 'tarefas' ? (
            e.etapa.tasks.map((t) => <span key={t.id} className={cls('plano-celula', `is-${t.status}`)} />)
          ) : (
            <FaixaDoPlano tarefas={e.etapa.tasks} />
          )}
        </span>
      ))}
    </span>
  )
}

/** Uma faixa contínua que enche: as concluídas, as em andamento e, vazado, as por fazer. */
function FaixaDoPlano({ tarefas }: { tarefas: TaskView[] }) {
  const quantas = (estado: TaskStatus) => tarefas.filter((t) => t.status === estado).length
  return (
    <span className="plano-faixa">
      {(['done', 'running', 'pending'] as const).map((estado) => {
        const n = quantas(estado)
        return n > 0 && <span key={estado} className={cls('plano-celula', `is-${estado}`)} style={{ flexGrow: n }} />
      })}
    </span>
  )
}

/** As medidas do plano resumido, para o CSS: as mesmas que o layout soma (PLANO_RESUMIDO). */
const LINHAS_DO_RESUMO = {
  '--resumo-topo': `${PLANO_RESUMIDO.topo}px`,
  '--resumo-linha': `${PLANO_RESUMIDO.linha}px`,
  '--resumo-descricao': `${PLANO_RESUMIDO.descricao}px`,
} as CSSProperties

/**
 * O plano no card, embaixo do cabeçalho: em que etapa a sessão está e quantas tarefas já foram feitas e,
 * embaixo da barra, a tarefa de agora (com a descrição), a que veio antes e a que vem depois, cada uma
 * com a etapa dela na frente. O clique abre
 * o painel da sessão no plano; arrastar daqui move o card (o verPlano ignora o clique que encerra um
 * arraste).
 */
function PlanoNoCartao({ sessao: s, plano }: { sessao: SessionView; plano: PlanView }) {
  const acoes = useAcoes()
  const r = resumirPlano(plano)
  const foco = focoDoPlano(r, s)
  const agora = agoraDoPlano(r, s)
  return (
    <button
      type="button"
      className={cls('plano-cartao nodrag nopan', r.completo && 'is-completo')}
      style={{ ...LINHAS_DO_RESUMO, height: alturaDoPlano(s, 'resumido') }}
      title={`${dicaDoPlano(r)}\nClique para ver o plano, ou arraste para mudar o card de lugar`}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        acoes.verPlano(s.key)
      }}
    >
      <span className="plano-cartao-topo">
        <span className="plano-topo">
          <span className="plano-etapa">{textoDaEtapa(r)}</span>
          <span className="plano-conta">{textoDasFeitas(r)}</span>
        </span>
        <BarraDoPlano resumo={r} />
      </span>
      {foco.length > 0 ? (
        <span className="plano-foco">
          {foco.map((f) => (
            <Fragment key={f.papel}>
              <span className={cls('plano-foco-rotulo', `is-${f.papel}`, f.viva && 'is-viva')}>{f.rotulo}</span>
              <span
                className={cls('plano-foco-tarefa', `is-${f.papel}`)}
                title={`${f.rotulo}: ${f.etapa ? `${f.etapa} › ` : ''}${f.tarefa.title}${f.tarefa.description ? `\n${f.tarefa.description}` : ''}`}
              >
                {f.etapa && (
                  <>
                    <span className="plano-foco-etapa">{f.etapa}</span>
                    <span className="plano-foco-sep" aria-hidden>
                      ›
                    </span>
                  </>
                )}
                <span className="plano-foco-titulo">{f.tarefa.title}</span>
              </span>
              {f.descricao && (
                <span className="plano-foco-descricao" title={f.descricao}>
                  {f.descricao}
                </span>
              )}
            </Fragment>
          ))}
        </span>
      ) : (
        <span className={cls('plano-agora', `is-${agora.tipo}`)}>
          {agora.tipo === 'pronto' ? <Check className="plano-check" weight="bold" aria-hidden /> : <span className="ponto" aria-hidden />}
          <span className="truncate">{agora.texto}</span>
        </span>
      )}
    </button>
  )
}

/** O ícone de uma tarefa ou de uma etapa: concluída, em andamento ou por fazer. */
export function MarcaDaTarefa({ estado }: { estado: TaskStatus }) {
  if (estado === 'done') return <CheckCircle className="tarefa-marca is-done" weight="fill" aria-label="Concluída" />
  return (
    <span className={cls('tarefa-marca', `is-${estado}`)} aria-label={estado === 'running' ? 'Em andamento' : 'Por fazer'}>
      <span />
    </span>
  )
}

/**
 * As etapas do plano, cada uma com as tarefas e os horários: no painel, no documento e no card do mapa.
 * No card (`noCartao`), cada tarefa é uma linha só: o título comprido termina em "…" e aparece inteiro na dica.
 */
export function EtapasDoPlano({ resumo: r, agora, noCartao = false }: { resumo: ResumoDoPlano; agora: number; noCartao?: boolean }) {
  return (
    <ol className="plano-etapas">
      {r.etapas.map((e, i) => {
        const tempo = tempoDaEtapa(e)
        return (
          <li key={i} className={cls('plano-etapa-item', r.indiceAtual === i && 'is-atual')}>
            <div className="plano-etapa-cabeca" title={noCartao ? e.rotulo : undefined}>
              <MarcaDaTarefa estado={e.estado} />
              <span className="plano-etapa-nome">{e.rotulo}</span>
              <span className="plano-etapa-conta">
                {e.feitas} de {e.total}
              </span>
            </div>
            {tempo && <p className="plano-etapa-tempo">{tempo}</p>}
            <ul className="plano-tarefas">
              {e.etapa.tasks.map((t) => (
                <li
                  key={t.id}
                  className={cls('plano-tarefa', `is-${t.status}`)}
                  title={noCartao ? [t.title, t.description].filter(Boolean).join('\n\n') : t.description}
                >
                  <MarcaDaTarefa estado={t.status} />
                  <span className="plano-tarefa-titulo">{t.title}</span>
                  <span className="plano-tarefa-tempo">{tempoDaTarefa(t, agora)}</span>
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}

/** As medidas das linhas do plano completo, para o CSS: as mesmas que o layout soma (PLANO_COMPLETO). */
const LINHAS_DO_PLANO = {
  '--plano-topo': `${PLANO_COMPLETO.topo}px`,
  '--plano-etapa': `${PLANO_COMPLETO.etapa}px`,
  '--plano-tempo': `${PLANO_COMPLETO.tempo}px`,
  '--plano-tarefa': `${PLANO_COMPLETO.tarefa}px`,
  '--plano-respiro': `${PLANO_COMPLETO.respiro}px`,
} as CSSProperties

/**
 * O plano completo no card (nos Ajustes): a barra e a conta em cima e, embaixo, cada etapa com as tarefas
 * e os horários, como no painel. A altura vem do layout (alturaDoPlano), e a árvore começa logo embaixo.
 */
function PlanoCompletoNoCartao({ sessao: s, plano }: { sessao: SessionView; plano: PlanView }) {
  const now = useContext(NowContext)
  const r = resumirPlano(plano)
  return (
    <section className="plano-completo" style={{ ...LINHAS_DO_PLANO, height: alturaDoPlano(s, 'completo') }} aria-label="Plano">
      <div className="plano-completo-topo" title={dicaDoPlano(r)}>
        <BarraDoPlano resumo={r} />
        <span className="plano-conta">{textoDasFeitas(r)}</span>
      </div>
      <EtapasDoPlano resumo={r} agora={now} noCartao />
    </section>
  )
}

/** O que o agente principal da sessão está fazendo (ou esperando). */
export function agoraDaSessao(s: SessionView): string {
  if (s.status === 'waiting') return `Esperando ${waitingReason(s.waitingFor)}`
  if (s.status === 'shell') return ESPERANDO_SHELL
  return s.activity ?? (s.status === 'ended' ? 'Encerrada' : 'Sem atividade ainda')
}

export function textoDosSubagentes(c: Counts): string {
  const partes: string[] = []
  if (c.running) partes.push(plural(c.running, 'rodando', 'rodando'))
  if (c.done) partes.push(plural(c.done, 'concluído', 'concluídos'))
  if (c.interrupted) partes.push(plural(c.interrupted, 'interrompido', 'interrompidos'))
  return partes.length ? `Subagentes: ${partes.join(' · ')}` : 'Sem subagentes'
}

/** Arrastar um agente (ou o "+N") leva o card inteiro; o clique continua abrindo o agente. */
function useArrastarCard(chave: string): (e: ReactPointerEvent) => void {
  const acoes = useAcoes()
  return (e) => {
    if (e.button === 0) acoes.arrastarCard(chave, e)
  }
}

const MainNode = memo(function MainNode({ data }: NodeProps<MainFlowNode>) {
  const now = useContext(NowContext)
  const s = data.session
  const agora = agoraDaSessao(s)
  const arrastar = useArrastarCard(s.key)
  return (
    <div className={cls('agente', 'agente-principal nopan', `is-${s.status}`, data.selected && 'is-selected')} onPointerDown={arrastar}>
      <div className="agente-topo">
        <span className="ponto" aria-hidden />
        <span className="agente-tipo">Agente principal</span>
        {s.model && <span className="agente-lado">{modelLabel(s.model)}</span>}
      </div>
      <div className={cls('agente-agora', s.status === 'waiting' && 'is-forte')} title={agora}>
        {agora}
      </div>
      <div className="agente-pe">
        <span>{textoDosSubagentes(data.counts)}</span>
        {s.activityAt && s.status !== 'waiting' && s.status !== 'shell' && <span className="ml-auto">{relTime(s.activityAt, now)}</span>}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
}, soOData)

const AgentNode = memo(function AgentNode({ data }: NodeProps<AgentFlowNode>) {
  const now = useContext(NowContext)
  const a = data.agent
  const rodando = a.status === 'running'
  const tempo = a.startedAt ? (rodando ? now : a.updatedAt) - a.startedAt : undefined
  const arrastar = useArrastarCard(data.sessionKey)
  return (
    <div className={cls('agente nopan', `is-${a.status}`, data.selected && 'is-selected')} onPointerDown={arrastar}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="agente-topo">
        <span className="ponto" aria-hidden />
        <span className="agente-tipo">{a.name ?? a.agentType}</span>
        <span className="agente-lado">{duration(tempo)}</span>
      </div>
      <div className="agente-desc" title={a.description}>
        {a.description}
      </div>
      <div className="agente-agora" title={a.activity}>
        {rodando ? (a.activity ?? 'Começando…') : `${AGENT_STATUS[a.status]} ${relTime(a.updatedAt, now)}`}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
}, soOData)

const MoreNode = memo(function MoreNode({ data }: NodeProps<MoreFlowNode>) {
  const { hidden, expanded } = data
  const arrastar = useArrastarCard(data.sessionKey)
  const n = hidden.done + hidden.interrupted
  let rotulo: string
  if (expanded) rotulo = `Recolher ${plural(n, 'subagente antigo', 'subagentes antigos')}`
  else {
    const partes: string[] = []
    if (hidden.done) partes.push(plural(hidden.done, 'concluído', 'concluídos'))
    if (hidden.interrupted) partes.push(plural(hidden.interrupted, 'interrompido', 'interrompidos'))
    rotulo = `+ ${partes.join(' · ')}`
  }
  return (
    <div className="mais nopan" role="button" onPointerDown={arrastar}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span>{rotulo}</span>
      <span className="mais-acao">{expanded ? 'recolher' : 'mostrar'}</span>
    </div>
  )
}, soOData)

export function Contagem({ contagem }: { contagem: StatusCounts }) {
  const itens = ORDEM_DOS_ESTADOS.filter((s) => contagem[s] > 0)
  if (itens.length === 0) return null
  return (
    <span className="flex items-center gap-3 text-[13px] text-neutro-700">
      {itens.map((s) => (
        <span key={s} className={cls('inline-flex items-center gap-1.5', `is-${s}`)} title={SESSION_STATUS[s]}>
          <span className="ponto" aria-hidden />
          {contagem[s]}
        </span>
      ))}
    </span>
  )
}

/** O cabeçalho de um grupo (ou do "sem grupo"): o nome, as contagens e as ações. No mapa e na lista. */
export function CabecalhoDoGrupo({
  grupo: g,
  cor,
  total,
  contagem,
  editando,
  primeiro,
  ultimo,
  recolhido,
  aoRecolher,
  setas = true,
  aoArrastar,
}: {
  grupo: Grupo | null
  /** A cor do quadro (a do grupo ou a do "sem grupo"), para o botão de cor. */
  cor: string | null
  total: number
  contagem: StatusCounts
  editando: boolean
  primeiro: boolean
  ultimo: boolean
  recolhido: boolean
  /** Sem ele, não há o botão de recolher. */
  aoRecolher?: () => void
  /** As setas de subir e descer (no mapa, somem quando os grupos estão arrumados à mão). */
  setas?: boolean
  /** Sem ele, o cabeçalho não arrasta o grupo (na lista). */
  aoArrastar?: (e: ReactPointerEvent) => void
}) {
  const acoes = useAcoes()
  const [confirmando, setConfirmando] = useState(false)
  return (
    <header
      className="faixa-cabeca nopan"
      title={aoArrastar ? 'Arraste para mudar o grupo de lugar' : undefined}
      onPointerDown={
        aoArrastar &&
        ((e) => {
          // Os botões, o campo do nome e os links são de clicar; o resto do cabeçalho arrasta o grupo.
          if (e.button !== 0) return
          if (e.target instanceof Element && e.target.closest('button, input, textarea, select, a, [contenteditable="true"]')) return
          aoArrastar(e)
        })
      }
    >
      {aoRecolher && (
        <button
          type="button"
          className="btn btn-icone nodrag"
          onClick={aoRecolher}
          aria-expanded={!recolhido}
          aria-label={recolhido ? 'Mostrar as sessões do grupo' : 'Recolher o grupo'}
          title={recolhido ? 'Mostrar as sessões' : 'Recolher'}
        >
          {recolhido ? <CaretRight /> : <CaretDown />}
        </button>
      )}
      <BotaoDeCor
        cor={cor}
        rotulo={g ? `Cor do grupo ${g.nome}` : 'Cor do Sem grupo'}
        aoClicar={(botao, peloTeclado) => acoes.escolherCor(g ? { tipo: 'grupo', id: g.id } : { tipo: 'sem-grupo' }, botao, peloTeclado)}
      />
      <h3 className="faixa-nome min-w-0">
        {g ? (
          <TextoEditavel
            className="block truncate"
            valor={g.nome}
            editando={editando}
            aoComecar={() => acoes.editarGrupo(g.id)}
            aoTerminar={(novo) => {
              acoes.editarGrupo(null)
              if (novo !== null) acoes.renomearGrupo(g.id, novo)
            }}
          />
        ) : (
          'Sem grupo'
        )}
      </h3>
      <span className="faixa-total">{plural(total, 'sessão', 'sessões')}</span>
      <Contagem contagem={contagem} />
      {g && (
        <div className="faixa-acoes nodrag">
          {confirmando ? (
            <>
              <span className="text-[13px] mr-1">Apagar o grupo? As sessões ficam sem grupo.</span>
              <button type="button" className="btn btn-pequeno btn-secundario btn-perigo" onClick={() => acoes.apagarGrupo(g.id)}>
                <Check /> Apagar
              </button>
              <button type="button" className="btn btn-icone" onClick={() => setConfirmando(false)} aria-label="Não apagar">
                <X />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-icone" onClick={() => acoes.editarGrupo(g.id)} aria-label="Renomear o grupo" title="Renomear">
                <PencilSimple />
              </button>
              {setas && (
                <>
                  <button
                    type="button"
                    className="btn btn-icone"
                    disabled={primeiro}
                    onClick={() => acoes.moverGrupo(g.id, -1)}
                    aria-label="Subir o grupo"
                    title="Subir"
                  >
                    <CaretUp />
                  </button>
                  <button
                    type="button"
                    className="btn btn-icone"
                    disabled={ultimo}
                    onClick={() => acoes.moverGrupo(g.id, 1)}
                    aria-label="Descer o grupo"
                    title="Descer"
                  >
                    <CaretDown />
                  </button>
                </>
              )}
              <button type="button" className="btn btn-icone" onClick={() => setConfirmando(true)} aria-label="Apagar o grupo" title="Apagar">
                <Trash />
              </button>
            </>
          )}
        </div>
      )}
    </header>
  )
}

const LaneNode = memo(function LaneNode({ data }: NodeProps<LaneFlowNode>) {
  const acoes = useAcoes()
  const g = data.grupo
  return (
    <div
      className={cls('faixa', !g && 'is-sem-grupo', data.cor && 'tem-cor', data.alvo && 'is-alvo')}
      style={data.cor ? ({ '--cor-grupo': data.cor } as CSSProperties) : undefined}
    >
      <CabecalhoDoGrupo
        grupo={g}
        cor={data.cor}
        total={data.total}
        contagem={data.contagem}
        editando={data.editando}
        primeiro={data.primeiro}
        ultimo={data.ultimo}
        recolhido={g?.recolhido === true}
        aoRecolher={g ? () => acoes.recolherGrupo(g.id) : undefined}
        setas={!data.livre}
        aoArrastar={(e) => acoes.arrastarGrupo(g?.id ?? SEM_GRUPO, e)}
      />
      {!g?.recolhido && data.total === 0 && (
        <div className="faixa-vazia">{g ? 'Arraste sessões para cá' : 'Arraste para cá para tirar uma sessão do grupo'}</div>
      )}
    </div>
  )
}, soOData)

export const nodeTypes: NodeTypes = {
  session: SessionNode,
  main: MainNode,
  agent: AgentNode,
  more: MoreNode,
  lane: LaneNode,
}
