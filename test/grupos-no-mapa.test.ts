import { describe, expect, it } from 'vitest'
import type { SessionView, Snapshot } from '../shared/model.ts'
import {
  SEM_GRUPO,
  SIZE,
  areaNoPonto,
  buildGraph,
  deslocarGrupo,
  encaixarGrupo,
  lugarLivre,
  soltarGrupo,
  type AreaDoGrupo,
  type Graph,
} from '../src/layout.ts'
import {
  VAZIA,
  alternarRecolhido,
  apagarGrupo,
  criarGrupo,
  lugarDoGrupo,
  moverSessao,
  normalizar,
  posicionarGrupos,
  posicionarSessoes,
  reorganizar,
  reorganizarGrupos,
  temGruposArrumados,
  temPosicoes,
  type Organizacao,
} from '../src/lib/organizacao.ts'

const sessao = (key: string): SessionView => ({
  key,
  sessionId: key,
  configDir: 'cfg',
  account: 'Pessoal',
  cwd: 'D:\\x',
  project: 'x',
  title: key,
  status: 'idle',
  updatedAt: 1_000_000,
  agents: [],
})
const snap = (sessions: SessionView[]): Snapshot => ({ generatedAt: 1_000_000, configDirs: ['cfg'], retentionMs: 0, sessions })
const opts = { expanded: new Set<string>(), endedWindowMs: 3_600_000, selectedId: null }
const quatro = [sessao('a'), sessao('b'), sessao('c'), sessao('d')]

/** Governança com "a" e "b", Pessoal com "c"; "d" fica sem grupo. */
const doisGrupos = (): Organizacao => {
  let org = criarGrupo(VAZIA, 'Governança', 'gov').org
  org = criarGrupo(org, 'Pessoal', 'pes').org
  org = moverSessao(org, 'a', 'gov')
  org = moverSessao(org, 'b', 'gov')
  return moverSessao(org, 'c', 'pes')
}

const area = (g: Graph, id: string) => g.areas.find((a) => a.id === id)!
/** O "livre" da faixa (undefined se o nó não é uma faixa). */
const livre = (g: Graph, id: string) => {
  const n = g.nodes.find((x) => x.id === `g:${id}`)
  return n?.type === 'lane' ? n.data.livre : undefined
}
/** A largura dos cards da faixa, a partir do canto do miolo dela. */
const larguraDosCards = (g: Graph, id: string) =>
  Math.max(...[...g.caixas.values()].filter((c) => c.grupo === id).map((c) => c.x + c.w)) - area(g, id).x - SIZE.lanePad
function semSobreposicao(areas: AreaDoGrupo[]) {
  for (const [i, a] of areas.entries()) {
    for (const b of areas.slice(i + 1)) {
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
    }
  }
}

describe('o lugar dos grupos na organização', () => {
  it('marca, diz se há e tira os lugares dos grupos, sem mexer nos cards', () => {
    let org = posicionarSessoes(doisGrupos(), [{ chave: 'a', x: 5, y: 6, grupo: 'gov' }])
    expect(temGruposArrumados(org)).toBe(false)
    expect(reorganizarGrupos(org)).toBe(org)
    expect(posicionarGrupos(org, [])).toBe(org)

    org = posicionarGrupos(org, [
      { grupo: 'gov', x: 10.4, y: -3.6 },
      { grupo: '', x: 900, y: 0 },
    ])
    expect(temGruposArrumados(org)).toBe(true)
    expect(lugarDoGrupo(org, 'gov')).toEqual({ x: 10, y: -4 })
    expect(lugarDoGrupo(org, '')).toEqual({ x: 900, y: 0 })
    expect(lugarDoGrupo(org, 'pes')).toBeNull()

    // "Só os grupos": os grupos voltam ao automático, e os cards ficam onde estão.
    const semGrupos = reorganizarGrupos(org)
    expect(temGruposArrumados(semGrupos)).toBe(false)
    expect('lugaresDosGrupos' in semGrupos).toBe(false)
    expect(temPosicoes(semGrupos)).toBe(true)
    // "Só os cards": os grupos ficam onde estão.
    expect(reorganizar(org).lugaresDosGrupos).toEqual(org.lugaresDosGrupos)
  })

  it('trocar o lugar de um grupo mantém o dos outros', () => {
    const a = posicionarGrupos(doisGrupos(), [
      { grupo: 'gov', x: 0, y: 0 },
      { grupo: 'pes', x: 1000, y: 0 },
    ])
    const b = posicionarGrupos(a, [{ grupo: 'pes', x: -50, y: 300 }])
    expect(b.lugaresDosGrupos).toEqual({ gov: { x: 0, y: 0 }, pes: { x: -50, y: 300 } })
    expect(a.lugaresDosGrupos?.pes).toEqual({ x: 1000, y: 0 })
  })

  it('apagar o grupo tira o lugar dele; apagar o último tira também o do "sem grupo"', () => {
    const org = posicionarGrupos(doisGrupos(), [
      { grupo: 'gov', x: 0, y: 0 },
      { grupo: 'pes', x: 1000, y: 0 },
      { grupo: '', x: 0, y: 800 },
    ])
    const semGov = apagarGrupo(org, 'gov')
    expect(semGov.lugaresDosGrupos).toEqual({ pes: { x: 1000, y: 0 }, '': { x: 0, y: 800 } })
    expect('lugaresDosGrupos' in apagarGrupo(semGov, 'pes')).toBe(false)
  })

  it('lê os lugares do arquivo sem confiar nele', () => {
    const lido = normalizar({
      grupos: [
        { id: 'gov', nome: 'Governança' },
        { id: 'pes', nome: 'Pessoal' },
        { id: 'blog', nome: 'Blog' },
      ],
      lugaresDosGrupos: {
        gov: { x: 10.6, y: 2 },
        '': { x: -40, y: 900 },
        sumiu: { x: 1, y: 1 },
        pes: { x: 'longe', y: 0 },
        blog: null,
      },
    })
    expect(lido.lugaresDosGrupos).toEqual({ gov: { x: 11, y: 2 }, '': { x: -40, y: 900 } })
    // Sem grupos, não há faixas: nenhum lugar vale, nem o do "sem grupo".
    expect('lugaresDosGrupos' in normalizar({ grupos: [], lugaresDosGrupos: { '': { x: 1, y: 1 } } })).toBe(false)
    // Uma organização antiga, sem o campo, continua igual.
    expect('lugaresDosGrupos' in normalizar({ grupos: [{ id: 'gov', nome: 'G' }] })).toBe(false)
  })
})

describe('as faixas dos grupos no mapa', () => {
  it('no automático, empilhadas em x = 0, cada uma com a largura dos seus cards', () => {
    const g = buildGraph(snap(quatro), { ...opts, organizacao: doisGrupos() })
    const [gov, pes, sem] = ['gov', 'pes', SEM_GRUPO].map((id) => area(g, id)) as [AreaDoGrupo, AreaDoGrupo, AreaDoGrupo]
    expect([gov.x, pes.x, sem.x]).toEqual([0, 0, 0])
    expect(gov.y).toBe(0)
    expect(pes.y).toBe(gov.y + gov.h + SIZE.laneGap)
    expect(sem.y).toBe(pes.y + pes.h + SIZE.laneGap)
    // A Governança tem dois cards lado a lado; a Pessoal, um só: mais estreita, mas nunca menos que o mínimo.
    expect(gov.w).toBe(Math.max(SIZE.faixaMin, larguraDosCards(g, 'gov') + 2 * SIZE.lanePad))
    expect(pes.w).toBe(SIZE.faixaMin)
    expect(gov.w).toBeGreaterThan(pes.w)
    expect(g.nodes.find((n) => n.id === 'g:gov')!.width).toBe(gov.w)
    expect(livre(g, 'gov')).toBe(false)
  })

  it('a faixa vazia e a recolhida têm a largura mínima', () => {
    const org = alternarRecolhido(criarGrupo(doisGrupos(), 'Vazio', 'vaz').org, 'gov')
    const g = buildGraph(snap(quatro), { ...opts, organizacao: org })
    expect(area(g, 'vaz').w).toBe(SIZE.faixaMin)
    expect(area(g, 'gov')).toMatchObject({ w: SIZE.faixaMin, h: SIZE.laneHead })
  })

  it('arrumadas à mão: cada faixa no seu lugar, com os cards dela; as áreas levam o x', () => {
    const org = posicionarGrupos(doisGrupos(), [
      { grupo: 'gov', x: 0, y: 0 },
      { grupo: 'pes', x: 2000, y: 500 },
      { grupo: '', x: 1000, y: 0 },
    ])
    const g = buildGraph(snap(quatro), { ...opts, organizacao: org })
    expect(area(g, 'pes')).toMatchObject({ x: 2000, y: 500 })
    expect(area(g, SEM_GRUPO)).toMatchObject({ x: 1000, y: 0 })
    expect(g.origens.get('pes')).toEqual({ x: 2000 + SIZE.lanePad, y: 500 + SIZE.laneHead })
    expect(g.caixas.get('c')).toMatchObject({ grupo: 'pes', x: 2000 + SIZE.lanePad, y: 500 + SIZE.laneHead })
    expect(g.caixas.get('d')).toMatchObject({ grupo: SEM_GRUPO, x: 1000 + SIZE.lanePad, y: SIZE.laneHead })
    const sem = area(g, SEM_GRUPO)
    expect(areaNoPonto(g.areas, sem.x + 10, sem.y + 10)).toBe(SEM_GRUPO)
    expect(livre(g, 'gov')).toBe(true)
    expect(livre(g, SEM_GRUPO)).toBe(true)
    semSobreposicao(g.areas)
  })

  it('um grupo sem lugar (um grupo novo) entra embaixo de todos, à esquerda do mais à esquerda', () => {
    let org = posicionarGrupos(doisGrupos(), [
      { grupo: 'gov', x: 100, y: 0 },
      { grupo: 'pes', x: 1100, y: 0 },
      { grupo: '', x: 1800, y: 0 },
    ])
    org = criarGrupo(org, 'Novo', 'novo').org
    const g = buildGraph(snap(quatro), { ...opts, organizacao: org })
    const fundo = Math.max(...['gov', 'pes', SEM_GRUPO].map((id) => area(g, id).y + area(g, id).h)) + SIZE.laneGap
    expect(area(g, 'novo')).toMatchObject({ x: 100, y: fundo })
    semSobreposicao(g.areas)
  })

  it('a faixa que cresce empurra a vizinha de baixo, sem mudar o lugar gravado', () => {
    const antes = buildGraph(snap(quatro), { ...opts, organizacao: doisGrupos() })
    const gov = area(antes, 'gov')
    const org = posicionarGrupos(doisGrupos(), [
      { grupo: 'gov', x: 0, y: 0 },
      { grupo: 'pes', x: 0, y: gov.h + SIZE.laneGap },
      { grupo: '', x: 1000, y: 0 },
    ])
    // Uma sessão nova na Governança: a terceira não cabe na linha, e a faixa fica mais alta.
    const g = buildGraph(snap([...quatro, sessao('e')]), { ...opts, organizacao: moverSessao(org, 'e', 'gov') })
    const gov2 = area(g, 'gov')
    expect(gov2.h).toBeGreaterThan(gov.h)
    expect(area(g, 'pes')).toMatchObject({ x: 0, y: gov2.y + gov2.h + SIZE.laneGap })
    expect(lugarDoGrupo(org, 'pes')).toEqual({ x: 0, y: gov.h + SIZE.laneGap })
    semSobreposicao(g.areas)
  })

  it('a faixa que cresce para o lado empurra a vizinha da direita, mesmo estando um pouco mais baixa', () => {
    const um = [sessao('a'), sessao('b')]
    const org0 = (() => {
      let o = criarGrupo(VAZIA, 'A', 'ga').org
      o = criarGrupo(o, 'B', 'gb').org
      o = moverSessao(o, 'a', 'ga')
      return moverSessao(o, 'b', 'gb')
    })()
    const antes = buildGraph(snap(um), { ...opts, organizacao: org0 })
    const larg = area(antes, 'ga').w
    const org = posicionarGrupos(org0, [
      { grupo: 'ga', x: 0, y: 10 },
      { grupo: 'gb', x: larg + SIZE.laneGap, y: 0 },
      { grupo: '', x: 0, y: 5000 },
    ])
    // Mais duas sessões na A: a faixa alarga além do x da B.
    const mais = [sessao('c'), sessao('d')]
    let org2 = org
    for (const s of mais) org2 = moverSessao(org2, s.key, 'ga')
    const g = buildGraph(snap([...um, ...mais]), { ...opts, organizacao: org2 })
    const a = area(g, 'ga')
    expect(a.w).toBeGreaterThan(larg)
    expect(a).toMatchObject({ x: 0, y: 10 })
    expect(area(g, 'gb')).toMatchObject({ x: a.x + a.w + SIZE.laneGap, y: 0 })
    expect(lugarDoGrupo(org2, 'ga')).toEqual({ x: 0, y: 10 })
    expect(lugarDoGrupo(org2, 'gb')).toEqual({ x: larg + SIZE.laneGap, y: 0 })
    semSobreposicao(g.areas)
  })
})

describe('o grupo arrastado', () => {
  const gov = { x: 0, y: 0, w: 900, h: 600 }
  const g = SIZE.laneGap

  it('cada eixo gruda na linha de um vizinho que está a até o limite', () => {
    // Quase logo à direita da Governança, um pouco abaixo do topo dela.
    expect(encaixarGrupo({ x: 900 + g + 8, y: 10, w: 500, h: 300 }, [gov], 12)).toEqual({ x: 900 + g, y: 0 })
    // A base com a base (e a horizontal longe de tudo, sem encaixe).
    expect(encaixarGrupo({ x: 1500, y: 305, w: 500, h: 300 }, [gov], 12)).toEqual({ x: 1500, y: 300 })
    // Logo embaixo, com a esquerda alinhada.
    expect(encaixarGrupo({ x: -7, y: 600 + g - 4, w: 500, h: 300 }, [gov], 12)).toEqual({ x: 0, y: 600 + g })
    // A direita com a direita.
    expect(encaixarGrupo({ x: 403, y: 2000, w: 500, h: 300 }, [gov], 12)).toEqual({ x: 400, y: 2000 })
    // Logo à esquerda e logo em cima.
    expect(encaixarGrupo({ x: -500 - g + 5, y: -300 - g - 5, w: 500, h: 300 }, [gov], 12)).toEqual({ x: -500 - g, y: -300 - g })
  })

  it('fora do limite não gruda; com dois vizinhos, vale a linha mais perto', () => {
    expect(encaixarGrupo({ x: 900 + g + 24, y: 20, w: 500, h: 300 }, [gov], 12)).toEqual({ x: 900 + g + 24, y: 20 })
    const outro = { x: 2000, y: 10, w: 300, h: 300 }
    expect(encaixarGrupo({ x: 1500, y: 4, w: 500, h: 300 }, [gov, outro], 12)).toEqual({ x: 1500, y: 0 })
    expect(encaixarGrupo({ x: 1500, y: 8, w: 500, h: 300 }, [gov, outro], 12)).toEqual({ x: 1500, y: 10 })
  })

  it('solto por cima de outro, é ele que vai para o lado livre mais perto (também acima e à esquerda)', () => {
    const c = { w: 500, h: 300 }
    // Sem sobreposição: não mexe.
    expect(lugarLivre({ x: 1000, y: 0, ...c }, [gov])).toEqual({ x: 1000, y: 0 })
    // 10 px por cima do topo: vai para cima, no mesmo x.
    expect(lugarLivre({ x: 200, y: -c.h + 10, ...c }, [gov])).toEqual({ x: 200, y: -c.h - g })
    // 10 px por cima da esquerda: vai para a esquerda, no mesmo y.
    expect(lugarLivre({ x: -c.w + 10, y: 150, ...c }, [gov])).toEqual({ x: -c.w - g, y: 150 })
    // Mais perto da direita: vai para a direita. Mais perto de baixo: vai para baixo.
    expect(lugarLivre({ x: 700, y: 100, ...c }, [gov])).toEqual({ x: 900 + g, y: 100 })
    expect(lugarLivre({ x: 100, y: 400, ...c }, [gov])).toEqual({ x: 100, y: 600 + g })
    // Em cadeia: o lado mais perto está ocupado pelo vizinho, então fica com o mais perto que está livre.
    const vizinho = { x: 900 + g, y: 0, w: 500, h: 600 }
    const solto = lugarLivre({ x: 700, y: 100, ...c }, [gov, vizinho])
    for (const o of [gov, vizinho]) {
      expect(solto.x < o.x + o.w && o.x < solto.x + c.w && solto.y < o.y + o.h && o.y < solto.y + c.h).toBe(false)
    }
    // A direita está ocupada pelo vizinho; acima (400 + g de distância) é mais perto que abaixo (500 + g).
    expect(solto).toEqual({ x: 700, y: -c.h - g })
  })

  it('a faixa anda inteira (ela, os cards, os agentes e as ligações), e o resto fica igual', () => {
    const agentes = [{ id: 'r', parentId: null, description: 'r', agentType: 'Explore', status: 'done' as const, startedAt: 1, updatedAt: 2, depth: 1 }]
    const grafo = buildGraph(snap([{ ...sessao('a'), agents: agentes }, sessao('b'), sessao('c'), sessao('d')]), { ...opts, organizacao: doisGrupos() })
    const a = area(grafo, 'gov')
    const movido = deslocarGrupo(grafo, 'gov', a.x + 300, a.y - 40)
    const daGov = new Set(['g:gov', ...grafo.porSessao.get('a')!.nodes, ...grafo.porSessao.get('b')!.nodes])
    const antes = new Map(grafo.nodes.map((n) => [n.id, n]))
    for (const n of movido.nodes) {
      const velho = antes.get(n.id)!
      if (daGov.has(n.id)) {
        expect(n.position).toEqual({ x: velho.position.x + 300, y: velho.position.y - 40 })
        expect(n.className).toBe('is-arrastando')
        expect(n.zIndex).toBeGreaterThan(velho.zIndex ?? 0)
        expect(n.data).toBe(velho.data)
      } else expect(n).toBe(velho)
    }
    const ligacoesDaGov = new Set(grafo.porSessao.get('a')!.edges)
    expect(ligacoesDaGov.size).toBe(1)
    for (const e of movido.edges) {
      if (ligacoesDaGov.has(e.id)) expect(e.className).toBe('is-arrastando')
      else expect(e).toBe(grafo.edges.find((v) => v.id === e.id))
    }
    // O "sem grupo" também anda inteiro; um grupo que não está no mapa não muda nada.
    const semGrupo = deslocarGrupo(grafo, SEM_GRUPO, 0, 5000)
    expect(semGrupo.nodes.find((n) => n.id === 's:d')!.position.y).toBe(grafo.caixas.get('d')!.y + 5000 - area(grafo, SEM_GRUPO).y)
    expect(deslocarGrupo(grafo, 'sumiu', 0, 0)).toBe(grafo)
  })
})

describe('soltar o grupo', () => {
  const areas = (): AreaDoGrupo[] => [
    { id: 'gov', x: 0, y: 0, w: 900, h: 600 },
    { id: 'pes', x: 0, y: 700, w: 500, h: 300 },
    { id: SEM_GRUPO, x: 1000, y: 0, w: 400, h: 300 },
  ]

  it('no automático, grava o canto de agora das outras faixas e o lugar novo da solta', () => {
    const org = soltarGrupo(doisGrupos(), areas(), 'pes', { x: 2000, y: 50 })
    expect(org.lugaresDosGrupos).toEqual({ gov: { x: 0, y: 0 }, '': { x: 1000, y: 0 }, pes: { x: 2000, y: 50 } })
  })

  it('um grupo sem lugar ganha o canto onde está; o que tem lugar mantém o gravado', () => {
    const marcado = posicionarGrupos(doisGrupos(), [{ grupo: 'gov', x: -300, y: 40 }])
    const org = soltarGrupo(marcado, areas(), 'pes', { x: 5, y: 6 })
    // A "gov" está desenhada em (0, 0), mas o gravado (-300, 40) fica.
    expect(org.lugaresDosGrupos).toEqual({ gov: { x: -300, y: 40 }, '': { x: 1000, y: 0 }, pes: { x: 5, y: 6 } })
  })

  it('o "sem grupo" é gravado na chave vazia', () => {
    const org = soltarGrupo(doisGrupos(), areas(), SEM_GRUPO, { x: 7, y: 8 })
    expect(org.lugaresDosGrupos?.['']).toEqual({ x: 7, y: 8 })
    expect(org.lugaresDosGrupos).not.toHaveProperty(SEM_GRUPO)
  })
})
