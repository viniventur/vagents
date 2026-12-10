import { CopySimple, DotsThree, PencilSimple, X } from '@phosphor-icons/react'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { AgentView, SessionView } from '../shared/model.ts'
import { NowContext } from './hooks.ts'
import { countAgents, type Selection } from './layout.ts'
import { copiarTexto } from './lib/copiar.ts'
import { corDaSessao, grupoDaSessao, nomeDaSessao, regraDaPasta, type Organizacao } from './lib/organizacao.ts'
import { Menu, type LugarDoMenu } from './Menu.tsx'
import { BotaoDeCor, Selo, TextoEditavel, type Acoes } from './nodes.tsx'
import { PlanoDoPainel } from './Plano.tsx'
import { itensDeSaida, type PedidoDeSaida } from './Saida.tsx'
import { AGENT_STATUS, DEPOIS_DO_SHELL, ESPERANDO_SHELL, clock, duration, modelLabel, plural, relTime, resumeCommand, waitingReason } from './text.ts'

const NOVO_GRUPO = '__novo__'
const SEM_GRUPO = ''

export interface AcoesDoPainel {
  renomearSessao: (chave: string, nome: string) => void
  moverSessao: (chave: string, grupo: string | null) => void
  criarGrupoCom: (sessao: SessionView) => void
  definirRegra: (pasta: string, grupo: string | null) => void
  escolherCor: Acoes['escolherCor']
  definirCorDaSessao: (chave: string, cor: string | null) => void
  /** O "Salvar como" e o "Imprimir" dos três pontinhos (só a sessão do painel). */
  salvarOuImprimir: (pedido: PedidoDeSaida) => void
}

interface Props {
  selecao: Selection
  /** O plano das sessões está ligado nos Ajustes. */
  mostrarPlano: boolean
  /** A sessão cuja barra do plano você clicou: o painel rola até o plano dela e avisa (aoMostrarPlano). */
  planoPedido: string | null
  aoMostrarPlano: () => void
  org: Organizacao
  acoes: AcoesDoPainel
  aoFechar: () => void
  aoEscolherSessao: (sessao: SessionView) => void
}

/** O painel lateral com tudo de uma sessão ou de um subagente. */
export function Details({ selecao, mostrarPlano, planoPedido, aoMostrarPlano, org, acoes, aoFechar, aoEscolherSessao }: Props) {
  return (
    <aside className="detalhes" aria-label="Detalhes">
      <div className="detalhes-acoes">
        {!selecao.agent && <MaisDaSessao chave={selecao.session.key} acoes={acoes} />}
        <button type="button" className="btn btn-icone" onClick={aoFechar} aria-label="Fechar" title="Fechar">
          <X />
        </button>
      </div>
      {selecao.agent ? (
        <DetalhesDoAgente agente={selecao.agent} sessao={selecao.session} org={org} aoEscolherSessao={aoEscolherSessao} />
      ) : (
        <DetalhesDaSessao
          sessao={selecao.session}
          org={org}
          acoes={acoes}
          mostrarPlano={mostrarPlano}
          planoPedido={planoPedido === selecao.session.key}
          aoMostrarPlano={aoMostrarPlano}
        />
      )}
    </aside>
  )
}

/** Os três pontinhos do painel: salvar ou imprimir só esta sessão. */
function MaisDaSessao({ chave, acoes }: { chave: string; acoes: AcoesDoPainel }) {
  const [menu, setMenu] = useState<{ lugar: LugarDoMenu; botao: HTMLElement; peloTeclado: boolean } | null>(null)
  return (
    <>
      <button
        type="button"
        className="btn btn-icone"
        aria-label="Mais opções desta sessão"
        title="Salvar ou imprimir esta sessão"
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={(e) => {
          const botao = e.currentTarget
          setMenu((aberto) =>
            aberto ? null : { lugar: { tipo: 'botao', rect: botao.getBoundingClientRect() }, botao, peloTeclado: e.detail === 0 },
          )
        }}
      >
        <DotsThree weight="bold" />
      </button>
      {menu && (
        <Menu
          rotulo="Esta sessão"
          lugar={menu.lugar}
          gatilho={menu.botao}
          peloTeclado={menu.peloTeclado}
          itens={[{ tipo: 'titulo', rotulo: 'Esta sessão' }, ...itensDeSaida(acoes.salvarOuImprimir, chave)]}
          aoFechar={() => setMenu(null)}
        />
      )}
    </>
  )
}

function DetalhesDaSessao({
  sessao: s,
  org,
  acoes,
  mostrarPlano,
  planoPedido,
  aoMostrarPlano,
}: {
  sessao: SessionView
  org: Organizacao
  acoes: AcoesDoPainel
  mostrarPlano: boolean
  planoPedido: boolean
  aoMostrarPlano: () => void
}) {
  const now = useContext(NowContext)
  const [editando, setEditando] = useState(false)
  const plano = useRef<HTMLElement>(null)
  // Você clicou na barra do plano: rola até ele e o acende (de novo, a cada clique).
  useEffect(() => {
    if (!planoPedido) return
    const el = plano.current
    if (el) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
      el.classList.remove('is-destaque')
      void el.offsetWidth
      el.classList.add('is-destaque')
    }
    aoMostrarPlano()
  }, [planoPedido, aoMostrarPlano])
  const contagem = countAgents(s.agents)
  const desde = s.statusSince ?? (s.status === 'ended' ? s.updatedAt : undefined)
  const nome = nomeDaSessao(org, s)
  const grupo = grupoDaSessao(org, s)
  const regra = regraDaPasta(org, s.cwd)
  const regraAqui = grupo !== null && regra?.grupo === grupo
  const cor = corDaSessao(org, s.key)

  return (
    <>
      <div className="flex items-center gap-2.5 text-[13px]">
        <Selo status={s.status} />
        {desde && <span className="text-neutro-600">{relTime(desde, now)}</span>}
      </div>
      <div className="flex items-start gap-1">
        <h2 className="detalhes-titulo min-w-0 flex-1">
          <TextoEditavel
            valor={nome}
            editando={editando}
            aoComecar={() => setEditando(true)}
            aoTerminar={(novo) => {
              setEditando(false)
              if (novo !== null && novo.trim() !== nome) acoes.renomearSessao(s.key, novo.trim() === s.title ? '' : novo)
            }}
          />
        </h2>
        {!editando && (
          <button type="button" className="btn btn-icone shrink-0" onClick={() => setEditando(true)} aria-label="Renomear a sessão" title="Renomear">
            <PencilSimple />
          </button>
        )}
      </div>
      {nome !== s.title && <p className="-mt-2.5 text-[13px] text-neutro-600">Título do Claude: {s.title}</p>}
      {s.status === 'waiting' && (
        <p className="detalhes-alerta">Esperando {waitingReason(s.waitingFor)}. Responda no terminal dessa sessão.</p>
      )}
      {s.status === 'shell' && (
        <p className="detalhes-alerta is-shell">
          {ESPERANDO_SHELL}. {DEPOIS_DO_SHELL}
        </p>
      )}

      <Secao titulo="Grupo">
        <select
          className="campo"
          value={grupo ?? SEM_GRUPO}
          onChange={(e) => {
            const v = e.target.value
            if (v === NOVO_GRUPO) acoes.criarGrupoCom(s)
            else acoes.moverSessao(s.key, v === SEM_GRUPO ? null : v)
          }}
        >
          <option value={SEM_GRUPO}>Sem grupo</option>
          {org.grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
          <option value={NOVO_GRUPO}>Novo grupo…</option>
        </select>
        {s.cwd && (
          <label className="checar mt-2.5 text-[13.5px]">
            <input
              type="checkbox"
              disabled={grupo === null}
              checked={regraAqui}
              onChange={(e) => acoes.definirRegra(regraAqui && regra ? regra.pasta : s.cwd, e.target.checked ? grupo : null)}
            />
            <span>
              Sempre pôr neste grupo as sessões abertas em <span className="codigo">{regraAqui && regra ? regra.pasta : s.cwd}</span>
            </span>
          </label>
        )}
      </Secao>

      <Secao titulo="Cor do card">
        <div className="flex items-center gap-2.5 text-[13.5px]">
          <BotaoDeCor
            cor={cor}
            rotulo="Cor do card"
            className="cor-botao-grande"
            aoClicar={(botao, peloTeclado) => acoes.escolherCor({ tipo: 'sessao', chave: s.key }, botao, peloTeclado)}
          />
          {cor ? <span className="codigo">{cor}</span> : <span className="text-neutro-600">A de sempre</span>}
          {cor && (
            <button type="button" className="btn btn-fantasma btn-pequeno ml-auto" onClick={() => acoes.definirCorDaSessao(s.key, null)}>
              Usar o padrão
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[12.5px] text-neutro-600">A faixa no alto do card continua mostrando o estado da sessão.</p>
      </Secao>

      <Secao titulo="Seu último pedido">
        {s.lastPrompt ? <p className="detalhes-texto">{s.lastPrompt}</p> : <p className="text-neutro-600">Nenhum registrado.</p>}
      </Secao>
      {mostrarPlano && s.plan && <PlanoDoPainel ref={plano} sessao={s} plano={s.plan} />}
      <Secao titulo={s.status === 'running' || s.status === 'waiting' ? 'Agora' : 'Último passo'}>
        <p className="detalhes-texto">{s.activity ?? '—'}</p>
        {s.activityAt && <p className="text-[12.5px] text-neutro-600">{relTime(s.activityAt, now)}</p>}
      </Secao>

      <dl className="detalhes-grade">
        <Linha rotulo="Pasta">{s.cwd || '—'}</Linha>
        {s.gitBranch && <Linha rotulo="Branch">{s.gitBranch}</Linha>}
        {s.model && <Linha rotulo="Modelo">{modelLabel(s.model)}</Linha>}
        {s.permissionMode && <Linha rotulo="Permissões">{s.permissionMode}</Linha>}
        {s.startedAt && <Linha rotulo="Aberta em">{clock(s.startedAt)}</Linha>}
        {s.pid && <Linha rotulo="Processo">{s.pid}</Linha>}
        <Linha rotulo="Subagentes">
          {s.agents.length === 0
            ? 'nenhum'
            : [
                contagem.running && plural(contagem.running, 'rodando', 'rodando'),
                contagem.done && plural(contagem.done, 'concluído', 'concluídos'),
                contagem.interrupted && plural(contagem.interrupted, 'interrompido', 'interrompidos'),
              ]
                .filter(Boolean)
                .join(' · ')}
        </Linha>
        <Linha rotulo="Sessão">
          <span className="codigo">{s.sessionId}</span>
        </Linha>
        <Linha rotulo="Conta">
          {s.account} <span className="text-neutro-600">({s.configDir})</span>
        </Linha>
      </dl>

      {s.status === 'ended' ? (
        <Copiar texto={resumeCommand(s)} rotulo="Copiar o comando para retomar" />
      ) : (
        <p className="text-[13px] text-neutro-600">Aberta num terminal{s.pid ? ` (processo ${s.pid})` : ''}: é lá que ela continua.</p>
      )}
    </>
  )
}

function DetalhesDoAgente({
  agente: a,
  sessao,
  org,
  aoEscolherSessao,
}: {
  agente: AgentView
  sessao: SessionView
  org: Organizacao
  aoEscolherSessao: (sessao: SessionView) => void
}) {
  const now = useContext(NowContext)
  const rodando = a.status === 'running'
  const tempo = a.startedAt ? (rodando ? now : a.updatedAt) - a.startedAt : undefined
  const pai = a.parentId ? sessao.agents.find((x) => x.id === a.parentId) : undefined
  return (
    <>
      <div className="flex items-center gap-2.5 text-[13px]">
        <span className={`selo is-${a.status}`}>
          <span className="ponto ponto-vivo" aria-hidden />
          {AGENT_STATUS[a.status]}
        </span>
        {tempo !== undefined && <span className="text-neutro-600">{duration(tempo)}</span>}
      </div>
      <h2 className="detalhes-titulo">{a.description}</h2>

      <Secao titulo={rodando ? 'Agora' : 'Último passo'}>
        <p className="detalhes-texto">{a.activity ?? '—'}</p>
      </Secao>

      <dl className="detalhes-grade">
        <Linha rotulo="Tipo">{a.agentType}</Linha>
        {a.name && <Linha rotulo="Nome">{a.name}</Linha>}
        {a.model && <Linha rotulo="Modelo">{modelLabel(a.model)}</Linha>}
        {a.startedAt && <Linha rotulo="Começou">{clock(a.startedAt)}</Linha>}
        <Linha rotulo={rodando ? 'Última escrita' : 'Terminou'}>{relTime(a.updatedAt, now)}</Linha>
        <Linha rotulo="Criado por">{pai ? pai.description : 'Agente principal'}</Linha>
        <Linha rotulo="Id">
          <span className="codigo">{a.id}</span>
        </Linha>
      </dl>

      <button type="button" className="btn btn-fantasma self-start" onClick={() => aoEscolherSessao(sessao)}>
        Sessão: {nomeDaSessao(org, sessao)}
      </button>
    </>
  )
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="detalhes-secao">
      <h6>{titulo}</h6>
      {children}
    </section>
  )
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <>
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </>
  )
}

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="btn btn-secundario btn-pequeno self-start"
        onClick={() =>
          void copiarTexto(texto).then(() => {
            setCopiado(true)
            setTimeout(() => setCopiado(false), 1600)
          })
        }
      >
        <CopySimple /> {copiado ? 'Copiado' : rotulo}
      </button>
      <code className="copiar-texto">{texto}</code>
    </div>
  )
}
