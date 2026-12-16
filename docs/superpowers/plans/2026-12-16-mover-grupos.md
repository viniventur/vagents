# Mover os grupos no mapa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No mapa do vAgents, arrastar um grupo inteiro (a faixa com todos os cards) pelo cabeçalho e
deixá-lo em qualquer lugar. Por exemplo, o "Sem grupo" ao lado direito do "Governança".

**Architecture:** O lugar de cada grupo fica no `organizacao.json`, num campo novo, `lugaresDosGrupos`.
O `buildGraph` põe cada faixa no seu lugar, com a largura dos seus cards. Os cards continuam contando a
posição a partir do canto da faixa, então vão junto com ela. O arraste segue o modelo do arraste de card
(`iniciarArraste`): um `deslocarGrupo` move a faixa e os cards no desenho, quadro a quadro; o
`encaixarGrupo` gruda nos vizinhos; e, ao soltar, o `lugarLivre` impede que um grupo fique por cima de
outro.

**Tech Stack:** React 19, @xyflow/react 12, TypeScript 7 (estrito), Vitest 5, Tauri 2. Os ícones vêm de
`@phosphor-icons/react`.

**Spec:** `docs/superpowers/specs/2026-12-16-mover-grupos-design.md`

## Global Constraints

- Nomes, comentários e textos da tela em português, no estilo do projeto: frases curtas, sem jargão, com
  "você".
- Nenhuma dependência nova.
- O TypeScript é estrito, com `noUnusedLocals`, `noUnusedParameters` e `noUncheckedIndexedAccess`. O
  `pnpm typecheck` tem de passar ao fim de cada tarefa.
- As funções de `src/lib/organizacao.ts` são puras: cada uma devolve uma organização nova.
- No `lugaresDosGrupos`, a chave é o id do grupo, ou `""` para o "Sem grupo". No layout, o "Sem grupo" é
  `SEM_GRUPO` (`'__sem-grupo__'`).
- O encaixe é de 12 px de tela: `ENCAIXE_PX = 12`, dividido pelo zoom.
- A largura mínima de um grupo é `SIZE.faixaMin = 560`.
- O espaço entre grupos é `SIZE.laneGap` (36).
- Tudo vai na branch `feat/mover-grupos`, sem push.
- Cada commit termina com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- O mapa da arquitetura (`docs/arquitetura.json`) não muda: a mudança não traz serviço, porta nem
  dependência nova.

## Os arquivos

| Arquivo | O que muda |
| --- | --- |
| `src/lib/organizacao.ts` | O campo `lugaresDosGrupos`: ler, marcar, tirar, apagar junto com o grupo. |
| `src/layout.ts` | As faixas com lugar e largura próprios, o encaixe, o lugar livre e o `deslocarGrupo`. |
| `src/nodes.tsx` | O cabeçalho da faixa arrasta o grupo; as setas somem com os grupos arrumados à mão. |
| `src/App.tsx` | O arraste do grupo e o menu do Reorganizar. |
| `src/styles/index.css` | A mãozinha no cabeçalho e a faixa "levantada" durante o arraste. |
| `test/grupos-no-mapa.test.ts` (novo) | Os testes da feature. |
| `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | A versão 0.8.0. |
| `CHANGELOG.md`, `docs/release-0.8.0.md` (novo), `README.md` | A documentação. |

---

### Task 1: O lugar dos grupos na organização

**Files:**
- Modify: `src/lib/organizacao.ts`
- Test: `test/grupos-no-mapa.test.ts` (novo)

**Interfaces:**
- Produces:
  - `interface LugarDoGrupo { x: number; y: number }`
  - `Organizacao.lugaresDosGrupos?: Record<string, LugarDoGrupo>`
  - `posicionarGrupos(org: Organizacao, lugares: { grupo: string; x: number; y: number }[]): Organizacao`
  - `lugarDoGrupo(org: Organizacao, grupo: string): LugarDoGrupo | null`
  - `temGruposArrumados(org: Organizacao): boolean`
  - `reorganizarGrupos(org: Organizacao): Organizacao`

  Em todos eles, `grupo` é o id do grupo, ou `""` para o "Sem grupo".

- [ ] **Step 1: Escrever os testes que falham**

Crie `test/grupos-no-mapa.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  VAZIA,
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

/** Governança com "a" e "b", Pessoal com "c"; "d" fica sem grupo. */
const doisGrupos = (): Organizacao => {
  let org = criarGrupo(VAZIA, 'Governança', 'gov').org
  org = criarGrupo(org, 'Pessoal', 'pes').org
  org = moverSessao(org, 'a', 'gov')
  org = moverSessao(org, 'b', 'gov')
  return moverSessao(org, 'c', 'pes')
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
```

- [ ] **Step 2: Rodar os testes e ver que falham**

Run: `pnpm vitest run test/grupos-no-mapa.test.ts`

Expected: FAIL, com `posicionarGrupos is not a function` (ou equivalente) e os outros testes falhando
pelos nomes que ainda não existem.

- [ ] **Step 3: Implementar em `src/lib/organizacao.ts`**

3a. Logo depois da interface `Posicao`, acrescente:

```ts
/** Onde você deixou um grupo no mapa: o canto de cima, à esquerda, da faixa dele, em pixels do canvas. */
export interface LugarDoGrupo {
  x: number
  y: number
}
```

3b. Na interface `Organizacao`, depois de `pastas`, acrescente o campo:

```ts
  /**
   * Onde você deixou cada grupo no mapa, pelo id do grupo ("" para "sem grupo"). Sem nenhum, as faixas
   * ficam empilhadas, no automático; com algum, cada uma fica no seu lugar.
   */
  lugaresDosGrupos?: Record<string, LugarDoGrupo>
```

3c. No `normalizar`, troque a última linha (`return { versao: 1, grupos, sessoes, pastas }`) por:

```ts
  // O lugar de cada grupo no mapa ("" é o "sem grupo", que só existe enquanto houver grupos).
  const lugaresDosGrupos: Record<string, LugarDoGrupo> = {}
  if (grupos.length > 0 && o.lugaresDosGrupos && typeof o.lugaresDosGrupos === 'object') {
    for (const [id, p] of Object.entries(o.lugaresDosGrupos as Record<string, Record<string, unknown> | null>)) {
      if ((id !== '' && !ids.has(id)) || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
      lugaresDosGrupos[id] = { x: Math.round(p.x as number), y: Math.round(p.y as number) }
    }
  }
  return comLugares({ versao: 1, grupos, sessoes, pastas }, lugaresDosGrupos)
```

3d. Logo depois do `normalizar`, acrescente o auxiliar:

```ts
/** A organização com estes lugares dos grupos; sem nenhum, o campo sai (e as faixas voltam ao automático). */
function comLugares(org: Organizacao, lugares: Record<string, LugarDoGrupo>): Organizacao {
  const { lugaresDosGrupos: _antigos, ...resto } = org
  return Object.keys(lugares).length > 0 ? { ...resto, lugaresDosGrupos: lugares } : resto
}
```

3e. Troque o `apagarGrupo` inteiro por:

```ts
/**
 * Some com o grupo: as sessões dele voltam para "sem grupo" (no automático), e as regras de pasta e o lugar
 * dele no mapa somem. Sem nenhum grupo, o lugar do "sem grupo" some também.
 */
export function apagarGrupo(org: Organizacao, id: string): Organizacao {
  const sessoes: Record<string, AjusteDaSessao> = {}
  for (const [chave, ajuste] of Object.entries(org.sessoes)) {
    const { grupo, posicao, ...resto } = ajuste
    const novo: AjusteDaSessao = { ...resto }
    if (grupo !== undefined && grupo !== id) novo.grupo = grupo
    if (posicao && posicao.grupo !== id) novo.posicao = posicao
    if (Object.keys(novo).length) sessoes[chave] = novo
  }
  const pastas = Object.fromEntries(Object.entries(org.pastas).filter(([, g]) => g !== id))
  const grupos = org.grupos.filter((g) => g.id !== id)
  const lugares = grupos.length === 0 ? {} : Object.fromEntries(Object.entries(org.lugaresDosGrupos ?? {}).filter(([g]) => g !== id))
  return comLugares({ ...org, grupos, sessoes, pastas }, lugares)
}
```

3f. Troque o comentário do `reorganizar` por:
`/** Volta todos os cards para a organização automática (o "Só os cards" do Reorganizar); os grupos ficam onde estão. */`.
Logo depois da função, acrescente:

```ts
/** Marca o lugar dos grupos no mapa (o grupo de cada um: o id, ou "" para "sem grupo"). */
export function posicionarGrupos(org: Organizacao, lugares: { grupo: string; x: number; y: number }[]): Organizacao {
  if (lugares.length === 0) return org
  const novos = { ...org.lugaresDosGrupos }
  for (const l of lugares) novos[l.grupo] = { x: Math.round(l.x), y: Math.round(l.y) }
  return comLugares(org, novos)
}

/** O lugar marcado do grupo no mapa (o id, ou "" para "sem grupo"), se houver. */
export function lugarDoGrupo(org: Organizacao, grupo: string): LugarDoGrupo | null {
  return org.lugaresDosGrupos?.[grupo] ?? null
}

/** Algum grupo foi arrumado à mão no mapa? */
export function temGruposArrumados(org: Organizacao): boolean {
  return Object.keys(org.lugaresDosGrupos ?? {}).length > 0
}

/** Volta os grupos para o automático (empilhados); os cards ficam onde estão dentro de cada um. */
export function reorganizarGrupos(org: Organizacao): Organizacao {
  return temGruposArrumados(org) ? comLugares(org, {}) : org
}
```

- [ ] **Step 4: Rodar os testes e ver que passam**

Run: `pnpm vitest run test/grupos-no-mapa.test.ts test/organizacao.test.ts test/posicoes.test.ts`

Expected: PASS em todos.

Run: `pnpm typecheck`

Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/organizacao.ts test/grupos-no-mapa.test.ts
git commit -m "feat: o lugar de cada grupo no mapa, no organizacao.json

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: As faixas no seu lugar, com a largura dos seus cards

**Files:**
- Modify: `src/layout.ts`
- Test: `test/grupos-no-mapa.test.ts`

**Interfaces:**
- Consumes (Task 1): `lugarDoGrupo`, `posicionarGrupos`
- Produces:
  - `SIZE.faixaMin = 560`
  - `LaneNodeData.livre: boolean`
  - `afastar(cards, folga = SIZE.folga)`
  - As `areas` do `Graph` passam a ter o `x` e a largura de cada faixa. O tipo `AreaDoGrupo` não muda:
    `{ id, x, y, w, h }`.

- [ ] **Step 1: Escrever os testes que falham**

Em `test/grupos-no-mapa.test.ts`, troque o bloco de imports e as constantes do topo (até o `doisGrupos`,
inclusive) por:

```ts
import { describe, expect, it } from 'vitest'
import type { SessionView, Snapshot } from '../shared/model.ts'
import { SEM_GRUPO, SIZE, areaNoPonto, buildGraph, type AreaDoGrupo, type Graph } from '../src/layout.ts'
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
```

No fim do arquivo, acrescente:

```ts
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
})
```

- [ ] **Step 2: Rodar os testes e ver que falham**

Run: `pnpm vitest run test/grupos-no-mapa.test.ts`

Expected: os testes de `as faixas dos grupos no mapa` falham. Hoje a largura é a do mapa todo, o
`SIZE.faixaMin` não existe, o `livre` é `undefined` e as posições marcadas são ignoradas. Os testes da
Task 1 continuam passando.

- [ ] **Step 3: Implementar em `src/layout.ts`**

3a. No import de `./lib/organizacao.ts`, acrescente `lugarDoGrupo` (em ordem alfabética, depois de
`grupoDaSessao`).

3b. No `SIZE`, depois de `laneEmpty`, acrescente:

```ts
  /** A largura mínima de um grupo: a do cabeçalho (recolher, cor, nome, total, contagens e ações). */
  faixaMin: 560,
```

3c. No `LaneNodeData`, depois de `ultimo: boolean`, acrescente:

```ts
  /** Os grupos estão arrumados à mão no mapa: lá, as setas de subir e descer não mudariam nada. */
  livre: boolean
```

3d. No `buildGraph`, troque o bloco `} else { ... }`, do `const porGrupo` até o
`totalH = y - SIZE.laneGap`, por:

```ts
  } else {
    const porGrupo = new Map<string, Box[]>()
    for (const box of boxes) {
      const id = grupoDaSessao(org, box.s) ?? SEM_GRUPO
      const lista = porGrupo.get(id)
      if (lista) lista.push(box)
      else porGrupo.set(id, [box])
    }
    // Dentro de uma faixa, nada fica antes do canto do miolo (por cima do cabeçalho ou fora dela).
    const naFaixa = (s: SessionView) => {
      const p = posicaoDaSessao(org, s)
      return p && { x: Math.max(0, p.x), y: Math.max(0, p.y) }
    }
    const faixas = [...org.grupos, null].map((grupo: Grupo | null) => {
      const id = grupo?.id ?? SEM_GRUPO
      const doGrupo = porGrupo.get(id) ?? []
      const arranjo = grupo?.recolhido || doGrupo.length === 0 ? null : arranjar(doGrupo, naFaixa, rowLimit)
      const miolo = grupo?.recolhido ? 0 : arranjo ? arranjo.maxY + SIZE.lanePad : SIZE.laneEmpty
      // Cada grupo com a largura dos seus cards, para caberem lado a lado; nunca menos que a do cabeçalho.
      const w = Math.max(SIZE.faixaMin, (arranjo?.maxX ?? 0) + 2 * SIZE.lanePad)
      return { grupo, id, doGrupo, arranjo, w, h: SIZE.laneHead + miolo }
    })
    const { livres, lugares } = arrumarFaixas(faixas, (id) => lugarDoGrupo(org, id === SEM_GRUPO ? '' : id))
    faixas.forEach(({ grupo, id, doGrupo, arranjo, w, h }, i) => {
      const { x, y } = lugares.get(id) ?? { x: 0, y: 0 }
      const contagem: StatusCounts = { waiting: 0, running: 0, shell: 0, idle: 0, ended: 0 }
      for (const b of doGrupo) contagem[b.s.status]++
      const origem = { x: x + SIZE.lanePad, y: y + SIZE.laneHead }
      if (!grupo?.recolhido) origens.set(id, origem)
      if (arranjo) {
        for (const p of arranjo.placed) sessionNode(p.box, id, origem.x + p.x, origem.y + p.y)
        if (arranjo.manual) manuais.add(id)
      }
      nodes.push({
        id: laneNodeId(id),
        type: 'lane',
        position: { x, y },
        data: {
          grupo,
          contagem,
          total: doGrupo.length,
          alvo: false,
          editando: grupo !== null && opts.editandoGrupo === grupo.id,
          primeiro: i === 0,
          ultimo: i === org.grupos.length - 1,
          livre: livres,
        },
        width: w,
        height: h,
        zIndex: 0,
      })
      areas.push({ id, x, y, w, h })
    })
    const minX = Math.min(...areas.map((a) => a.x))
    const minY = Math.min(...areas.map((a) => a.y))
    totalW = Math.max(...areas.map((a) => a.x + a.w)) - minX
    totalH = Math.max(...areas.map((a) => a.y + a.h)) - minY
  }
```

3e. Troque o `afastar` inteiro por (a única mudança é o parâmetro `folga`):

```ts
/**
 * Tira as sobreposições sem mudar a ordem: de cima para baixo, o card que encosta num dos anteriores anda
 * para o lado (se estava mais à direita dele do que abaixo) ou para baixo, deixando `folga` entre os dois.
 * Assim o card que cresce empurra o vizinho de baixo, ou o do lado, e o card solto por cima de outro se
 * encaixa ao lado ou embaixo dele. As faixas dos grupos usam o mesmo, com o espaço entre grupos.
 */
export function afastar<T extends { x: number; y: number; box: { w: number; h: number } }>(cards: T[], folga: number = SIZE.folga): T[] {
  const ordem = cards.map((c) => ({ ...c })).sort((a, b) => a.y - b.y || a.x - b.x)
  const prontos: T[] = []
  for (const c of ordem) {
    for (let volta = 0; volta < 500; volta++) {
      const o = prontos.find((p) => c.x < p.x + p.box.w && p.x < c.x + c.box.w && c.y < p.y + p.box.h && p.y < c.y + c.box.h)
      if (!o) break
      if (c.x - o.x > c.y - o.y) c.x = o.x + o.box.w + folga
      else c.y = o.y + o.box.h + folga
    }
    prontos.push(c)
  }
  return prontos
}
```

3f. Logo depois do `afastar`, acrescente:

```ts
/**
 * Onde fica cada faixa (pelo id). Sem nenhum grupo arrumado à mão, ficam empilhadas a partir de (0, 0), na
 * ordem dada. Com algum, cada uma fica no seu lugar. As que não têm lugar (um grupo novo) vão embaixo de
 * todas, alinhadas à esquerda da mais à esquerda, uma embaixo da outra. E a faixa que cresceu empurra a
 * vizinha (o afastar, com o espaço entre grupos), sem mudar o lugar gravado.
 */
function arrumarFaixas(
  faixas: { id: string; w: number; h: number }[],
  lugarDe: (id: string) => { x: number; y: number } | null,
): { livres: boolean; lugares: Map<string, { x: number; y: number }> } {
  const empilhar = (lista: typeof faixas, x: number, y0: number) => {
    let y = y0
    return lista.map((f) => {
      const lugar = { id: f.id, box: f, x, y }
      y += f.h + SIZE.laneGap
      return lugar
    })
  }
  const marcadas = faixas.flatMap((f) => {
    const p = lugarDe(f.id)
    return p ? [{ id: f.id, box: f, x: p.x, y: p.y }] : []
  })
  if (marcadas.length === 0) {
    return { livres: false, lugares: new Map(empilhar(faixas, 0, 0).map((l) => [l.id, { x: l.x, y: l.y }])) }
  }
  const soltas = faixas.filter((f) => !marcadas.some((m) => m.id === f.id))
  const x0 = Math.min(...marcadas.map((m) => m.x))
  const y0 = Math.max(...marcadas.map((m) => m.y + m.box.h)) + SIZE.laneGap
  const todas = afastar([...marcadas, ...empilhar(soltas, x0, y0)], SIZE.laneGap)
  return { livres: true, lugares: new Map(todas.map((l) => [l.id, { x: l.x, y: l.y }])) }
}
```

- [ ] **Step 4: Rodar os testes e ver que passam**

Run: `pnpm vitest run`

Expected: PASS em todos, inclusive os de antes (`test/layout.test.ts` e `test/posicoes.test.ts`, que
conferem as faixas empilhadas e o card dentro da faixa).

Run: `pnpm typecheck`

Expected: sem erros. O `livre` é novo no `LaneNodeData`, mas só o `buildGraph` monta esse dado, e o
`LaneNode` ainda não o lê.

- [ ] **Step 5: Commit**

```bash
git add src/layout.ts test/grupos-no-mapa.test.ts
git commit -m "feat: as faixas dos grupos no lugar marcado, com a largura dos seus cards

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: O encaixe, o lugar livre e o grupo que anda inteiro

**Files:**
- Modify: `src/layout.ts`
- Test: `test/grupos-no-mapa.test.ts`

**Interfaces:**
- Consumes (Task 2): `Graph.areas` com o `x` de cada faixa.
- Produces:
  - `interface Retangulo { x: number; y: number; w: number; h: number }`, e o `AreaDoGrupo` passa a ser
    `interface AreaDoGrupo extends Retangulo { id: string }`
  - `encaixarGrupo(caixa: Retangulo, outras: Retangulo[], limite: number): { x: number; y: number }`
  - `lugarLivre(caixa: Retangulo, outras: Retangulo[], espaco?: number): { x: number; y: number }`, com
    o padrão `SIZE.laneGap`
  - `deslocarGrupo(graph: Graph, id: string, x: number, y: number): Graph`. O `id` é o do grupo, ou
    `SEM_GRUPO`.

- [ ] **Step 1: Escrever os testes que falham**

Em `test/grupos-no-mapa.test.ts`, troque o import de `../src/layout.ts` por:

```ts
import {
  SEM_GRUPO,
  SIZE,
  areaNoPonto,
  buildGraph,
  deslocarGrupo,
  encaixarGrupo,
  lugarLivre,
  type AreaDoGrupo,
  type Graph,
} from '../src/layout.ts'
```

No fim do arquivo, acrescente:

```ts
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

  it('solto por cima de outro, é ele que sai: para o lado ou para baixo, até não sobrepor nenhum', () => {
    expect(lugarLivre({ x: 1000, y: 0, w: 500, h: 300 }, [gov])).toEqual({ x: 1000, y: 0 })
    // Mais à direita do que abaixo: vai para a direita.
    expect(lugarLivre({ x: 700, y: 100, w: 500, h: 300 }, [gov])).toEqual({ x: 900 + g, y: 100 })
    // Mais abaixo do que à direita: vai para baixo.
    expect(lugarLivre({ x: 100, y: 400, w: 500, h: 300 }, [gov])).toEqual({ x: 100, y: 600 + g })
    // Em cadeia: saindo de um, não fica por cima do outro.
    const vizinho = { x: 900 + g, y: 0, w: 500, h: 600 }
    expect(lugarLivre({ x: 700, y: 100, w: 500, h: 300 }, [gov, vizinho])).toEqual({ x: 900 + g, y: 600 + g })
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
```

- [ ] **Step 2: Rodar os testes e ver que falham**

Run: `pnpm vitest run test/grupos-no-mapa.test.ts`

Expected: FAIL em `o grupo arrastado`, com `encaixarGrupo is not a function` e semelhantes.

- [ ] **Step 3: Implementar em `src/layout.ts`**

3a. Troque a interface `AreaDoGrupo` (e o comentário dela) por:

```ts
/** Um retângulo do canvas: a área de um grupo, por exemplo. */
export interface Retangulo {
  x: number
  y: number
  w: number
  h: number
}

/** A área de uma faixa no canvas, para saber onde a sessão arrastada foi solta. */
export interface AreaDoGrupo extends Retangulo {
  id: string
}
```

3b. Troque o `deslocarSessao` inteiro (com o comentário dele) por estas três funções:

```ts
/** Os nós e as ligações dados andam (dx, dy) e ficam por cima do resto, sem transição; o resto continua igual. */
function moverJuntos(graph: Graph, nos: Set<string>, ligacoes: Set<string>, dx: number, dy: number): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) =>
      nos.has(n.id)
        ? ({ ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, zIndex: (n.zIndex ?? 0) + 10, className: 'is-arrastando' } as FlowNode)
        : n,
    ),
    edges: graph.edges.map((e) => {
      if (!ligacoes.has(e.id)) return e
      const r = e.data?.route
      const data = e.data && r ? { ...e.data, route: { lane0: r.lane0 + dx, busY: r.busY + dy, laneK: r.laneK === null ? null : r.laneK + dx } } : e.data
      return { ...e, data, zIndex: (e.zIndex ?? 0) + 10, className: 'is-arrastando' }
    }),
  }
}

/**
 * O card da sessão `chave` com o canto em (x, y), enquanto você o arrasta: os nós e as ligações dele
 * andam juntos e ficam por cima dos outros; o resto do desenho continua igual (os mesmos objetos).
 * A classe is-arrastando tira a transição deles: o card fica colado no ponteiro.
 */
export function deslocarSessao(graph: Graph, chave: string, x: number, y: number): Graph {
  const caixa = graph.caixas.get(chave)
  const dela = graph.porSessao.get(chave)
  if (!caixa || !dela) return graph
  return moverJuntos(graph, new Set(dela.nodes), new Set(dela.edges), x - caixa.x, y - caixa.y)
}

/**
 * A faixa do grupo `id` (o id, ou SEM_GRUPO) com o canto em (x, y), enquanto você a arrasta: ela, os cards
 * dela, os agentes e as ligações andam juntos e ficam por cima dos outros grupos; o resto do desenho
 * continua igual (os mesmos objetos). A classe is-arrastando tira a transição: a faixa fica colada no ponteiro.
 */
export function deslocarGrupo(graph: Graph, id: string, x: number, y: number): Graph {
  const area = graph.areas.find((a) => a.id === id)
  if (!area) return graph
  const nos = new Set([laneNodeId(id)])
  const ligacoes = new Set<string>()
  for (const [chave, caixa] of graph.caixas) {
    if (caixa.grupo !== id) continue
    for (const n of graph.porSessao.get(chave)?.nodes ?? []) nos.add(n)
    for (const e of graph.porSessao.get(chave)?.edges ?? []) ligacoes.add(e)
  }
  return moverJuntos(graph, nos, ligacoes, x - area.x, y - area.y)
}

/**
 * O encaixe do grupo arrastado (`caixa`, já no lugar do ponteiro) nos outros: cada eixo, sozinho, gruda na
 * linha mais próxima que estiver a até `limite` pixels do canvas. Na horizontal, as linhas são: esquerda com
 * esquerda, direita com direita, logo à direita e logo à esquerda do outro. Na vertical: topo com topo, base
 * com base, logo embaixo e logo em cima. "Logo ao lado" deixa o espaço de sempre entre grupos (SIZE.laneGap).
 */
export function encaixarGrupo(caixa: Retangulo, outras: Retangulo[], limite: number): { x: number; y: number } {
  const g = SIZE.laneGap
  const grudar = (atual: number, linhas: number[]) => {
    let melhor = atual
    let distancia = Infinity
    for (const l of linhas) {
      const d = Math.abs(l - atual)
      if (d <= limite && d < distancia) {
        melhor = l
        distancia = d
      }
    }
    return melhor
  }
  return {
    x: grudar(caixa.x, outras.flatMap((o) => [o.x, o.x + o.w - caixa.w, o.x + o.w + g, o.x - caixa.w - g])),
    y: grudar(caixa.y, outras.flatMap((o) => [o.y, o.y + o.h - caixa.h, o.y + o.h + g, o.y - caixa.h - g])),
  }
}

/**
 * Onde o grupo solto fica sem cair por cima de nenhum outro: os outros não andam, ele sim. Como no afastar,
 * ele vai para a direita do que está embaixo dele (se estava mais à direita dele do que abaixo) ou para
 * baixo, com `espaco` entre os dois, até não sobrepor nenhum.
 */
export function lugarLivre(caixa: Retangulo, outras: Retangulo[], espaco: number = SIZE.laneGap): { x: number; y: number } {
  const c = { ...caixa }
  for (let volta = 0; volta < 500; volta++) {
    const o = outras.find((r) => c.x < r.x + r.w && r.x < c.x + c.w && c.y < r.y + r.h && r.y < c.y + c.h)
    if (!o) break
    if (c.x - o.x > c.y - o.y) c.x = o.x + o.w + espaco
    else c.y = o.y + o.h + espaco
  }
  return { x: c.x, y: c.y }
}
```

- [ ] **Step 4: Rodar os testes e ver que passam**

Run: `pnpm vitest run`

Expected: PASS em todos, inclusive o `o card arrastado` de `test/posicoes.test.ts`, que confere o
`deslocarSessao` depois da troca pelo `moverJuntos`.

Run: `pnpm typecheck`

Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/layout.ts test/grupos-no-mapa.test.ts
git commit -m "feat: o encaixe do grupo arrastado, o lugar livre e a faixa que anda inteira

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: O arraste pelo cabeçalho e o menu do Reorganizar

**Files:**
- Modify: `src/nodes.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles/index.css`

**Interfaces:**
- Consumes (Tasks 1 a 3):
  - de `src/lib/organizacao.ts`: `posicionarGrupos`, `lugarDoGrupo`, `temGruposArrumados`,
    `reorganizarGrupos`, `reorganizar`, `temPosicoes`, `type Organizacao`;
  - de `src/layout.ts`: `deslocarGrupo`, `encaixarGrupo`, `lugarLivre`, `SEM_GRUPO`, `LaneNodeData.livre`.
- Produces:
  - `Acoes.arrastarGrupo(id: string, e: ReactPointerEvent): void`
  - duas props novas no `CabecalhoDoGrupo`: `setas?: boolean` e `aoArrastar?: (e: ReactPointerEvent) => void`

Esta tarefa é de interface. Não há teste unitário: a lógica está nas Tasks 1 a 3. A conferência é o
`typecheck`, os testes de sempre e o navegador (Step 6).

- [ ] **Step 1: `src/nodes.tsx`**

1a. No import de `./layout.ts`, acrescente `SEM_GRUPO` (antes de `SIZE`).

1b. Na interface `Acoes`, depois de `arrastarCard`, acrescente:

```ts
  /** Começa a arrastar um grupo inteiro pelo cabeçalho da faixa (o id do grupo, ou SEM_GRUPO). */
  arrastarGrupo: (id: string, e: ReactPointerEvent) => void
```

1c. No `CabecalhoDoGrupo`:

- Na desestruturação dos parâmetros, depois de `aoRecolher,`, acrescente `setas = true,` e `aoArrastar,`.
- No tipo, depois de `aoRecolher?: () => void`, acrescente:

```ts
  /** As setas de subir e descer (no mapa, somem quando os grupos estão arrumados à mão). */
  setas?: boolean
  /** Sem ele, o cabeçalho não arrasta o grupo (na lista). */
  aoArrastar?: (e: ReactPointerEvent) => void
```

- Troque a abertura `<header className="faixa-cabeca nopan">` por:

```tsx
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
```

- Envolva os dois botões de subir e descer (os que têm `aria-label="Subir o grupo"` e
  `aria-label="Descer o grupo"`) num `{setas && (<> ... </>)}`. Os dois botões continuam iguais por
  dentro:

```tsx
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
```

1d. No `LaneNode`, no `<CabecalhoDoGrupo ...>`, depois de `aoRecolher={...}`, acrescente:

```tsx
        setas={!data.livre}
        aoArrastar={(e) => acoes.arrastarGrupo(g?.id ?? SEM_GRUPO, e)}
```

- [ ] **Step 2: `src/App.tsx`, os imports, o estado e o desenho**

2a. No import de `@phosphor-icons/react`, acrescente `Cards` (depois de `ArrowsOutLineVertical`) e
`Rows` (depois de `Plus`).

2b. No import de `./layout.ts`, acrescente `deslocarGrupo`, `encaixarGrupo` e `lugarLivre`, em ordem
alfabética.

2c. No import de `./lib/organizacao.ts`:

- acrescente `lugarDoGrupo`, `posicionarGrupos`, `reorganizarGrupos` e `temGruposArrumados`, em ordem
  alfabética;
- acrescente `type Organizacao` junto do `type LugarDosAgentes`.

2d. Depois de `const NOVO_GRUPO = '__novo-grupo__'`, acrescente:

```ts
/** A distância (em pixels da tela) em que o grupo arrastado gruda na linha de um vizinho. */
const ENCAIXE_PX = 12
```

2e. Depois da interface `CardArrastado`, acrescente:

```ts
/** O canto da faixa do grupo arrastado no mapa (o id, ou SEM_GRUPO), em coordenadas do canvas. */
interface GrupoArrastado {
  id: string
  x: number
  y: number
}
```

2f. Em `Tela`, depois de `const [cardArrastado, setCardArrastado] = ...`, acrescente:

```ts
  const [grupoArrastado, setGrupoArrastado] = useState<GrupoArrastado | null>(null)
  /** O menu do Reorganizar: junto de que botão e se veio do teclado. */
  const [menuReorganizar, setMenuReorganizar] = useState<{ rect: DOMRect; botao: HTMLElement; peloTeclado: boolean } | null>(null)
```

2g. Troque o `useMemo` do `graph` (o que chama o `deslocarSessao`) por:

```ts
  const graph = useMemo(() => {
    if (!graphComAlvo) return graphComAlvo
    if (cardArrastado) return deslocarSessao(graphComAlvo, cardArrastado.chave, cardArrastado.x, cardArrastado.y)
    if (grupoArrastado) return deslocarGrupo(graphComAlvo, grupoArrastado.id, grupoArrastado.x, grupoArrastado.y)
    return graphComAlvo
  }, [graphComAlvo, cardArrastado, grupoArrastado])
```

2h. No efeito que vem logo depois do comentário
`// Enquanto você não mexe no canvas, ele acompanha: entra sessão, sai sessão, tudo segue enquadrado.`,
troque:

- o comentário de dentro,
  `// Com uma sessão no meio do arraste, a tela não se mexe (o alvo ficaria fora do lugar).`, por
  `// Com uma sessão ou um grupo no meio do arraste, a tela não se mexe (o alvo ficaria fora do lugar).`;
- a linha `if (!graph || graph.nodes.length === 0 || arrastando) return` por
  `if (!graph || graph.nodes.length === 0 || arrastando || grupoArrastado) return`;
- a lista de dependências por
  `[acompanhar, enquadrarSessao, graph?.boundsKey, rf, arrastando === null, grupoArrastado === null]`.

- [ ] **Step 3: `src/App.tsx`, o `arrastarGrupo`**

Logo depois do `iniciarArraste` (o `useCallback` que termina em
`[rf, criarGrupoCom, mudarOrg, soltarNoMapa]`), acrescente:

```ts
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
      const outras = g0.areas.filter((a) => a.id !== id)
      const marca = (a: string) => (a === SEM_GRUPO ? '' : a)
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
        topo = encaixarGrupo({ ...base, x: base.x + p.x - p0.x, y: base.y + p.y - p0.y }, outras, ENCAIXE_PX / rf.getZoom())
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
        const final = lugarLivre({ ...base, ...topo }, outras)
        if (final.x === base.x && final.y === base.y) return
        // Você arrumou o mapa à mão: a tela para de se reenquadrar sozinha ("Enquadrar tudo" volta).
        setAcompanhar(false)
        mudarOrg((o) => {
          // As faixas sem lugar marcado (todas, no automático; um grupo novo, depois) ficam onde estão, para
          // nada pular de lugar.
          const fixar = outras.filter((a) => !lugarDoGrupo(o, marca(a.id))).map((a) => ({ grupo: marca(a.id), x: a.x, y: a.y }))
          return posicionarGrupos(o, [...fixar, { grupo: marca(id), ...final }])
        })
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
```

No `useMemo<Acoes>`, depois de `arrastarCard,`, acrescente `arrastarGrupo,`. Acrescente
`arrastarGrupo` também à lista de dependências (depois de `arrastarCard`).

- [ ] **Step 4: `src/App.tsx`, o menu do Reorganizar**

4a. Troque `const arrumadoAMao = temPosicoes(org)` por:

```ts
  const cardsArrumados = temPosicoes(org)
  const gruposArrumados = temGruposArrumados(org)
  /** Um item do menu do Reorganizar: muda a organização e volta a acompanhar (a tela se reenquadra). */
  const reorganizarCom = (mudar: (o: Organizacao) => Organizacao) => {
    mudarOrg(mudar)
    setAcompanhar(true)
  }
```

4b. Troque o botão do Reorganizar inteiro (o `<button ...>` com `<MagicWand /> Reorganizar`) por:

```tsx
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
```

4c. Logo depois do bloco `{menuDaJanela && (<Menu ... />)}`, acrescente:

```tsx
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
```

- [ ] **Step 5: `src/styles/index.css`**

5a. Depois da regra `.faixa-cabeca { ... }`, acrescente:

```css
/* No mapa, o grupo arrasta pelo cabeçalho (no nome fica o cursor de texto: o duplo clique renomeia). */
.faixa .faixa-cabeca {
  cursor: grab;
}
```

5b. Na regra `.faixa.is-sem-grupo .faixa-nome`, troque `cursor: default;` por `cursor: inherit;`. Assim o
"Sem grupo", que não se renomeia, mostra a mãozinha.

5c. Depois da regra `.faixa.is-alvo { ... }`, acrescente:

```css
/* O grupo que você está arrastando: por cima dos outros, com a sombra de "levantado", e opaco (o "sem
   grupo" também, que normalmente é transparente). */
.react-flow__node.is-arrastando .faixa {
  box-shadow: var(--sombra-lg);
}
.react-flow__node.is-arrastando .faixa.is-sem-grupo {
  background: var(--faixa);
  border-style: solid;
}
```

- [ ] **Step 6: Conferir**

Run: `pnpm typecheck && pnpm vitest run`

Expected: sem erros, todos os testes passando.

Depois, suba o `pnpm dev` pela skill `vlauncher` e abra `http://localhost:1430/` (a porta fixa do
`vite.config.ts`). Num navegador comum, a tela usa os dados de exemplo (`src/demo.ts`): dois grupos,
"Loja online" e "Pessoal", e o "Sem grupo". Confira:

1. Os grupos aparecem empilhados, cada um com a largura dos seus cards, e as setas de subir e descer
   aparecem.
2. Arraste o "Sem grupo" pelo cabeçalho até a direita do "Loja online". Ao chegar perto, o topo gruda no
   topo dele e a esquerda gruda logo ao lado. A faixa vem com sombra e opaca.
3. Solte: o grupo fica lá, os cards dele também, e as setas somem dos grupos no mapa.
4. Arraste o "Pessoal" e solte por cima do "Loja online": ele sai para o lado ou para baixo, e o "Loja
   online" não se mexe.
5. Comece a arrastar e aperte Esc: o grupo volta.
6. Clique no nome do grupo: nada acontece. O duplo clique renomeia, e os botões de cor, recolher e apagar
   funcionam.
7. O Reorganizar abre o menu. "Só os grupos" empilha de novo e mantém os cards arrumados. "Só os cards" e
   "Tudo" fazem o que dizem. Cada item fica desativado quando não há o que desfazer.
8. Na Lista, as setas continuam e nada mais mudou.
9. Com o grupo mais estreito, o cabeçalho cabe sem cortar as ações. Se cortar, aumente o `SIZE.faixaMin`
   em `src/layout.ts` e rode os testes de novo.

- [ ] **Step 7: Commit**

```bash
git add src/nodes.tsx src/App.tsx src/styles/index.css src/layout.ts
git commit -m "feat: arrastar o grupo inteiro pelo cabeçalho e o Reorganizar com menu

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: A versão 0.8.0 e a documentação

**Files:**
- Modify: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`
- Modify: `CHANGELOG.md`, `README.md`
- Create: `docs/release-0.8.0.md`

- [ ] **Step 1: A versão**

Troque `0.7.0` por `0.8.0` nas quatro linhas:

- `package.json`: `"version": "0.7.0"`;
- `src-tauri/tauri.conf.json`: `"version": "0.7.0"`;
- `src-tauri/Cargo.toml`: `version = "0.7.0"`, na seção `[package]`;
- `src-tauri/Cargo.lock`: `version = "0.7.0"`, logo embaixo de `name = "vagents"`.

Run: `grep -rn '0\.7\.0' package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml && grep -n -A1 'name = "vagents"' src-tauri/Cargo.lock`

Expected: nenhuma linha com `0.7.0` nos três primeiros arquivos, e `version = "0.8.0"` no Cargo.lock.

- [ ] **Step 2: O CHANGELOG**

Em `CHANGELOG.md`, logo depois de `# Mudanças`, acrescente:

```markdown
## 0.8.0 - 2026-12-16

- **Mover os grupos:** no mapa, o grupo inteiro arrasta pelo cabeçalho, com todos os cards, e fica onde
  você o soltar: lado a lado, um embaixo do outro, do jeito que fizer sentido (o "Sem grupo" também).
  Perto de outro grupo, ele se encaixa: topo com topo, base com base, logo ao lado, logo embaixo. Solto
  por cima de outro, é ele que sai para o lado ou para baixo; e o grupo que cresce empurra o vizinho, como
  os cards. O Esc cancela.
- **Cada grupo do tamanho dos seus cards:** a faixa do grupo tinha a largura do mapa todo; agora tem a dos
  cards dela (com um mínimo para o cabeçalho caber), e os grupos pequenos cabem lado a lado.
- **O Reorganizar escolhe o quê:** o botão abre um menu com "Só os cards", "Só os grupos" e "Tudo". Com os
  grupos arrumados à mão, as setas de subir e descer saem do mapa (na lista, continuam e mudam a ordem).
```

- [ ] **Step 3: As notas da versão**

Crie `docs/release-0.8.0.md`:

```markdown
Arraste os grupos inteiros no mapa e deixe cada um onde fizer sentido: o "Sem grupo" ao lado do seu
projeto, os grupos pequenos lado a lado.

**O que mudou desde a 0.7.0**

- **Mover os grupos:** o grupo arrasta pelo cabeçalho, com todos os cards, e fica onde você o soltar (o "Sem grupo" também). Perto de outro grupo, ele se encaixa: topo com topo, logo ao lado, logo embaixo. Solto por cima de outro, é ele que sai; o grupo que cresce empurra o vizinho. O Esc cancela.
- **Cada grupo do tamanho dos seus cards:** a faixa tinha a largura do mapa todo; agora tem a dos cards dela, e os grupos pequenos cabem lado a lado.
- **O Reorganizar escolhe o quê:** "Só os cards", "Só os grupos" ou "Tudo".

**Instalar:** baixe o `vAgents_0.8.0_x64-setup.exe` abaixo e abra. Ele instala só para você, sem pedir administrador. Se uma versão anterior já estiver instalada, instale por cima: os seus grupos, nomes, cores e preferências ficam. O instalador ainda não tem assinatura de código: se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.

**Precisa de:** Windows 10 ou 11 (64 bits) e o Claude Code 2.1 ou mais novo (testado no 2.1.345).
```

- [ ] **Step 4: O README**

4a. Na seção `### Organizar na hora`, troque a frase
`**Reorganizar**, no alto, devolve todos os cards à organização automática.` por:

```markdown
Os grupos também mudam de lugar: arraste o grupo pelo cabeçalho, com todos os cards dele, e deixe-o
ao lado de outro, embaixo, onde quiser (o "Sem grupo" também). Perto de outro grupo, ele se encaixa,
alinhado; solto por cima de outro, ele sai para o lado ou para baixo. Cada grupo tem a largura dos seus
cards, então os pequenos cabem lado a lado. **Reorganizar**, no alto, devolve à organização automática
só os cards, só os grupos ou tudo.
```

4b. Na mesma seção, troque `os botões do grupo sobem, descem, recolhem e apagam.` por
`os botões do grupo sobem, descem, recolhem e apagam (no mapa, as setas saem depois que você arruma os grupos à mão).`.

4c. No mapa dos arquivos, perto do fim do README:

- troque `layout.ts          as caixas, as árvores, os grupos, o "pente" das ligações e os cards arrumados à mão`
  por `layout.ts          as caixas, as árvores, os grupos, o "pente" das ligações e os cards e grupos arrumados à mão`;
- troque `lib/organizacao.ts os grupos, os nomes, as cores, o lugar dos cards e as regras por pasta` por
  `lib/organizacao.ts os grupos, os nomes, as cores, o lugar dos cards e dos grupos e as regras por pasta`.

- [ ] **Step 5: Conferir e fazer o commit**

Run: `pnpm typecheck && pnpm vitest run`

Expected: sem erros, todos os testes passando.

```bash
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock CHANGELOG.md README.md docs/release-0.8.0.md
git commit -m "feat: 0.8.0, mover os grupos no mapa, cada grupo do tamanho dos seus cards e o Reorganizar com menu

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
