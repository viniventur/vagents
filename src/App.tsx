import {
  ArrowClockwise,
  ArrowsInLineVertical,
  ArrowsOutLineVertical,
  Cards,
  Copy,
  CornersOut,
  Desktop,
  DownloadSimple,
  GearSix,
  MagicWand,
  Moon,
  Plus,
  Rows,
  SquareSplitHorizontal,
  SquareSplitVertical,
  Sun,
  TreeStructure,
  TreeView,
  X,
} from '@phosphor-icons/react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Node,
  type Viewport,
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { SessionStatus, SessionView } from '../shared/model.ts'
import { Details, type AcoesDoPainel } from './Details.tsx'
import { edgeTypes } from './FlowEdge.tsx'
import {
  NowContext,
  useDobrasDaLista,
  useNovaVersao,
  useOrganizacao,
  usePreferencias,
  useRetrato,
  useStoredChoice,
  useStoredFlag,
  useStoredNumber,
  useTemaAplicado,
  useTicker,
} from './hooks.ts'
import {
  SEM_GRUPO,
  areaNoPonto,
  buildGraph,
  deslocarGrupo,
  deslocarSessao,
  encaixarGrupo,
  laneNodeId,
  lugarLivre,
  soltarGrupo,
  marcarAlvo,
  sessionNodeId,
  type FlowNode,
  type Graph,
  type MoreNodeData,
} from './layout.ts'
import { api, dentroDoApp, type HookNaConta, type PosicaoDaPergunta, type Preferencias, type Tema, type TipoDeAviso } from './lib/api.ts'
import { copiarTexto } from './lib/copiar.ts'
import { TUDO_ABERTO, TUDO_FECHADO, abrirDobras, acaoDoTudo, alternarDobra, montarLista, type Lista } from './lib/lista.ts'
import { escalaDaPinca, zoomNoPonto } from './lib/pinca.ts'
import { FORMAS_DO_PLANO, type FormaDoPlano, type ModoDoPlano } from './lib/plano.ts'
import { MAIOR_ARQUIVO, PROPRIO, TOQUES, arquivoParaWav } from './lib/toque.ts'
import {
  LUGARES_DOS_AGENTES,
  alternarLugarDosAgentes,
  alternarRecolhido,
  apagarGrupo,
  corDaSessao,
  corDoSemGrupo,
  criarGrupo,
  definirCorDaSessao,
  definirCorDoGrupo,
  definirCorDoSemGrupo,
  definirRegraDePasta,
  grupoDaSessao,
  moverGrupo,
  moverSessao,
  nomeDaSessao,
  novoIdDeGrupo,
  posicionarSessoes,
  renomearGrupo,
  renomearSessao,
  reorganizar,
  reorganizarGrupos,
  temGruposArrumados,
  temPosicoes,
  type LugarDosAgentes,
  type Organizacao,
} from './lib/organizacao.ts'
import { ContasDoClaude } from './ContasDoClaude.tsx'
import { Credito } from './Credito.tsx'
import { VistaEmLista, type Destaque } from './Lista.tsx'
import { Marca } from './Marca.tsx'
import { Menu, type ItemDoMenu } from './Menu.tsx'
import { AcoesContext, nodeTypes, type Acoes, type AlvoDaCor } from './nodes.tsx'
import { itensDeSaida, useSaida } from './Saida.tsx'
import { SeletorDeCor, type Ancora } from './SeletorDeCor.tsx'
import { ORDEM_DOS_ESTADOS, SESSION_STATUS } from './text.ts'

const HORA = 3_600_000
const JANELAS_DAS_ENCERRADAS = [
  { valor: 0, rotulo: 'não mostrar' },
  { valor: 1 * HORA, rotulo: 'da última hora' },
  { valor: 3 * HORA, rotulo: 'das últimas 3 h' },
  { valor: 24 * HORA, rotulo: 'das últimas 24 h' },
]
/**
 * O enquadramento inicial, num objeto fixo: o React Flow copia esta prop para o estado dele sempre que ela
 * muda, e um objeto novo a cada render apagava as opções de um fitView pedido (enquadrar uma sessão)
 * antes de ele rodar, no quadro seguinte.
 */
const ENQUADRAMENTO = { padding: 0.06 }
/** Os limites do zoom do mapa (o React Flow e a pinça). */
const ZOOM_MIN = 0.05
const ZOOM_MAX = 1.75
/** O alvo "criar um grupo novo" do arraste (a área que aparece na barra). */
const NOVO_GRUPO = '__novo-grupo__'
/** A distância (em pixels da tela) em que o grupo arrastado gruda na linha de um vizinho. */
const ENCAIXE_PX = 12
type Vista = 'mapa' | 'lista'
const VISTAS: readonly Vista[] = ['mapa', 'lista']
const TEMAS: { tema: Tema; rotulo: string; icone: ReactNode }[] = [
  { tema: 'claro', rotulo: 'Claro', icone: <Sun /> },
  { tema: 'escuro', rotulo: 'Escuro', icone: <Moon /> },
  { tema: 'sistema', rotulo: 'Como o Windows', icone: <Desktop /> },
]
/** Como o card do mapa mostra o plano, nos Ajustes. */
const FORMAS_NO_MAPA: { forma: FormaDoPlano; rotulo: string; dica: string }[] = [
  { forma: 'resumido', rotulo: 'Resumido', dica: 'A etapa de agora, a barra das tarefas e o que está em andamento' },
  { forma: 'completo', rotulo: 'Completo', dica: 'Todas as etapas e as tarefas, com os horários, como no painel' },
]
/** Onde ficam os agentes no card do mapa, nos Ajustes (o padrão; o botão do card muda só aquele card). */
const LUGARES_NO_MAPA: { lugar: LugarDosAgentes; rotulo: string; dica: string; icone: ReactNode }[] = [
  { lugar: 'embaixo', rotulo: 'Embaixo', dica: 'Embaixo do cabeçalho e do plano', icone: <SquareSplitVertical /> },
  { lugar: 'direita', rotulo: 'À direita', dica: 'Ao lado do cabeçalho e do plano: o card fica mais largo e mais baixo', icone: <SquareSplitHorizontal /> },
]

export function App() {
  return (
    <ReactFlowProvider>
      <Tela />
    </ReactFlowProvider>
  )
}

interface Arrastando {
  chave: string
  nome: string
  projeto: string
  x: number
  y: number
  /** No mapa o próprio card anda com o ponteiro; na lista, um fantasma. */
  noMapa: boolean
}

/** O canto do card arrastado no mapa, em coordenadas do canvas. */
interface CardArrastado {
  chave: string
  x: number
  y: number
}

/** O canto da faixa do grupo arrastado no mapa (o id, ou SEM_GRUPO), em coordenadas do canvas. */
interface GrupoArrastado {
  id: string
  x: number
  y: number
}

/** O seletor de cor aberto: para quem, junto de que botão e se veio do teclado. */
interface SeletorAberto {
  alvo: AlvoDaCor
  ancora: Ancora
  botao: HTMLElement
  peloTeclado: boolean
}

const mesmoAlvo = (a: AlvoDaCor, b: AlvoDaCor) =>
  a.tipo === 'grupo'
    ? b.tipo === 'grupo' && a.id === b.id
    : a.tipo === 'sessao'
      ? b.tipo === 'sessao' && a.chave === b.chave
      : b.tipo === 'sem-grupo'

function Tela() {
  const { retrato, noApp } = useRetrato()
  const [org, mudarOrg] = useOrganizacao()
  const [prefs, definirPrefs] = usePreferencias()
  const [versaoNova, dispensarVersao] = useNovaVersao(prefs.procurarVersao)
  const temaAplicado = useTemaAplicado(prefs.tema)
  const now = useTicker(1000)
  const [vista, setVista] = useStoredChoice<Vista>('vagents:vista', VISTAS, 'mapa')
  const [dobras, mudarDobras] = useDobrasDaLista()
  const [expandidos, setExpandidos] = useState<ReadonlySet<string>>(() => new Set())
  const [janelaEncerradas, setJanelaEncerradas] = useStoredNumber('vagents:encerradas', 3 * HORA)
  // O plano das sessões (nos Ajustes): ligado por padrão e, no mapa, resumido ou completo.
  const [mostrarPlano, setMostrarPlano] = useStoredFlag('vagents:plano', true)
  const [formaDoPlano, setFormaDoPlano] = useStoredChoice<FormaDoPlano>('vagents:plano-forma', FORMAS_DO_PLANO, 'resumido')
  const modoDoPlano: ModoDoPlano = mostrarPlano ? formaDoPlano : 'oculto'
  // Onde ficam os agentes nos cards (nos Ajustes): o padrão, que o botão de cada card troca só para ele.
  const [lugarDosAgentes, setLugarDosAgentes] = useStoredChoice<LugarDosAgentes>('vagents:agentes', LUGARES_DOS_AGENTES, 'embaixo')
  const [selecionado, setSelecionado] = useState<string | null>(null)
  /** A sessão cuja barra do plano você clicou: o painel rola até o plano, acende e limpa o pedido. */
  const [planoPedido, setPlanoPedido] = useState<string | null>(null)
  const [editandoGrupo, setEditandoGrupo] = useState<string | null>(null)
  const [arrastando, setArrastando] = useState<Arrastando | null>(null)
  const [alvo, setAlvo] = useState<string | null>(null)
  const [cardArrastado, setCardArrastado] = useState<CardArrastado | null>(null)
  const [grupoArrastado, setGrupoArrastado] = useState<GrupoArrastado | null>(null)
  /** O menu do Reorganizar: junto de que botão e se veio do teclado. */
  const [menuReorganizar, setMenuReorganizar] = useState<{ rect: DOMRect; botao: HTMLElement; peloTeclado: boolean } | null>(null)
  const [acompanhar, setAcompanhar] = useState(true)
  const [enquadrarSessao, setEnquadrarSessao] = useState<string | null>(null)
  const [destaque, setDestaque] = useState<Destaque | null>(null)
  const [seletor, setSeletor] = useState<SeletorAberto | null>(null)
  const [ajustes, setAjustes] = useState(false)
  const [contasAbertas, setContasAbertas] = useState(false)
  /** O menu do botão direito: onde abriu e o texto selecionado (para o "Copiar"). */
  const [menuDaJanela, setMenuDaJanela] = useState<{ x: number; y: number; selecao: string } | null>(null)
  const inicioDoMovimento = useRef<Viewport | null>(null)
  const fantasma = useRef<HTMLDivElement>(null)
  const ultimoArraste = useRef(0)
  /** O clique que vai abrir o painel (clicarParaSelecionar), enquanto espera para ver se vem o duplo clique. */
  const selecaoPendente = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const rf = useReactFlow()

  const noMapa = vista === 'mapa'
  const graphBase = useMemo<Graph | null>(
    () =>
      retrato && noMapa
        ? buildGraph(retrato, {
            expanded: expandidos,
            endedWindowMs: janelaEncerradas,
            selectedId: selecionado,
            organizacao: org,
            editandoGrupo,
            plano: modoDoPlano,
            agentes: lugarDosAgentes,
          })
        : null,
    [retrato, noMapa, expandidos, janelaEncerradas, selecionado, org, editandoGrupo, modoDoPlano, lugarDosAgentes],
  )
  // Durante o arraste, só o grupo sob o ponteiro acende e só o card arrastado muda de lugar: o resto do
  // desenho são os mesmos objetos, e o React Flow não redesenha o que não mudou.
  const graphComAlvo = useMemo(() => graphBase && marcarAlvo(graphBase, alvo), [graphBase, alvo])
  const graph = useMemo(() => {
    if (!graphComAlvo) return graphComAlvo
    if (cardArrastado) return deslocarSessao(graphComAlvo, cardArrastado.chave, cardArrastado.x, cardArrastado.y)
    if (grupoArrastado) return deslocarGrupo(graphComAlvo, grupoArrastado.id, grupoArrastado.x, grupoArrastado.y)
    return graphComAlvo
  }, [graphComAlvo, cardArrastado, grupoArrastado])
  const graphRef = useRef(graphBase)
  graphRef.current = graphBase
  const lista = useMemo<Lista | null>(
    () => (retrato && !noMapa ? montarLista(retrato, { endedWindowMs: janelaEncerradas, organizacao: org, abertos: expandidos }) : null),
    [retrato, noMapa, janelaEncerradas, org, expandidos],
  )
  const sessoes = useMemo(() => graph?.sessions ?? lista?.sessoes ?? [], [graph, lista])
  const selecao = selecionado ? (graph?.lookup ?? lista?.lookup)?.get(selecionado) : undefined
  const vistaRef = useRef(vista)
  vistaRef.current = vista
  const orgRef = useRef(org)
  orgRef.current = org
  const saida = useSaida({ retrato, org, endedWindowMs: janelaEncerradas, comPlano: mostrarPlano })

  // A janela nasce escondida: aparece quando a tela já tem o que mostrar.
  useEffect(() => {
    if (noApp) void api.janelaPronta().catch(() => undefined)
  }, [noApp])

  // Enquanto você não mexe no canvas, ele acompanha: entra sessão, sai sessão, tudo segue enquadrado.
  useEffect(() => {
    // Com uma sessão ou um grupo no meio do arraste, a tela não se mexe (o alvo ficaria fora do lugar).
    if (!graph || graph.nodes.length === 0 || arrastando || grupoArrastado) return
    if (enquadrarSessao) {
      setEnquadrarSessao(null)
      void rf.fitView({ nodes: [{ id: sessionNodeId(enquadrarSessao) }], padding: 0.06, duration: 400 })
      return
    }
    if (acompanhar) void rf.fitView({ padding: 0.06, duration: 300 })
  }, [acompanhar, enquadrarSessao, graph?.boundsKey, rf, arrastando === null, grupoArrastado === null])

  // Links externos (o do React Flow, por exemplo) abrem no navegador, não dentro da janela.
  useEffect(() => {
    if (!noApp) return
    const aoClicar = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="https://"]') as HTMLAnchorElement | null
      if (!link) return
      e.preventDefault()
      void api.abrirLink(link.href).catch(() => undefined)
    }
    document.addEventListener('click', aoClicar, true)
    return () => document.removeEventListener('click', aoClicar, true)
  }, [noApp])

  // O botão direito abre o menu do app, não o do navegador (o "Voltar", o "Salvar como" de página e o
  // "Mais ferramentas" dele não servem aqui). Nos campos de texto fica o do navegador, com recortar e
  // colar; no pnpm dev, o Shift + botão direito também, para o "Inspecionar".
  useEffect(() => {
    const aoAbrirMenu = (e: MouseEvent) => {
      if (import.meta.env.DEV && e.shiftKey) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      setMenuDaJanela({ x: e.clientX, y: e.clientY, selecao: window.getSelection()?.toString().trim() ?? '' })
    }
    document.addEventListener('contextmenu', aoAbrirMenu)
    return () => document.removeEventListener('contextmenu', aoAbrirMenu)
  }, [])

  // A janela nasce escondida e muda de tamanho (maximizar, arrastar a borda): no modo acompanhar, o
  // desenho se reenquadra sempre que o espaço do canvas muda.
  const canvas = useRef<HTMLElement>(null)
  const acompanharRef = useRef(acompanhar)
  acompanharRef.current = acompanhar
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let quadro = 0
    const observador = new ResizeObserver(() => {
      cancelAnimationFrame(quadro)
      quadro = requestAnimationFrame(() => {
        if (vistaRef.current === 'mapa' && acompanharRef.current && el.clientWidth > 0 && el.clientHeight > 0) void rf.fitView({ padding: 0.06 })
      })
    })
    observador.observe(el)
    // A janela nasce escondida e aparece com o foco: aí o tamanho já é o final, então reenquadra.
    const aoMostrar = () => {
      if (!document.hidden && vistaRef.current === 'mapa' && acompanharRef.current) void rf.fitView({ padding: 0.06 })
    }
    document.addEventListener('visibilitychange', aoMostrar)
    window.addEventListener('focus', aoMostrar)
    return () => {
      cancelAnimationFrame(quadro)
      observador.disconnect()
      document.removeEventListener('visibilitychange', aoMostrar)
      window.removeEventListener('focus', aoMostrar)
    }
  }, [rf])

  // A pinça do touchpad (e o Ctrl + roda) no mapa: o zoom segue os dedos, com o ponto sob o cursor parado
  // (lib/pinca.ts). Fica antes do React Flow, que no Windows faria um zoom lento demais. Sobre o
  // minimapa e os botões do canto, fica o que o React Flow já faz; fora do mapa, nada.
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const aoPincar = (e: WheelEvent) => {
      if (!e.ctrlKey || vistaRef.current !== 'mapa' || !(e.target instanceof Element)) return
      const mapa = e.target.closest('.react-flow')
      if (!mapa || e.target.closest('.react-flow__panel, .nowheel')) return
      e.preventDefault()
      e.stopPropagation()
      const caixa = mapa.getBoundingClientRect()
      const ponto = { x: e.clientX - caixa.left, y: e.clientY - caixa.top }
      void rf.setViewport(zoomNoPonto(rf.getViewport(), ponto, escalaDaPinca(e.deltaY), ZOOM_MIN, ZOOM_MAX))
      // Um zoom seu tira do modo acompanhar, como o da roda.
      setAcompanhar(false)
    }
    el.addEventListener('wheel', aoPincar, { capture: true, passive: false })
    return () => el.removeEventListener('wheel', aoPincar, true)
  }, [rf])

  // A janela deixa o WebView2 receber a pinça (o zoomHotkeysEnabled do tauri.conf.json), e junto vem o
  // zoom da página inteira no Ctrl + roda e no Ctrl + "+", "-" e "0". O zoom é só do mapa: a página não
  // aumenta nem diminui, nem com a pinça fora do mapa.
  useEffect(() => {
    const roda = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault()
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey && ['+', '-', '=', '_', '0'].includes(e.key)) e.preventDefault()
    }
    window.addEventListener('wheel', roda, { capture: true, passive: false })
    window.addEventListener('keydown', tecla, true)
    return () => {
      window.removeEventListener('wheel', roda, true)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [])

  // Quando o React Flow termina de medir os nós (ao abrir, ou quando entram nós novos), reenquadra.
  const nosMedidos = useNodesInitialized()
  useEffect(() => {
    if (nosMedidos && acompanharRef.current) void rf.fitView({ padding: 0.06 })
  }, [nosMedidos, rf])

  /** Leva às sessões: no mapa, enquadra; na lista, abre o grupo delas, rola até lá e as faz piscar. */
  const mostrar = useCallback(
    (alvos: SessionView[]) => {
      if (alvos.length === 0) return
      if (vistaRef.current === 'lista') {
        const o = orgRef.current
        if (o.grupos.length > 0) mudarDobras((d) => abrirDobras(d, alvos.map((s) => laneNodeId(grupoDaSessao(o, s) ?? SEM_GRUPO))))
        setDestaque((antes) => ({ chaves: alvos.map((s) => s.key), vez: (antes?.vez ?? 0) + 1 }))
        return
      }
      setAcompanhar(false)
      void rf.fitView({ nodes: alvos.map((s) => ({ id: sessionNodeId(s.key) })), padding: 0.15, duration: 450 })
    },
    [rf, mudarDobras],
  )

  // O clique num popup de aviso abre a sessão dele: pelo evento (janela já aberta) ou pelo pedido
  // guardado na casca (janela recriada agora).
  const [sessaoPedida, setSessaoPedida] = useState<string | null>(null)
  useEffect(() => {
    if (!noApp) return
    void api.sessaoPendente().then((chave) => chave && setSessaoPedida(chave), () => undefined)
    const parar = api.aoFocarSessao((chave) => {
      setSessaoPedida(chave)
      void api.sessaoPendente().catch(() => undefined)
    })
    return () => void parar.then((f) => f())
  }, [noApp])
  useEffect(() => {
    if (!sessaoPedida) return
    const sessao = sessoes.find((s) => s.key === sessaoPedida)
    if (!sessao) return
    setSessaoPedida(null)
    setSelecionado(sessionNodeId(sessao.key))
    mostrar([sessao])
  }, [sessaoPedida, sessoes, mostrar])

  const criarGrupoCom = useCallback(
    (sessao: SessionView | null) => {
      const id = novoIdDeGrupo()
      mudarOrg((o) => {
        const criado = criarGrupo(o, undefined, id).org
        return sessao ? moverSessao(criado, sessao.key, id) : criado
      })
      setEditandoGrupo(id)
      setAcompanhar(true)
    },
    [mudarOrg],
  )

  /** Grava onde o card caiu no mapa (veja o iniciarArraste). Só lê refs e o mudarOrg. */
  const soltarNoMapa = useCallback(
    (chave: string, daqui: string, destino: string, topo: { x: number; y: number }) => {
      const g = graphRef.current
      if (!g) return
      const origem = g.origens.get(destino)
      const mudouDeGrupo = destino !== daqui
      mudarOrg((o) => {
        const nova = mudouDeGrupo ? moverSessao(o, chave, destino === SEM_GRUPO ? null : destino) : o
        // Grupo recolhido, ou um grupo que segue o automático: o card entra no fim dele, sem lugar marcado.
        if (!origem || (mudouDeGrupo && !g.manuais.has(destino))) return nova
        const comGrupos = o.grupos.length > 0
        const relativo = (x: number, y: number) =>
          comGrupos ? { x: Math.max(0, x - origem.x), y: Math.max(0, y - origem.y) } : { x: x - origem.x, y: y - origem.y }
        const marca = destino === SEM_GRUPO ? '' : destino
        // O grupo seguia o automático: os outros cards ficam onde estão, para nada pular de lugar.
        const fixar = g.manuais.has(destino)
          ? []
          : [...g.caixas].filter(([k, c]) => c.grupo === destino && k !== chave).map(([k, c]) => ({ chave: k, ...relativo(c.x, c.y), grupo: marca }))
        return posicionarSessoes(nova, [...fixar, { chave, ...relativo(topo.x, topo.y), grupo: marca }])
      })
    },
    [mudarOrg],
  )

  /**
   * Começa a arrastar uma sessão (de qualquer lugar do card, ou pela linha na lista); só vira arraste depois
   * de 6 px (antes é clique). No mapa, o card anda com o ponteiro: solto no grupo dele, fica onde você o
   * deixou; num grupo arrumado à mão, entra onde caiu; num grupo automático, vai para o fim dele. Na lista
   * (e na área "solte aqui", nas duas), só muda de grupo.
   */
  const iniciarArraste = useCallback(
    (sessao: SessionView, nome: string, e: ReactPointerEvent) => {
      const x0 = e.clientX
      const y0 = e.clientY
      const base = vistaRef.current === 'mapa' ? graphRef.current?.caixas.get(sessao.key) : undefined
      const p0 = base ? rf.screenToFlowPosition({ x: x0, y: y0 }) : null
      const daqui = base?.grupo ?? grupoDaSessao(orgRef.current, sessao) ?? SEM_GRUPO
      let ativo = false
      /** O que está sob o ponteiro: um grupo, SEM_GRUPO, NOVO_GRUPO ou nada. */
      let sob: string | null = null
      let topo = base ? { x: base.x, y: base.y } : null
      let quadro = 0
      const mover = (ev: PointerEvent) => {
        if (!ativo) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return
          ativo = true
          // Arrastar não seleciona o texto por onde o ponteiro passa (nem o que os primeiros 6 px já pegaram).
          window.getSelection()?.removeAllRanges()
          document.documentElement.classList.add('arrastando')
          setArrastando({ chave: sessao.key, nome, projeto: sessao.project, x: ev.clientX, y: ev.clientY, noMapa: base !== undefined })
        }
        if (fantasma.current) {
          fantasma.current.style.left = `${ev.clientX}px`
          fantasma.current.style.top = `${ev.clientY}px`
        }
        const el = document.elementFromPoint(ev.clientX, ev.clientY)
        let agora: string | null
        if (el?.closest('[data-soltar-novo]')) agora = NOVO_GRUPO
        else if (!base) agora = el?.closest<HTMLElement>('[data-alvo-grupo]')?.dataset.alvoGrupo ?? null
        else {
          const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
          agora = areaNoPonto(graphRef.current?.areas ?? [], p.x, p.y)
        }
        if (agora !== sob) {
          sob = agora
          // O grupo de onde a sessão saiu não acende: mexer dentro dele é só mudar o card de lugar.
          setAlvo(agora === daqui ? null : agora)
        }
        if (base && p0) {
          const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
          const novo = { x: base.x + p.x - p0.x, y: base.y + p.y - p0.y }
          topo = novo
          cancelAnimationFrame(quadro)
          // Desenha ainda neste quadro: sem o flushSync, o React só atualizaria a tela depois da pintura,
          // e o card andaria um quadro atrás do ponteiro.
          quadro = requestAnimationFrame(() => flushSync(() => setCardArrastado({ chave: sessao.key, ...novo })))
        }
      }
      const terminar = (soltou: boolean) => {
        window.removeEventListener('pointermove', mover)
        window.removeEventListener('pointerup', aoSoltar)
        window.removeEventListener('keydown', aoTeclar)
        cancelAnimationFrame(quadro)
        document.documentElement.classList.remove('arrastando')
        setArrastando(null)
        setAlvo(null)
        setCardArrastado(null)
        if (!ativo) return
        ultimoArraste.current = Date.now()
        if (!soltou) return
        if (sob === NOVO_GRUPO) {
          criarGrupoCom(sessao)
          return
        }
        if (!base || !topo) {
          const destino = sob
          if (destino !== null && destino !== daqui) mudarOrg((o) => moverSessao(o, sessao.key, destino === SEM_GRUPO ? null : destino))
          return
        }
        // Você arrumou o mapa à mão: a tela para de se reenquadrar sozinha ("Enquadrar tudo" volta).
        setAcompanhar(false)
        soltarNoMapa(sessao.key, daqui, sob ?? daqui, topo)
      }
      const aoSoltar = () => terminar(true)
      const aoTeclar = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') terminar(false)
      }
      window.addEventListener('pointermove', mover)
      window.addEventListener('pointerup', aoSoltar)
      window.addEventListener('keydown', aoTeclar)
    },
    [rf, criarGrupoCom, mudarOrg, soltarNoMapa],
  )

  /**
   * Começa a arrastar um grupo inteiro pelo cabeçalho da faixa. Só vira arraste depois de 6 px (antes é
   * clique, e o duplo clique no nome renomeia). A faixa, os cards e as ligações andam com o ponteiro e se
   * encaixam nos vizinhos; ao soltar, o grupo fica onde caiu, sem ficar por cima de outro. O Esc cancela.
   */
  const arrastarGrupo = useCallback(
    (id: string, e: ReactPointerEvent) => {
      const g0 = graphRef.current
      const base = g0?.areas.find((a) => a.id === id)
      if (!g0 || !base) return
      const x0 = e.clientX
      const y0 = e.clientY
      const p0 = rf.screenToFlowPosition({ x: x0, y: y0 })
      // As outras faixas de agora: um retrato no meio do arraste pode ter feito uma delas crescer.
      const deAgora = () => (graphRef.current ?? g0).areas.filter((a) => a.id !== id)
      let ativo = false
      let topo = { x: base.x, y: base.y }
      let quadro = 0
      const mover = (ev: PointerEvent) => {
        if (!ativo) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return
          ativo = true
          window.getSelection()?.removeAllRanges()
          document.documentElement.classList.add('arrastando')
        }
        const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
        topo = encaixarGrupo({ ...base, x: base.x + p.x - p0.x, y: base.y + p.y - p0.y }, deAgora(), ENCAIXE_PX / rf.getZoom())
        cancelAnimationFrame(quadro)
        // Desenha ainda neste quadro (veja o iniciarArraste): a faixa não fica um quadro atrás do ponteiro.
        quadro = requestAnimationFrame(() => flushSync(() => setGrupoArrastado({ id, ...topo })))
      }
      const terminar = (soltou: boolean) => {
        window.removeEventListener('pointermove', mover)
        window.removeEventListener('pointerup', aoSoltar)
        window.removeEventListener('keydown', aoTeclar)
        cancelAnimationFrame(quadro)
        document.documentElement.classList.remove('arrastando')
        setGrupoArrastado(null)
        if (!ativo) return
        ultimoArraste.current = Date.now()
        if (!soltou) return
        const outras = deAgora()
        const final = lugarLivre({ ...base, ...topo }, outras)
        if (final.x === base.x && final.y === base.y) return
        // Você arrumou o mapa à mão: a tela para de se reenquadrar sozinha ("Enquadrar tudo" volta).
        setAcompanhar(false)
        mudarOrg((o) => soltarGrupo(o, outras, id, final))
      }
      const aoSoltar = () => terminar(true)
      const aoTeclar = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') terminar(false)
      }
      window.addEventListener('pointermove', mover)
      window.addEventListener('pointerup', aoSoltar)
      window.addEventListener('keydown', aoTeclar)
    },
    [rf, mudarOrg],
  )

  /** Abre o seletor de cor junto do botão (ou fecha, se já estava aberto para o mesmo grupo, "sem grupo" ou card). */
  const escolherCor = useCallback((alvo: AlvoDaCor, botao: HTMLElement, peloTeclado: boolean) => {
    const r = botao.getBoundingClientRect()
    setSeletor((aberto) => (aberto && mesmoAlvo(aberto.alvo, alvo) ? null : { alvo, ancora: { x: r.x, y: r.y, w: r.width, h: r.height }, botao, peloTeclado }))
  }, [])
  const mudarCor = useCallback(
    (alvo: AlvoDaCor, cor: string | null) =>
      mudarOrg((o) =>
        alvo.tipo === 'grupo'
          ? definirCorDoGrupo(o, alvo.id, cor)
          : alvo.tipo === 'sem-grupo'
            ? definirCorDoSemGrupo(o, cor)
            : definirCorDaSessao(o, alvo.chave, cor),
      ),
    [mudarOrg],
  )

  // A barra do plano no card (ou na lista) abre o painel na hora, já no plano: não espera o duplo clique,
  // que ali não renomeia nada, e não fecha o painel se ele já está aberto nessa sessão.
  const verPlano = useCallback((chave: string) => {
    if (Date.now() - ultimoArraste.current < 250) return
    clearTimeout(selecaoPendente.current)
    setSelecionado(sessionNodeId(chave))
    setPlanoPedido(chave)
  }, [])

  // Um agente (ou o "+N") só sabe a chave da sessão: a sessão e o nome vêm do card dela no mapa.
  const arrastarCard = useCallback(
    (chave: string, e: ReactPointerEvent) => {
      const id = sessionNodeId(chave)
      const card = graphRef.current?.nodes.find((n) => n.id === id)
      if (card?.type === 'session') {
        iniciarArraste(card.data.session, card.data.nome, e)
      }
    },
    [iniciarArraste],
  )

  const acoes = useMemo<Acoes>(
    () => ({
      iniciarArraste,
      arrastarCard,
      arrastarGrupo,
      renomearSessao: (chave, nome) => mudarOrg((o) => renomearSessao(o, chave, nome)),
      editarGrupo: setEditandoGrupo,
      renomearGrupo: (id, nome) => mudarOrg((o) => renomearGrupo(o, id, nome)),
      recolherGrupo: (id) => mudarOrg((o) => alternarRecolhido(o, id)),
      moverGrupo: (id, direcao) => mudarOrg((o) => moverGrupo(o, id, direcao)),
      apagarGrupo: (id) => mudarOrg((o) => apagarGrupo(o, id)),
      escolherCor,
      verPlano,
      alternarAgentes: (chave) => mudarOrg((o) => alternarLugarDosAgentes(o, chave, lugarDosAgentes)),
    }),
    [iniciarArraste, arrastarCard, arrastarGrupo, mudarOrg, escolherCor, verPlano, lugarDosAgentes],
  )

  const acoesDoPainel = useMemo<AcoesDoPainel>(
    () => ({
      renomearSessao: (chave, nome) => mudarOrg((o) => renomearSessao(o, chave, nome)),
      moverSessao: (chave, grupo) => mudarOrg((o) => moverSessao(o, chave, grupo)),
      criarGrupoCom,
      definirRegra: (pasta, grupo) => mudarOrg((o) => definirRegraDePasta(o, pasta, grupo)),
      escolherCor,
      definirCorDaSessao: (chave, cor) => mudarCor({ tipo: 'sessao', chave }, cor),
      salvarOuImprimir: saida.executar,
    }),
    [mudarOrg, criarGrupoCom, escolherCor, mudarCor, saida.executar],
  )

  // O que o seletor de cor mostra: o nome e a cor de agora do grupo, do "sem grupo" ou do card. Se o grupo foi apagado,
  // ou a sessão saiu da tela, ou você trocou de vista, ele fecha.
  const noSeletor = useMemo(() => {
    if (!seletor) return null
    const a = seletor.alvo
    if (a.tipo === 'grupo') {
      const g = org.grupos.find((x) => x.id === a.id)
      return g ? { titulo: `Cor do grupo “${g.nome}”`, cor: g.cor ?? null } : null
    }
    // O "sem grupo" só aparece com grupos: sem nenhum, o seletor fecha.
    if (a.tipo === 'sem-grupo') return org.grupos.length > 0 ? { titulo: 'Cor do “Sem grupo”', cor: corDoSemGrupo(org) } : null
    const s = sessoes.find((x) => x.key === a.chave)
    return s ? { titulo: `Cor do card “${nomeDaSessao(org, s)}”`, cor: corDaSessao(org, a.chave) } : null
  }, [seletor, org, sessoes])
  useEffect(() => {
    if (seletor && !noSeletor) setSeletor(null)
  }, [seletor, noSeletor])
  useEffect(() => setSeletor(null), [vista])

  // O clique abre o painel só depois de 220 ms: se vier o segundo clique (renomear), o painel não abre
  // por cima do título.
  useEffect(() => {
    const cancelar = () => clearTimeout(selecaoPendente.current)
    window.addEventListener('dblclick', cancelar, true)
    return () => window.removeEventListener('dblclick', cancelar, true)
  }, [])

  /** Abre ou fecha um "+N" (os subagentes antigos de um pai); vale para o mapa e para a lista. */
  const alternarMais = useCallback((chave: string) => {
    setExpandidos((antes) => {
      const depois = new Set(antes)
      if (depois.has(chave)) depois.delete(chave)
      else depois.add(chave)
      return depois
    })
  }, [])

  /** O clique que seleciona: espera o tempo de um duplo clique (renomear) antes de abrir o painel. */
  const clicarParaSelecionar = useCallback((id: string) => {
    if (Date.now() - ultimoArraste.current < 250) return
    clearTimeout(selecaoPendente.current)
    selecaoPendente.current = setTimeout(() => setSelecionado((antes) => (antes === id ? null : id)), 220)
  }, [])

  const aoClicarNo = useCallback(
    (_: unknown, node: Node) => {
      if (Date.now() - ultimoArraste.current < 250) return
      const n = node as FlowNode
      if (n.type === 'lane') return
      if (n.type === 'more') {
        const { groupKey, sessionKey } = n.data as MoreNodeData
        alternarMais(groupKey)
        setAcompanhar(false)
        setEnquadrarSessao(sessionKey)
        return
      }
      clicarParaSelecionar(n.id)
    },
    [alternarMais, clicarParaSelecionar],
  )

  const alternarNaLista = useCallback((id: string) => mudarDobras((d) => alternarDobra(d, id)), [mudarDobras])
  const escolherNaLista = useCallback((id: string) => setSelecionado((antes) => (antes === id ? null : id)), [])
  const acaoDaLista = lista ? acaoDoTudo(lista, dobras) : null
  const cardsArrumados = temPosicoes(org)
  const gruposArrumados = temGruposArrumados(org)
  /** Um item do menu do Reorganizar: muda a organização e volta a acompanhar (a tela se reenquadra). */
  const reorganizarCom = (mudar: (o: Organizacao) => Organizacao) => {
    mudarOrg(mudar)
    setAcompanhar(true)
  }

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      // O Esc que fechou um menu fica nele.
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setSelecionado(null)
        setAjustes(false)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])

  const contagem: Record<SessionStatus, number> = { waiting: 0, running: 0, shell: 0, idle: 0, ended: 0 }
  for (const s of sessoes) contagem[s.status]++
  const esperando = sessoes.filter((s) => s.status === 'waiting')
  const temConteudo = noMapa ? (graph?.nodes.length ?? 0) > 0 : lista !== null && (lista.sessoes.length > 0 || lista.temGrupos)

  return (
    <NowContext.Provider value={now}>
      <div className="grid h-full grid-rows-[auto_1fr]">
        <header className="barra">
          <div className="flex items-center gap-2.5">
            <Marca />
            <span className="marca-nome">vAgents</span>
          </div>

          <nav className="flex flex-wrap gap-1.5" aria-label="Sessões por estado">
            {ORDEM_DOS_ESTADOS.map((status) => (
              <button
                key={status}
                type="button"
                className={`contador is-${status}`}
                disabled={contagem[status] === 0}
                onClick={() => mostrar(sessoes.filter((s) => s.status === status))}
                title={contagem[status] ? (noMapa ? 'Enquadrar essas sessões' : 'Mostrar essas sessões') : undefined}
              >
                <span className="ponto" aria-hidden />
                <span className="contador-n">{contagem[status]}</span>
                {SESSION_STATUS[status]}
              </button>
            ))}
          </nav>

          {esperando.length > 0 && (
            <div className="flex min-w-0 flex-wrap gap-1.5" aria-label="Esperando você">
              {esperando.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className="tag tag-magenta esperando-item"
                  onClick={() => mostrar([s])}
                  title={s.lastPrompt}
                >
                  {nomeDaSessao(org, s)}
                </button>
              ))}
            </div>
          )}

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {versaoNova && (
              <span className="versao-nova">
                <a href={versaoNova.url} target="_blank" rel="noreferrer" title="Ver as novidades e baixar o instalador">
                  <DownloadSimple size={14} weight="bold" />
                  Versão {versaoNova.versao} disponível
                </a>
                <button
                  type="button"
                  aria-label={`Dispensar a versão ${versaoNova.versao}`}
                  title="Dispensar esta versão"
                  onClick={dispensarVersao}
                >
                  <X size={12} weight="bold" />
                </button>
              </span>
            )}
            <div className="seg" role="group" aria-label="Visualização">
              <button
                type="button"
                className="seg-opcao"
                aria-pressed={noMapa}
                onClick={() => setVista('mapa')}
                title="As sessões num mapa, com a árvore dos agentes"
              >
                <TreeStructure /> Mapa
              </button>
              <button
                type="button"
                className="seg-opcao"
                aria-pressed={!noMapa}
                onClick={() => setVista('lista')}
                title="As sessões numa lista, com a árvore dos agentes"
              >
                <TreeView /> Lista
              </button>
            </div>
            <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => criarGrupoCom(null)}>
              <Plus /> Novo grupo
            </button>
            {noMapa ? (
              <>
                <button
                  type="button"
                  className="btn btn-secundario btn-pequeno"
                  disabled={!cardsArrumados && !gruposArrumados}
                  aria-haspopup="menu"
                  aria-expanded={menuReorganizar !== null}
                  onClick={(e) => {
                    const botao = e.currentTarget
                    const peloTeclado = e.detail === 0
                    setMenuReorganizar((aberto) => (aberto ? null : { rect: botao.getBoundingClientRect(), botao, peloTeclado }))
                  }}
                  title={
                    cardsArrumados || gruposArrumados
                      ? 'Volta os cards, os grupos ou tudo para a organização automática'
                      : 'Os cards e os grupos já estão na organização automática. Arraste um card, ou um grupo pelo cabeçalho, para mudá-lo de lugar.'
                  }
                >
                  <MagicWand /> Reorganizar
                </button>
                <button
                  type="button"
                  className="btn btn-icone"
                  aria-label="Enquadrar tudo"
                  title="Enquadrar tudo"
                  onClick={() => {
                    setAcompanhar(true)
                    void rf.fitView({ padding: 0.06, duration: 300 })
                  }}
                >
                  <CornersOut />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-secundario btn-pequeno"
                disabled={acaoDaLista === null}
                onClick={() => mudarDobras(() => (acaoDaLista === 'expandir' ? TUDO_ABERTO : TUDO_FECHADO))}
                title={acaoDaLista === 'expandir' ? 'Abre os grupos, as sessões e os agentes' : 'Fecha os grupos, as sessões e os agentes'}
              >
                {acaoDaLista === 'expandir' ? <ArrowsOutLineVertical /> : <ArrowsInLineVertical />}
                {acaoDaLista === 'expandir' ? 'Expandir tudo' : 'Recolher tudo'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-icone btn-secundario"
              aria-label={temaAplicado === 'escuro' ? 'Tema escuro: clique para o claro' : 'Tema claro: clique para o escuro'}
              title={temaAplicado === 'escuro' ? 'Tema escuro: clique para o claro' : 'Tema claro: clique para o escuro'}
              onClick={() => definirPrefs({ ...prefs, tema: temaAplicado === 'escuro' ? 'claro' : 'escuro' })}
            >
              {temaAplicado === 'escuro' ? <Moon /> : <Sun />}
            </button>
            <Ajustes
              aberto={ajustes}
              alternar={() => setAjustes((a) => !a)}
              fechar={() => setAjustes(false)}
              tema={prefs.tema}
              definirTema={(tema) => definirPrefs({ ...prefs, tema })}
              mostrarPlano={mostrarPlano}
              definirMostrarPlano={setMostrarPlano}
              formaDoPlano={formaDoPlano}
              definirFormaDoPlano={setFormaDoPlano}
              lugarDosAgentes={lugarDosAgentes}
              definirLugarDosAgentes={setLugarDosAgentes}
              avisos={prefs}
              resposta={prefs}
              mudarResposta={(mudanca) => definirPrefs({ ...prefs, ...mudanca })}
              iniciar={prefs.iniciarComWindows}
              procurarVersao={prefs.procurarVersao}
              definirProcurarVersao={(procurarVersao) => definirPrefs({ ...prefs, procurarVersao })}
              janela={janelaEncerradas}
              mudarAvisos={(mudanca) => definirPrefs({ ...prefs, ...mudanca })}
              abrirContas={() => {
                setAjustes(false)
                setContasAbertas(true)
              }}
              definirIniciar={(iniciarComWindows) => definirPrefs({ ...prefs, iniciarComWindows })}
              definirJanela={setJanelaEncerradas}
            />
          </div>
        </header>

        <main className="canvas" ref={canvas}>
          {arrastando && (
            <div data-soltar-novo className={`soltar-novo ${alvo === NOVO_GRUPO ? 'is-alvo' : ''}`}>
              Solte aqui para criar um grupo com ela
            </div>
          )}
          {temConteudo ? (
            <AcoesContext.Provider value={acoes}>
              {graph && noMapa ? (
              <ReactFlow
                nodes={graph.nodes}
                edges={graph.edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodeClick={aoClicarNo}
                onPaneClick={() => setSelecionado(null)}
                onMoveStart={(event, viewport) => {
                  inicioDoMovimento.current = event ? viewport : null
                }}
                onMoveEnd={(event, viewport) => {
                  // Um clique também dispara o "move"; só um arrasto ou zoom de verdade tira do modo acompanhar.
                  const inicio = inicioDoMovimento.current
                  inicioDoMovimento.current = null
                  if (event && inicio && (inicio.x !== viewport.x || inicio.y !== viewport.y || inicio.zoom !== viewport.zoom)) {
                    setAcompanhar(false)
                  }
                }}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                zoomOnDoubleClick={false}
                minZoom={ZOOM_MIN}
                maxZoom={ZOOM_MAX}
                fitView
                fitViewOptions={ENQUADRAMENTO}
                colorMode={temaAplicado === 'escuro' ? 'dark' : 'light'}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
                <Controls showInteractive={false} position="bottom-left" />
                <MiniMap pannable zoomable position="bottom-right" nodeClassName={classeNoMinimapa} nodeColor={corNoMinimapa} />
              </ReactFlow>
              ) : lista ? (
                <VistaEmLista
                  lista={lista}
                  dobras={dobras}
                  selecionado={selecionado}
                  alvo={alvo}
                  editandoGrupo={editandoGrupo}
                  destaque={destaque}
                  mostrarPlano={mostrarPlano}
                  comPainel={selecao !== undefined}
                  aoAlternar={alternarNaLista}
                  aoAlternarMais={alternarMais}
                  aoClicar={clicarParaSelecionar}
                  aoEscolher={escolherNaLista}
                />
              ) : null}
            </AcoesContext.Provider>
          ) : (
            <Vazio noApp={noApp} carregado={retrato !== null} pastas={retrato?.configDirs ?? []} />
          )}
          {selecao && (
            <Details
              selecao={selecao}
              mostrarPlano={mostrarPlano}
              planoPedido={planoPedido}
              aoMostrarPlano={() => setPlanoPedido(null)}
              org={org}
              acoes={acoesDoPainel}
              aoFechar={() => setSelecionado(null)}
              aoEscolherSessao={(s) => setSelecionado(sessionNodeId(s.key))}
            />
          )}
        </main>
      </div>

      {contasAbertas && <ContasDoClaude aoFechar={() => setContasAbertas(false)} />}

      {menuDaJanela && (
        <Menu
          rotulo="Menu"
          lugar={{ tipo: 'ponto', x: menuDaJanela.x, y: menuDaJanela.y }}
          itens={itensDaJanela(menuDaJanela.selecao, retrato === null || sessoes.length === 0, saida.executar)}
          aoFechar={() => setMenuDaJanela(null)}
        />
      )}
      {menuReorganizar && (
        <Menu
          rotulo="Reorganizar"
          lugar={{ tipo: 'botao', rect: menuReorganizar.rect }}
          gatilho={menuReorganizar.botao}
          peloTeclado={menuReorganizar.peloTeclado}
          itens={[
            {
              tipo: 'acao',
              rotulo: 'Só os cards',
              dica: 'Os cards voltam às prateleiras automáticas; os grupos ficam onde estão',
              icone: <Cards />,
              desativado: !cardsArrumados,
              aoEscolher: () => reorganizarCom(reorganizar),
            },
            {
              tipo: 'acao',
              rotulo: 'Só os grupos',
              dica: 'Os grupos voltam a ficar um embaixo do outro; os cards ficam onde estão dentro deles',
              icone: <Rows />,
              desativado: !gruposArrumados,
              aoEscolher: () => reorganizarCom(reorganizarGrupos),
            },
            { tipo: 'divisor' },
            {
              tipo: 'acao',
              rotulo: 'Tudo',
              dica: 'Os grupos e os cards voltam à organização automática',
              icone: <MagicWand />,
              aoEscolher: () => reorganizarCom((o) => reorganizarGrupos(reorganizar(o))),
            },
          ]}
          aoFechar={() => setMenuReorganizar(null)}
        />
      )}
      {saida.elementos}

      {seletor && noSeletor && (
        <SeletorDeCor
          key={seletor.alvo.tipo === 'grupo' ? `g:${seletor.alvo.id}` : seletor.alvo.tipo === 'sessao' ? `s:${seletor.alvo.chave}` : 'sem-grupo'}
          titulo={noSeletor.titulo}
          cor={noSeletor.cor}
          ancora={seletor.ancora}
          botao={seletor.botao}
          peloTeclado={seletor.peloTeclado}
          aoMudar={(cor) => mudarCor(seletor.alvo, cor)}
          aoFechar={() => setSeletor(null)}
        />
      )}

      {arrastando && !arrastando.noMapa && (
        <div ref={fantasma} className="fantasma" style={{ left: arrastando.x, top: arrastando.y }}>
          {arrastando.nome}
          <small>{arrastando.projeto} · solte num grupo</small>
        </div>
      )}
    </NowContext.Provider>
  )
}

/** O menu do botão direito: o "Copiar" (com texto selecionado), o "Atualizar" e o salvar e imprimir de
 *  todas as sessões à mostra. */
function itensDaJanela(selecao: string, semSessoes: boolean, executar: Parameters<typeof itensDeSaida>[0]): ItemDoMenu[] {
  const copiar: ItemDoMenu[] = selecao
    ? [{ tipo: 'acao', rotulo: 'Copiar', atalho: 'Ctrl+C', icone: <Copy />, aoEscolher: () => void copiarTexto(selecao) }, { tipo: 'divisor' }]
    : []
  return [
    ...copiar,
    { tipo: 'acao', rotulo: 'Atualizar', atalho: 'Ctrl+R', icone: <ArrowClockwise />, aoEscolher: () => location.reload() },
    { tipo: 'divisor' },
    ...itensDeSaida(executar, null, semSessoes),
  ]
}

/** Os dois avisos, cada um com o seu popup e o seu som. */
type Avisos = Pick<
  Preferencias,
  'avisar' | 'som' | 'toque' | 'arquivoDoToque' | 'avisarTerminou' | 'somTerminou' | 'toqueTerminou' | 'arquivoDoToqueTerminou'
>

/** Responder pelo popup: ligado ou não e onde ele abre. */
type Resposta = Pick<Preferencias, 'responder' | 'posicaoDaPergunta'>

const POSICOES_DA_PERGUNTA: { posicao: PosicaoDaPergunta; rotulo: string; dica: string }[] = [
  { posicao: 'topo', rotulo: 'No topo', dica: 'Uma ilha escura no meio do topo da tela' },
  { posicao: 'canto', rotulo: 'No canto', dica: 'No canto de baixo, como os avisos' },
]

/** O que dizer do hook nos Ajustes: o erro de alguma conta ou, ligado, em quantas ele está. */
function situacaoDoHook(ligado: boolean, contas: HookNaConta[] | null): { texto: string; erro: boolean } | null {
  if (!contas) return null
  const comErro = contas.filter((c) => c.erro)
  if (comErro.length) return { texto: comErro.map((c) => `Na conta ${c.conta}: ${c.erro}`).join(' '), erro: true }
  const fora = contas.filter((c) => c.instalado !== ligado)
  if (fora.length) {
    const nomes = fora.map((c) => c.conta).join(', ')
    return { texto: ligado ? `Ainda não ligou em ${nomes}.` : `O hook ainda está em ${nomes}.`, erro: true }
  }
  if (!ligado || !contas.length) return null
  return { texto: contas.length === 1 ? 'O hook está no settings.json da sua conta.' : `O hook está no settings.json das ${contas.length} contas.`, erro: false }
}

/** Responder nos Ajustes: a chave (que põe ou tira o hook do Claude Code), onde o popup abre, o teste e
 *  como ficou o hook em cada conta. */
function AjusteDaResposta(props: { aberto: boolean; resposta: Resposta; mudar: (mudanca: Partial<Resposta>) => void }) {
  const { responder: ligado, posicaoDaPergunta } = props.resposta
  const [contas, setContas] = useState<HookNaConta[] | null>(null)
  // Confere de novo a cada mudança: a resposta do definir_preferencias chega depois de o hook mudar.
  useEffect(() => {
    if (!props.aberto || !dentroDoApp()) return
    let viva = true
    api.estadoDoHook().then(
      (c) => viva && setContas(c),
      () => undefined,
    )
    return () => {
      viva = false
    }
  }, [props.aberto, props.resposta])
  const situacao = situacaoDoHook(ligado, contas)

  return (
    <div className="ajuste-plano ajuste-resposta">
      <label className="checar">
        <input type="checkbox" checked={ligado} onChange={(e) => props.mudar({ responder: e.target.checked })} />
        <span className="flex flex-col">
          <span>Responder pelo popup</span>
          <span className="ajuste-aviso-dica">As perguntas, as permissões e o plano do Claude Code. O terminal continua valendo.</span>
        </span>
      </label>
      <div className={`ajuste-plano-forma ${ligado ? '' : 'is-desligado'}`}>
        <span>Onde</span>
        <div className="seg" role="group" aria-label="Onde o popup da pergunta abre">
          {POSICOES_DA_PERGUNTA.map((p) => (
            <button
              key={p.posicao}
              type="button"
              className="seg-opcao"
              aria-pressed={posicaoDaPergunta === p.posicao}
              disabled={!ligado}
              title={p.dica}
              onClick={() => props.mudar({ posicaoDaPergunta: p.posicao })}
            >
              {p.rotulo}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-fantasma btn-pequeno ml-auto"
          disabled={!ligado}
          onClick={() => void api.testarPergunta().catch(() => undefined)}
        >
          Testar
        </button>
      </div>
      {situacao && (
        <p className={situacao.erro ? 'ajuste-aviso-erro' : 'ajuste-aviso-dica'} role={situacao.erro ? 'alert' : undefined}>
          {situacao.texto}
        </p>
      )}
    </div>
  )
}

/** As opções da lista do som que não são toques. */
const SEM_SOM = 'sem-som'
const ENVIAR = 'enviar'

/** Um aviso nos Ajustes: a chave dele (com a cor do popup), o som (um dos toques, o seu arquivo ou
 *  nenhum; escolher já toca) e o teste. */
function AjusteDeAviso(props: {
  tipo: TipoDeAviso
  rotulo: string
  dica: string
  ligado: boolean
  som: boolean
  toque: string
  arquivo?: string
  ligar: (v: boolean) => void
  escolherSom: (som: boolean, toque?: string) => void
}) {
  const seletor = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const escolhido = !props.som ? SEM_SOM : props.toque === PROPRIO && !props.arquivo ? TOQUES[0].toque : props.toque

  const escolher = (valor: string) => {
    setErro(null)
    if (valor === ENVIAR) return seletor.current?.click()
    if (valor === SEM_SOM) return props.escolherSom(false)
    props.escolherSom(true, valor)
    void api.ouvirToque(props.tipo, valor).catch(() => undefined)
  }

  const enviar = async (arquivo: File) => {
    setErro(null)
    if (arquivo.size > MAIOR_ARQUIVO) return setErro('Esse arquivo é grande demais. Escolha um som curto, de até 5 MB.')
    setEnviando(true)
    try {
      // As preferências novas chegam pelo evento "preferencias".
      await api.enviarToque(props.tipo, arquivo.name, await arquivoParaWav(arquivo))
      void api.ouvirToque(props.tipo, PROPRIO).catch(() => undefined)
    } catch {
      setErro('Não deu para ler esse arquivo. Tente um MP3, WAV, OGG ou M4A.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="ajuste-aviso" data-tipo={props.tipo}>
      <label className="checar">
        <input type="checkbox" checked={props.ligado} onChange={(e) => props.ligar(e.target.checked)} />
        <span className="ponto" aria-hidden />
        <span className="flex flex-col">
          <span>{props.rotulo}</span>
          <span className="ajuste-aviso-dica">{props.dica}</span>
        </span>
      </label>
      <div className={`ajuste-aviso-som ${props.ligado ? '' : 'is-desligado'}`}>
        <select
          className="campo"
          aria-label={`Som do aviso: ${props.rotulo.toLowerCase()}`}
          disabled={!props.ligado || enviando}
          value={enviando ? ENVIAR : escolhido}
          onChange={(e) => escolher(e.target.value)}
        >
          <option value={SEM_SOM}>Sem som</option>
          <optgroup label="Do vAgents">
            {TOQUES.map((t) => (
              <option key={t.toque} value={t.toque}>
                {t.rotulo}
              </option>
            ))}
          </optgroup>
          <optgroup label="Seu">
            {props.arquivo && <option value={PROPRIO}>{props.arquivo}</option>}
            <option value={ENVIAR}>{enviando ? 'Lendo o arquivo…' : 'Enviar um arquivo de som…'}</option>
          </optgroup>
        </select>
        <button
          type="button"
          className="btn btn-fantasma btn-pequeno"
          disabled={enviando}
          onClick={() => void api.testarAviso(props.tipo).catch(() => undefined)}
        >
          Testar
        </button>
        <input
          ref={seletor}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const arquivo = e.target.files?.[0]
            e.target.value = ''
            if (arquivo) void enviar(arquivo)
          }}
        />
      </div>
      {erro && (
        <p className="ajuste-aviso-erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  )
}

function Ajustes(props: {
  aberto: boolean
  alternar: () => void
  fechar: () => void
  tema: Tema
  definirTema: (tema: Tema) => void
  mostrarPlano: boolean
  definirMostrarPlano: (v: boolean) => void
  formaDoPlano: FormaDoPlano
  definirFormaDoPlano: (forma: FormaDoPlano) => void
  lugarDosAgentes: LugarDosAgentes
  definirLugarDosAgentes: (lugar: LugarDosAgentes) => void
  avisos: Avisos
  resposta: Resposta
  mudarResposta: (mudanca: Partial<Resposta>) => void
  iniciar: boolean
  procurarVersao: boolean
  definirProcurarVersao: (v: boolean) => void
  janela: number
  mudarAvisos: (mudanca: Partial<Avisos>) => void
  abrirContas: () => void
  definirIniciar: (v: boolean) => void
  definirJanela: (v: number) => void
}) {
  const caixa = useRef<HTMLDivElement>(null)
  const { aberto, fechar } = props
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as globalThis.Node)) fechar()
    }
    window.addEventListener('pointerdown', fora)
    return () => window.removeEventListener('pointerdown', fora)
  }, [aberto, fechar])
  return (
    <div className="relative" ref={caixa}>
      <button type="button" className="btn btn-icone" aria-label="Ajustes" title="Ajustes" aria-expanded={aberto} onClick={props.alternar}>
        <GearSix />
      </button>
      {aberto && (
        <div className="popover" role="dialog" aria-label="Ajustes">
          <h6 className="text-neutro-600">Ajustes</h6>
          <div className="flex flex-col gap-1.5">
            <span>Tema</span>
            <div className="seg self-start" role="group" aria-label="Tema">
              {TEMAS.map((t) => (
                <button
                  key={t.tema}
                  type="button"
                  className="seg-opcao"
                  aria-pressed={props.tema === t.tema}
                  onClick={() => props.definirTema(t.tema)}
                >
                  {t.icone}
                  {t.rotulo}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span>Plano das sessões</span>
            <div className="ajuste-plano">
              <label className="checar">
                <input type="checkbox" checked={props.mostrarPlano} onChange={(e) => props.definirMostrarPlano(e.target.checked)} />
                <span className="flex flex-col">
                  <span>Mostrar o plano</span>
                  <span className="ajuste-aviso-dica">As etapas e as tarefas que o Claude montou</span>
                </span>
              </label>
              <div className={`ajuste-plano-forma ${props.mostrarPlano ? '' : 'is-desligado'}`}>
                <span>No mapa</span>
                <div className="seg" role="group" aria-label="O plano no card do mapa">
                  {FORMAS_NO_MAPA.map((f) => (
                    <button
                      key={f.forma}
                      type="button"
                      className="seg-opcao"
                      aria-pressed={props.formaDoPlano === f.forma}
                      disabled={!props.mostrarPlano}
                      title={f.dica}
                      onClick={() => props.definirFormaDoPlano(f.forma)}
                    >
                      {f.rotulo}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span>Agentes no card do mapa</span>
            <div className="seg self-start" role="group" aria-label="Onde ficam os agentes no card do mapa">
              {LUGARES_NO_MAPA.map((l) => (
                <button
                  key={l.lugar}
                  type="button"
                  className="seg-opcao"
                  aria-pressed={props.lugarDosAgentes === l.lugar}
                  title={l.dica}
                  onClick={() => props.definirLugarDosAgentes(l.lugar)}
                >
                  {l.icone}
                  {l.rotulo}
                </button>
              ))}
            </div>
            <span className="ajuste-aviso-dica">O botão no cabeçalho de cada card muda só aquele card</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span>Avisos no canto da tela</span>
            <div className="ajuste-avisos">
              <AjusteDeAviso
                tipo="esperando"
                rotulo="Quando uma sessão esperar por mim"
                dica="Uma permissão, uma pergunta"
                ligado={props.avisos.avisar}
                som={props.avisos.som}
                toque={props.avisos.toque}
                arquivo={props.avisos.arquivoDoToque}
                ligar={(avisar) => props.mudarAvisos({ avisar })}
                escolherSom={(som, toque) => props.mudarAvisos(toque ? { som, toque } : { som })}
              />
              <AjusteDeAviso
                tipo="terminou"
                rotulo="Quando uma sessão terminar"
                dica="Depois de 15 s ou mais trabalhando"
                ligado={props.avisos.avisarTerminou}
                som={props.avisos.somTerminou}
                toque={props.avisos.toqueTerminou}
                arquivo={props.avisos.arquivoDoToqueTerminou}
                ligar={(avisarTerminou) => props.mudarAvisos({ avisarTerminou })}
                escolherSom={(somTerminou, toqueTerminou) =>
                  props.mudarAvisos(toqueTerminou ? { somTerminou, toqueTerminou } : { somTerminou })
                }
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span>Responder sem ir ao terminal</span>
            <AjusteDaResposta aberto={aberto} resposta={props.resposta} mudar={props.mudarResposta} />
          </div>
          <label className="checar">
            <input type="checkbox" checked={props.iniciar} onChange={(e) => props.definirIniciar(e.target.checked)} />
            <span>Abrir com o Windows, só na bandeja</span>
          </label>
          <label className="checar">
            <input type="checkbox" checked={props.procurarVersao} onChange={(e) => props.definirProcurarVersao(e.target.checked)} />
            <span className="flex flex-col">
              <span>Avisar quando sair uma versão nova</span>
              <span className="ajuste-aviso-dica">Consulta o GitHub a cada 6 h</span>
            </span>
          </label>
          <button type="button" className="btn btn-secundario btn-pequeno self-start" onClick={props.abrirContas}>
            Contas do Claude Code…
          </button>
          <label className="flex flex-col gap-1.5">
            <span>Mostrar as sessões encerradas</span>
            <select className="campo" value={props.janela} onChange={(e) => props.definirJanela(Number(e.target.value))}>
              {JANELAS_DAS_ENCERRADAS.map((j) => (
                <option key={j.valor} value={j.valor}>
                  {j.rotulo}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[12.5px] leading-snug text-neutro-600">
            Fechar a janela libera a memória dela, e o vAgents continua na bandeja, de olho nas sessões. Para sair de vez,
            use o menu da bandeja.
          </p>
          <Credito />
        </div>
      )}
    </div>
  )
}

/** No minimapa, o grupo (e o "sem grupo") e o card com cor escolhida aparecem com ela (os outros ficam com a do CSS). */
function corNoMinimapa(node: Node): string {
  const n = node as FlowNode
  if (n.type === 'lane' && n.data.cor) return `color-mix(in oklab, ${n.data.cor} 22%, var(--faixa))`
  if (n.type === 'session' && n.data.cor) return `color-mix(in oklab, ${n.data.cor} 30%, var(--sessao))`
  return ''
}

function classeNoMinimapa(node: Node): string {
  const n = node as FlowNode
  switch (n.type) {
    case 'lane':
      return 'mm mm-faixa'
    case 'session':
      return `mm mm-sessao is-${n.data.session.status}`
    case 'main':
      return `mm is-${n.data.session.status}`
    case 'agent':
      return `mm is-${n.data.agent.status}`
    default:
      return 'mm'
  }
}

function Vazio({ noApp, carregado, pastas }: { noApp: boolean; carregado: boolean; pastas: string[] }) {
  if (!noApp) {
    return (
      <div className="vazio">
        <h4>Esta é a tela do app vAgents.</h4>
        <p>Aberta num navegador, ela não tem de onde ler as sessões. Abra pelo app (pnpm app).</p>
      </div>
    )
  }
  if (!carregado) return <div className="vazio">Lendo as sessões…</div>
  return (
    <div className="vazio">
      <h4>Nenhuma sessão do Claude Code aberta agora.</h4>
      <p>{pastas.length ? `Observando ${pastas.join(' e ')}.` : 'Nenhuma pasta do Claude Code encontrada.'}</p>
    </div>
  )
}
