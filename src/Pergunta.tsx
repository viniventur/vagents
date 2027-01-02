import { CaretDown, CaretLeft, CaretRight, CaretUp, Check, Terminal } from '@phosphor-icons/react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { api, dentroDoApp, type PosicaoDaPergunta } from './lib/api.ts'
import { blocos, linhasDoDesenho, type Bloco, type Trecho } from './lib/markdown.ts'
import {
  comDesenhos,
  decisaoDasRespostas,
  decisaoDeContinuarPlanejando,
  decisaoDoPlano,
  decisaoNegar,
  decisaoPermitir,
  opcoesDeSempre,
  planoDa,
  questoesDa,
  respondida,
  resumoDaPermissao,
  rotuloDoTipo,
  tipoDa,
  type Decisao,
  type Opcao as OpcaoDaQuestao,
  type Pergunta,
  type Resposta,
} from './lib/pergunta.ts'
import { Marca } from './Marca.tsx'

/** O que a casca põe em window.__PERGUNTA__ (src-tauri/src/pergunta.rs). */
export interface DadosDaJanela {
  posicao: PosicaoDaPergunta
}

/** A folga em volta do cartão, dentro da janela transparente: é onde a sombra cabe. */
const FOLGA: Record<PosicaoDaPergunta, { lado: number; cima: number; baixo: number }> = {
  topo: { lado: 18, cima: 6, baixo: 30 },
  canto: { lado: 8, cima: 8, baixo: 8 },
}

/** Quanto dura a saída do cartão, antes de a janela fechar. */
const SAIDA_MS = 170

type Responder = (decisao: Decisao | null) => void

/** A janela da pergunta: a pergunta do Claude Code que espera você, para responder sem ir ao terminal.
 *  Com várias esperando, uma de cada vez ("1 de 3"). Recolhida, vira uma pílula. */
export function JanelaDaPergunta(props: { posicao: PosicaoDaPergunta; exemplo?: Pergunta[]; recolhida?: boolean }) {
  const { posicao, exemplo } = props
  const [lista, setLista] = useState<Pergunta[]>(exemplo ?? [])
  const [atualId, setAtualId] = useState<number | null>(null)
  const [recolhida, setRecolhida] = useState(props.recolhida ?? false)
  const [saindo, setSaindo] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!dentroDoApp()) return
    let viva = true
    const parar = api.aoMudarPerguntas((l) => viva && setLista(l))
    // Primeiro ouvir, depois pedir a lista: o que mudar enquanto a janela abre chega pelo evento.
    const pedir = () =>
      api.perguntas().then(
        (l) => viva && setLista(l),
        () => undefined,
      )
    void parar.then(pedir, pedir)
    return () => {
      viva = false
      void parar.then((f) => f())
    }
  }, [])

  // A janela fica do tamanho do cartão (ou da pílula): o resto dela é transparente, mas pegaria o clique.
  useLayoutEffect(() => {
    const el = caixa.current
    if (!el || !dentroDoApp()) return
    const f = FOLGA[posicao]
    let ultimo = ''
    const medir = () => {
      const r = el.getBoundingClientRect()
      const largura = Math.ceil(r.width + 2 * f.lado)
      const altura = Math.ceil(r.height + f.cima + f.baixo)
      if (`${largura}x${altura}` === ultimo) return
      ultimo = `${largura}x${altura}`
      void api.ajustarPergunta(largura, altura).catch(() => undefined)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [posicao, recolhida, lista.length === 0])

  const indice = Math.max(
    0,
    lista.findIndex((p) => p.id === atualId),
  )
  const atual = lista[indice]
  if (!atual) return null

  const mudar = (passo: number) => setAtualId(lista[(indice + passo + lista.length) % lista.length]?.id ?? null)

  const responder = (p: Pergunta) => (decisao: Decisao | null) => {
    if (!dentroDoApp()) {
      setLista((l) => l.filter((x) => x.id !== p.id))
      return
    }
    const enviar = () => void api.responderPergunta(p.id, decisao).catch(() => setSaindo(false))
    if (lista.length === 1) {
      setSaindo(true)
      setTimeout(enviar, SAIDA_MS)
    } else {
      enviar()
    }
  }

  const f = FOLGA[posicao]
  // O cartão cabe na tela: o que passar rola por dentro.
  const alturaMaxima = Math.max(320, Math.round(screen.availHeight * 0.8) - f.cima - f.baixo)
  // E na largura: com os desenhos das opções, o cartão alarga.
  const larguraMaxima = Math.max(420, screen.availWidth - 2 * f.lado - 48)
  return (
    <div
      ref={caixa}
      className={`pergunta is-waiting is-${posicao} ${recolhida ? 'is-recolhida' : ''} ${saindo ? 'is-saindo' : ''}`}
      style={{
        left: f.lado,
        top: f.cima,
        ['--altura-maxima' as string]: `${alturaMaxima}px`,
        ['--largura-maxima' as string]: `${larguraMaxima}px`,
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !recolhida) setRecolhida(true)
      }}
    >
      {recolhida ? (
        <Pilula p={atual} total={lista.length} posicao={posicao} abrir={() => setRecolhida(false)} />
      ) : (
        <section className="pergunta-cartao" aria-label={`${rotuloDoTipo(tipoDa(atual))} do Claude Code`}>
          <Cabeca
            p={atual}
            indice={indice}
            total={lista.length}
            posicao={posicao}
            mudar={mudar}
            recolher={() => setRecolhida(true)}
          />
          <Corpo key={atual.id} p={atual} responder={responder(atual)} />
        </section>
      )}
    </div>
  )
}

function Pilula(props: { p: Pergunta; total: number; posicao: PosicaoDaPergunta; abrir: () => void }) {
  const { p, total } = props
  return (
    <button type="button" className="pergunta-pilula" onClick={props.abrir} title="Abrir a pergunta">
      <span className="ponto ponto-vivo" aria-hidden />
      <span className="pilula-tipo">{rotuloDoTipo(tipoDa(p))}</span>
      <span className="pilula-sessao">{p.titulo || p.projeto || 'Claude Code'}</span>
      {total > 1 && (
        <span className="pilula-contador" aria-label={`${total} perguntas esperando`}>
          {total}
        </span>
      )}
      {props.posicao === 'topo' ? <CaretDown size={14} weight="bold" aria-hidden /> : <CaretUp size={14} weight="bold" aria-hidden />}
    </button>
  )
}

function Cabeca(props: {
  p: Pergunta
  indice: number
  total: number
  posicao: PosicaoDaPergunta
  mudar: (passo: number) => void
  recolher: () => void
}) {
  const { p } = props
  const nome = p.titulo || 'Uma sessão do Claude Code'
  const onde = [p.projeto, p.agente && `subagente ${p.agente}`, p.teste && 'teste'].filter(Boolean).join(' · ')
  return (
    <header className="pergunta-cabeca">
      <Marca tamanho={24} />
      <span className="pergunta-quem">
        <span className="pergunta-status">
          <span className="ponto ponto-vivo" aria-hidden />
          <span className="pergunta-tipo">{rotuloDoTipo(tipoDa(p))}</span>
          {p.chave && dentroDoApp() ? (
            <button type="button" className="pergunta-sessao" title="Abrir a sessão no vAgents" onClick={() => void api.mostrarSessao(p.chave)}>
              {nome}
            </button>
          ) : (
            <span className="pergunta-sessao">{nome}</span>
          )}
        </span>
        {onde && <span className="pergunta-projeto">{onde}</span>}
      </span>
      {props.total > 1 && (
        <span className="pergunta-paginas">
          <button type="button" className="pergunta-icone" aria-label="Pergunta anterior" onClick={() => props.mudar(-1)}>
            <CaretLeft size={14} weight="bold" />
          </button>
          <span aria-live="polite">
            {props.indice + 1} de {props.total}
          </span>
          <button type="button" className="pergunta-icone" aria-label="Próxima pergunta" onClick={() => props.mudar(1)}>
            <CaretRight size={14} weight="bold" />
          </button>
        </span>
      )}
      <button type="button" className="pergunta-icone" aria-label="Recolher" title="Recolher (Esc)" onClick={props.recolher}>
        {props.posicao === 'topo' ? <CaretUp size={15} weight="bold" /> : <CaretDown size={15} weight="bold" />}
      </button>
    </header>
  )
}

function Corpo({ p, responder }: { p: Pergunta; responder: Responder }) {
  const tipo = tipoDa(p)
  if (tipo === 'perguntas') return <Perguntas p={p} responder={responder} />
  if (tipo === 'plano') return <Plano p={p} responder={responder} />
  return <Permissao p={p} responder={responder} />
}

/** As teclas 1 a 9 escolhem a opção, quando a janela tem o foco e você não está escrevendo. */
function useAtalhos(escolher: (n: number) => void) {
  const ref = useRef(escolher)
  ref.current = escolher
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')) return
      if (e.ctrlKey || e.altKey || e.metaKey || !/^[1-9]$/.test(e.key)) return
      e.preventDefault()
      ref.current(Number(e.key))
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [])
}

function Opcao(props: {
  n: number
  rotulo: string
  descricao?: string
  marcada?: boolean
  caixa?: boolean
  principal?: boolean
  /** É a opção cujo desenho está à vista. */
  vendo?: boolean
  /** O ponteiro ou o foco chegou nela: mostra o desenho dela. */
  aoVer?: () => void
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`opcao ${props.principal ? 'is-principal' : ''} ${props.vendo ? 'is-vendo' : ''}`}
      aria-pressed={props.marcada ?? undefined}
      onClick={props.onClick}
      onMouseEnter={props.aoVer}
      onFocus={props.aoVer}
    >
      <span className="opcao-tecla" aria-hidden>
        {props.n}
      </span>
      <span className="opcao-texto">
        <span className="opcao-rotulo">{props.rotulo}</span>
        {props.descricao && <span className="opcao-descricao">{props.descricao}</span>}
      </span>
      {props.caixa && (
        <span className="opcao-caixa" aria-hidden>
          {props.marcada && <Check size={12} weight="bold" />}
        </span>
      )}
    </button>
  )
}

/** Um campo de texto que abre no lugar de uma opção ("Outro", "Negar e dizer por quê"). Enter manda. */
function Escrever(props: { n: number; valor: string; dica: string; mudar: (v: string) => void; mandar: () => void; linhas?: number }) {
  return (
    <label className="opcao is-escrevendo">
      <span className="opcao-tecla" aria-hidden>
        {props.n}
      </span>
      <textarea
        className="opcao-campo"
        autoFocus
        rows={props.linhas ?? 1}
        value={props.valor}
        placeholder={props.dica}
        aria-label={props.dica}
        onChange={(e) => props.mudar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            props.mandar()
          }
        }}
      />
    </label>
  )
}

/** As setas para cima e para baixo andam pelas opções (e, com desenhos, mostram o de cada uma). */
function andarComAsSetas(e: ReactKeyboardEvent<HTMLDivElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  // No campo da resposta escrita, as setas andam no texto.
  if ((e.target as HTMLElement).tagName === 'TEXTAREA') return
  const botoes = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button.opcao')]
  if (botoes.length === 0) return
  e.preventDefault()
  const agora = botoes.indexOf(document.activeElement as HTMLButtonElement)
  const passo = e.key === 'ArrowDown' ? 1 : -1
  const proximo = agora < 0 ? (passo > 0 ? 0 : botoes.length - 1) : (agora + passo + botoes.length) % botoes.length
  botoes[proximo]?.focus()
}

/** O desenho da opção à vista: um esboço da tela, um diagrama ou um código, como veio (linhasDoDesenho). Os
 *  de todas as opções ficam empilhados no mesmo lugar, só o da vista aparece: a caixa tem o tamanho do maior,
 *  e o cartão (e a janela) não pula quando você passa de uma opção para outra. */
function Desenhos({ opcoes, indice }: { opcoes: OpcaoDaQuestao[]; indice: number }) {
  return (
    <figure className="pergunta-desenho" aria-label={`Como fica: ${opcoes[indice]?.label ?? ''}`}>
      <div className="desenho-pilha">
        {opcoes.map((o, i) => (
          <div key={o.label} className={i === indice ? 'desenho-camada' : 'desenho-camada is-oculta'} aria-hidden={i !== indice}>
            {o.preview ? (
              <pre>
                {linhasDoDesenho(o.preview).map((linha, j) => (
                  <span key={j} className={linha.titulo ? 'desenho-linha is-titulo' : 'desenho-linha'}>
                    <Trechos trechos={linha.trechos} />
                    {'\n'}
                  </span>
                ))}
              </pre>
            ) : (
              <p className="pergunta-desenho-vazio">Esta opção não tem desenho.</p>
            )}
          </div>
        ))}
      </div>
    </figure>
  )
}

function Rodape({ responder, children }: { responder: Responder; children?: ReactNode }) {
  return (
    <footer className="pergunta-pe">
      <button
        type="button"
        className="pergunta-terminal"
        title="Fecha aqui; a pergunta continua no terminal"
        onClick={() => responder(null)}
      >
        <Terminal size={15} />
        Responder no terminal
      </button>
      {children}
    </footer>
  )
}

function Perguntas({ p, responder }: { p: Pergunta; responder: Responder }) {
  const questoes = questoesDa(p)
  const [passo, setPasso] = useState(0)
  const [respostas, setRespostas] = useState<Record<string, Resposta>>({})
  const [escrevendo, setEscrevendo] = useState(false)
  // O tipoDa só manda para cá uma pergunta com ao menos uma questão.
  const q = (questoes[passo] ?? questoes[0])!
  const r: Resposta = respostas[q.question] ?? { escolhidas: [] }
  const ultima = passo === questoes.length - 1
  const n = q.options.length + 1
  // Com desenhos, o da opção sob o ponteiro (ou com o foco) fica à vista; antes disso, o da escolhida, ou
  // o da primeira. Ele fica quando o ponteiro sai, para não piscar.
  const desenhos = comDesenhos(q)
  const [vendo, setVendo] = useState<{ passo: number; indice: number } | null>(null)
  const escolhida = q.options.findIndex((o) => o.label === r.escolhidas[0])
  const indiceVisto = vendo?.passo === passo ? vendo.indice : Math.max(0, escolhida)

  const avancar = (novas: Record<string, Resposta>) => {
    if (ultima) return responder(decisaoDasRespostas(p, novas))
    setPasso(passo + 1)
    setEscrevendo(Boolean(novas[questoes[passo + 1]?.question ?? '']?.outro))
  }
  const guardar = (resposta: Resposta) => {
    const novas = { ...respostas, [q.question]: resposta }
    setRespostas(novas)
    return novas
  }
  const escolher = (rotulo: string) => {
    if (q.multiSelect) {
      const marcadas = r.escolhidas.includes(rotulo) ? r.escolhidas.filter((x) => x !== rotulo) : [...r.escolhidas, rotulo]
      guardar({ ...r, escolhidas: marcadas })
    } else {
      avancar(guardar({ escolhidas: [rotulo] }))
    }
  }
  const mandar = () => {
    if (respondida(r)) avancar(respostas)
  }
  useAtalhos((tecla) => {
    const opcao = q.options[tecla - 1]
    if (opcao) escolher(opcao.label)
    else if (tecla === n) setEscrevendo(true)
  })

  return (
    <>
      <div className="pergunta-corpo">
        {questoes.length > 1 && (
          <ol className="pergunta-passos" aria-label="As perguntas">
            {questoes.map((questao, i) => (
              <li key={questao.question}>
                <button
                  type="button"
                  className="pergunta-passo"
                  aria-current={i === passo ? 'step' : undefined}
                  disabled={i > passo}
                  onClick={() => {
                    setPasso(i)
                    setEscrevendo(Boolean(respostas[questao.question]?.outro))
                  }}
                >
                  {respondida(respostas[questao.question]) && i !== passo && <Check size={11} weight="bold" aria-hidden />}
                  {questao.header ?? `Pergunta ${i + 1}`}
                </button>
              </li>
            ))}
          </ol>
        )}
        {questoes.length === 1 && q.header && <span className="pergunta-tema">{q.header}</span>}
        <h2 className="pergunta-titulo">{q.question}</h2>
        {q.multiSelect && <p className="pergunta-dica">Marque quantas quiser.</p>}
        <div className={desenhos ? 'pergunta-escolha com-desenho' : 'pergunta-escolha'}>
          <div className="pergunta-opcoes" role="group" aria-label={q.question} onKeyDown={andarComAsSetas}>
            {q.options.map((o, i) => (
              <Opcao
                key={o.label}
                n={i + 1}
                rotulo={o.label}
                descricao={o.description}
                marcada={q.multiSelect ? r.escolhidas.includes(o.label) : r.escolhidas[0] === o.label}
                caixa={q.multiSelect}
                vendo={desenhos && i === indiceVisto}
                aoVer={desenhos ? () => setVendo({ passo, indice: i }) : undefined}
                onClick={() => escolher(o.label)}
              />
            ))}
            {escrevendo ? (
              <Escrever
                n={n}
                valor={r.outro ?? ''}
                dica="Escreva a sua resposta"
                mudar={(outro) => guardar({ ...r, escolhidas: q.multiSelect ? r.escolhidas : [], outro })}
                mandar={mandar}
              />
            ) : (
              <Opcao n={n} rotulo="Outra resposta…" onClick={() => setEscrevendo(true)} />
            )}
          </div>
          {desenhos && <Desenhos opcoes={q.options} indice={indiceVisto} />}
        </div>
      </div>
      <Rodape responder={responder}>
        {(q.multiSelect || escrevendo) && (
          <button type="button" className="btn btn-primario btn-pequeno" disabled={!respondida(r)} onClick={mandar}>
            {ultima ? 'Responder' : 'Próxima'}
          </button>
        )}
      </Rodape>
    </>
  )
}

function Plano({ p, responder }: { p: Pergunta; responder: Responder }) {
  const [observacao, setObservacao] = useState<string | null>(null)
  const texto = planoDa(p)
  const continuar = () => responder(decisaoDeContinuarPlanejando(observacao ?? ''))
  useAtalhos((tecla) => {
    if (tecla === 1) responder(decisaoDoPlano(p, false))
    else if (tecla === 2) responder(decisaoDoPlano(p, true))
    else if (tecla === 3) setObservacao((o) => o ?? '')
  })
  return (
    <>
      <div className="pergunta-corpo">
        <h2 className="pergunta-titulo">Posso seguir com este plano?</h2>
        {texto ? (
          <div className="pergunta-plano" tabIndex={0} aria-label="O plano">
            <Markdown blocos={blocos(texto)} />
          </div>
        ) : (
          <p className="pergunta-dica">O plano está no terminal.</p>
        )}
        <div className="pergunta-opcoes" role="group" aria-label="O plano">
          <Opcao n={1} principal rotulo="Aprovar" descricao="Sai do modo de plano e começa" onClick={() => responder(decisaoDoPlano(p, false))} />
          <Opcao
            n={2}
            rotulo="Aprovar e aceitar as edições"
            descricao="As edições de arquivo desta sessão não perguntam mais"
            onClick={() => responder(decisaoDoPlano(p, true))}
          />
          {observacao === null ? (
            <Opcao n={3} rotulo="Continuar planejando…" descricao="Diga o que mudar" onClick={() => setObservacao('')} />
          ) : (
            <Escrever n={3} valor={observacao} dica="O que mudar no plano?" mudar={setObservacao} mandar={continuar} linhas={2} />
          )}
        </div>
      </div>
      <Rodape responder={responder}>
        {observacao !== null && (
          <button type="button" className="btn btn-primario btn-pequeno" onClick={continuar}>
            Mandar
          </button>
        )}
      </Rodape>
    </>
  )
}

function Permissao({ p, responder }: { p: Pergunta; responder: Responder }) {
  const resumo = resumoDaPermissao(p)
  const sempre = opcoesDeSempre(p)
  const [motivo, setMotivo] = useState<string | null>(null)
  const nNegar = sempre.length + 2
  const negar = () => responder(decisaoNegar(motivo ?? ''))
  useAtalhos((tecla) => {
    const outra = sempre[tecla - 2]
    if (tecla === 1) responder(decisaoPermitir())
    else if (outra) responder(decisaoPermitir(outra.sugestao))
    else if (tecla === nNegar) setMotivo((m) => m ?? '')
  })
  return (
    <>
      <div className="pergunta-corpo">
        <h2 className="pergunta-titulo">{resumo.pergunta}</h2>
        {resumo.detalhe && <p className="pergunta-detalhe">{resumo.detalhe}</p>}
        {resumo.alvo && <p className="pergunta-alvo">{resumo.alvo}</p>}
        {resumo.codigo && <pre className="pergunta-codigo">{resumo.codigo}</pre>}
        {resumo.troca && (
          <pre className="pergunta-codigo pergunta-troca" aria-label="A edição">
            {resumo.troca.antes.split('\n').map((linha, i) => (
              <span key={`a${i}`} className="troca-sai">
                {`- ${linha}\n`}
              </span>
            ))}
            {resumo.troca.depois.split('\n').map((linha, i) => (
              <span key={`d${i}`} className="troca-entra">
                {`+ ${linha}\n`}
              </span>
            ))}
          </pre>
        )}
        <div className="pergunta-opcoes" role="group" aria-label={resumo.pergunta}>
          <Opcao n={1} principal rotulo="Permitir" onClick={() => responder(decisaoPermitir())} />
          {sempre.map((o, i) => (
            <Opcao key={o.rotulo} n={i + 2} rotulo={o.rotulo} onClick={() => responder(decisaoPermitir(o.sugestao))} />
          ))}
          {motivo === null ? (
            <Opcao n={nNegar} rotulo="Negar…" descricao="E, se quiser, dizer o que fazer em vez disso" onClick={() => setMotivo('')} />
          ) : (
            <Escrever n={nNegar} valor={motivo} dica="O que fazer em vez disso? (opcional)" mudar={setMotivo} mandar={negar} />
          )}
        </div>
      </div>
      <Rodape responder={responder}>
        {motivo !== null && (
          <button type="button" className="btn btn-secundario btn-pequeno" onClick={negar}>
            Negar
          </button>
        )}
      </Rodape>
    </>
  )
}

function Trechos({ trechos }: { trechos: Trecho[] }) {
  return trechos.map((t, i) =>
    t.tipo === 'codigo' ? (
      <code key={i}>{t.texto}</code>
    ) : t.tipo === 'negrito' ? (
      <strong key={i}>{t.texto}</strong>
    ) : t.tipo === 'italico' ? (
      <em key={i}>{t.texto}</em>
    ) : (
      <Fragment key={i}>{t.texto}</Fragment>
    ),
  )
}

function Markdown({ blocos }: { blocos: Bloco[] }) {
  return blocos.map((b, i) => {
    switch (b.tipo) {
      case 'titulo': {
        const Titulo = b.nivel === 1 ? 'h3' : b.nivel === 2 ? 'h4' : 'h5'
        return (
          <Titulo key={i}>
            <Trechos trechos={b.trechos} />
          </Titulo>
        )
      }
      case 'paragrafo':
        return (
          <p key={i}>
            <Trechos trechos={b.trechos} />
          </p>
        )
      case 'citacao':
        return (
          <blockquote key={i}>
            <Trechos trechos={b.trechos} />
          </blockquote>
        )
      case 'codigo':
        return <pre key={i}>{b.texto}</pre>
      case 'linha':
        return <hr key={i} />
      case 'lista': {
        const Lista = b.ordenada ? 'ol' : 'ul'
        return (
          <Lista key={i}>
            {b.itens.map((item, j) => (
              <li key={j}>
                <Trechos trechos={item} />
              </li>
            ))}
          </Lista>
        )
      }
    }
  })
}
