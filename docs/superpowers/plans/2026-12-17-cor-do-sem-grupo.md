# A cor do "Sem grupo" — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dar ao "Sem grupo" uma cor escolhida pelo mesmo botão e seletor dos grupos, desenhada como um "Sem grupo" tracejado na cor.

**Architecture:** a cor fica no `organizacao.json` (`corDoSemGrupo`), com funções puras em `src/lib/organizacao.ts`. O mapa (`buildGraph`), a Lista (`montarLista`) e o documento (`montarDocumento`) passam a entregar a cor de cada seção já resolvida (a do grupo ou a do "Sem grupo"), e os componentes só a usam. O seletor de cor ganha o alvo `{ tipo: 'sem-grupo' }`.

**Tech Stack:** React 19, @xyflow/react 12, TypeScript estrito (noUnusedLocals, noUnusedParameters, noUncheckedIndexedAccess), Vitest, CSS em `src/styles/index.css`. Spec: `docs/superpowers/specs/2026-12-16-cor-do-sem-grupo-design.md`.

## Global Constraints

- Nomes, comentários e textos em português, no estilo do projeto (frases curtas, sem jargão).
- A cor é sempre "#rrggbb" minúsculo, validada pelo `normalizarHex` (`src/lib/cor.ts`).
- Com uma cor, o "Sem grupo" continua tracejado e com o nome em itálico; o fundo ganha
  `color-mix(in oklab, cor calc(var(--tom-faixa) / 2), transparent)`; arrastando, fica opaco com
  `color-mix(in oklab, cor var(--tom-faixa), var(--faixa))`; o destaque `is-alvo` continua por cima.
- Sem grupos, a seção única (lista e documento) não leva a cor do "Sem grupo"; a cor fica guardada.
- O JSON exportado e o Markdown não mudam. O Rust e o `docs/arquitetura.json` não mudam.
- Versão 0.8.1 em `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` e na linha do pacote `vagents` do `src-tauri/Cargo.lock`.
- Commits na branch `feat/mover-grupos`, sem push, terminando com a linha Co-Authored-By do ambiente.

---

### Task 1: A cor do "Sem grupo" na organização

**Files:**
- Modify: `src/lib/organizacao.ts` (interface `Organizacao`, `normalizar`, novas funções depois de `definirCorDoGrupo`)
- Test: `test/cor.test.ts`

**Interfaces:**
- Produces:
  - `Organizacao.corDoSemGrupo?: string`
  - `definirCorDoSemGrupo(org: Organizacao, cor: string | null): Organizacao`
  - `corDoSemGrupo(org: Organizacao): string | null`

- [ ] **Step 1: Escrever os testes que falham**

Em `test/cor.test.ts`, acrescente `apagarGrupo`, `corDoSemGrupo` e `definirCorDoSemGrupo` ao import de
`../src/lib/organizacao.ts` (em ordem alfabética, como os outros), e no fim do arquivo:

```ts
describe('a cor do "Sem grupo"', () => {
  it('é guardada, trocada e tirada (null volta à de sempre); um hex inválido não muda nada', () => {
    expect(corDoSemGrupo(VAZIA)).toBeNull()
    const azul = definirCorDoSemGrupo(VAZIA, '#2F6FD0')
    expect(azul.corDoSemGrupo).toBe('#2f6fd0')
    expect(corDoSemGrupo(azul)).toBe('#2f6fd0')
    expect(corDoSemGrupo(definirCorDoSemGrupo(azul, '#abc'))).toBe('#aabbcc')
    expect(definirCorDoSemGrupo(azul, 'azul')).toBe(azul)
    expect('corDoSemGrupo' in definirCorDoSemGrupo(azul, null)).toBe(false)
  })

  it('não se perde quando o último grupo é apagado', () => {
    const org = definirCorDoSemGrupo(criarGrupo(VAZIA, 'Loja', 'loja').org, '#2e9e6a')
    expect(corDoSemGrupo(apagarGrupo(org, 'loja'))).toBe('#2e9e6a')
  })

  it('do arquivo, vale só um hex de verdade, com ou sem grupos', () => {
    expect(normalizar({ grupos: [], sessoes: {}, pastas: {}, corDoSemGrupo: '#7B5CC4' }).corDoSemGrupo).toBe('#7b5cc4')
    for (const ruim of ['vermelho', 12, null, { r: 1 }]) {
      expect('corDoSemGrupo' in normalizar({ grupos: [], sessoes: {}, pastas: {}, corDoSemGrupo: ruim })).toBe(false)
    }
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm vitest run test/cor.test.ts`
Expected: FAIL (`definirCorDoSemGrupo`/`corDoSemGrupo` não existem).

- [ ] **Step 3: Implementar**

Em `src/lib/organizacao.ts`, na interface `Organizacao`, logo depois de `lugaresDosGrupos?: ...`:

```ts
  /** A cor do quadro do "sem grupo" ("#rrggbb"); sem ela, a de sempre. Fica guardada mesmo sem grupos. */
  corDoSemGrupo?: string
```

No fim do `normalizar`, troque o `return` por:

```ts
  const corDoSemGrupo = typeof o.corDoSemGrupo === 'string' ? normalizarHex(o.corDoSemGrupo) : null
  return comLugares({ versao: 1, grupos, sessoes, pastas, ...(corDoSemGrupo && { corDoSemGrupo }) }, lugaresDosGrupos)
```

Logo depois de `definirCorDoGrupo`:

```ts
/** A cor do quadro do "sem grupo" (null: volta à de sempre). */
export function definirCorDoSemGrupo(org: Organizacao, cor: string | null): Organizacao {
  const valida = cor === null ? null : normalizarHex(cor)
  if (cor !== null && !valida) return org
  const { corDoSemGrupo: _antiga, ...resto } = org
  return valida ? { ...resto, corDoSemGrupo: valida } : resto
}

/** A cor que você deu ao "sem grupo", se deu. */
export function corDoSemGrupo(org: Organizacao): string | null {
  return org.corDoSemGrupo ?? null
}
```

(As outras funções da organização devolvem `{ ...org, ... }` ou passam pelo `comLugares`, que também espalha
o `org`: a cor nova passa por elas sem mudança.)

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm vitest run test/cor.test.ts && pnpm typecheck`
Expected: PASS; typecheck limpo.

- [ ] **Step 5: Commit**

```bash
git add src/lib/organizacao.ts test/cor.test.ts
git commit -m "feat: a cor do Sem grupo na organização"
```

---

### Task 2: A cor resolvida em cada seção, o botão, o seletor e o desenho

**Files:**
- Modify: `src/layout.ts` (`LaneNodeData`, import da organização, o `nodes.push` da faixa no `buildGraph`)
- Modify: `src/lib/lista.ts` (`SecaoDaLista`, import, `montarLista`)
- Modify: `src/lib/exportar.ts` (`SecaoNoDocumento`, import, `montarDocumento`)
- Modify: `src/nodes.tsx` (`AlvoDaCor`, `CabecalhoDoGrupo`, `LaneNode`)
- Modify: `src/Lista.tsx` (componente `Secao`)
- Modify: `src/Documento.tsx` (a `<section>` de cada seção)
- Modify: `src/App.tsx` (import, `mesmoAlvo`, `mudarCor`, `noSeletor`, a `key` do `SeletorDeCor`, `corNoMinimapa`)
- Modify: `src/styles/index.css`
- Test: `test/cor.test.ts`

**Interfaces:**
- Consumes: `corDoSemGrupo(org)`, `definirCorDoSemGrupo(org, cor)` (Task 1).
- Produces:
  - `LaneNodeData.cor: string | null`
  - `SecaoDaLista.cor: string | null`
  - `SecaoNoDocumento.cor: string | null`
  - `AlvoDaCor` com `{ tipo: 'sem-grupo' }`
  - a prop `cor: string | null` do `CabecalhoDoGrupo`

- [ ] **Step 1: Escrever os testes que falham**

Em `test/cor.test.ts`, acrescente ao import de `../src/layout.ts` os nomes `SEM_GRUPO` e `laneNodeId` (o
import fica `import { SEM_GRUPO, buildGraph, laneNodeId } from '../src/layout.ts'`), e acrescente
`import { montarDocumento } from '../src/lib/exportar.ts'`. Dentro do `describe('a cor do "Sem grupo"', ...)`
da Task 1, no fim:

```ts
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
  const snap: Snapshot = { generatedAt: 1_000_000, configDirs: ['cfg'], retentionMs: 0, sessions: [sessao('a'), sessao('b')] }
  const janela = 3_600_000

  it('chega já resolvida à faixa do mapa, à seção da lista e à do documento', () => {
    let org = definirCorDoGrupo(criarGrupo(VAZIA, 'Loja', 'loja').org, 'loja', '#c9a227')
    org = definirCorDoSemGrupo(moverSessao(org, 'a', 'loja'), '#0088b0')

    const g = buildGraph(snap, { expanded: new Set(), endedWindowMs: janela, selectedId: null, organizacao: org })
    const faixa = (id: string) => g.nodes.find((n) => n.id === id)?.data as { cor: string | null } | undefined
    expect(faixa(laneNodeId('loja'))?.cor).toBe('#c9a227')
    expect(faixa(laneNodeId(SEM_GRUPO))?.cor).toBe('#0088b0')

    const lista = montarLista(snap, { endedWindowMs: janela, organizacao: org, abertos: new Set() })
    expect(lista.secoes.map((s) => s.cor)).toEqual(['#c9a227', '#0088b0'])

    const doc = montarDocumento(snap, org, { endedWindowMs: janela })
    expect(doc?.secoes.map((s) => s.cor)).toEqual(['#c9a227', '#0088b0'])

    // Sem a cor do "sem grupo", a dele é null; a do grupo continua vindo do grupo.
    const semCor = definirCorDoSemGrupo(org, null)
    expect(montarLista(snap, { endedWindowMs: janela, organizacao: semCor, abertos: new Set() }).secoes.map((s) => s.cor)).toEqual([
      '#c9a227',
      null,
    ])
  })

  it('sem grupos, a seção única não leva a cor do "sem grupo"', () => {
    const org = definirCorDoSemGrupo(VAZIA, '#0088b0')
    expect(montarLista(snap, { endedWindowMs: janela, organizacao: org, abertos: new Set() }).secoes.map((s) => s.cor)).toEqual([null])
    expect(montarDocumento(snap, org, { endedWindowMs: janela })?.secoes.map((s) => s.cor)).toEqual([null])
  })
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm vitest run test/cor.test.ts`
Expected: FAIL (`cor` é `undefined` nas faixas e seções).

- [ ] **Step 3: A cor resolvida nos dados**

`src/layout.ts`: acrescente `corDoSemGrupo` ao import de `./lib/organizacao.ts` (em ordem alfabética, depois
de `corDaSessao`). No tipo `LaneNodeData`, depois de `grupo: Grupo | null`:

```ts
  /** A cor do quadro: a do grupo, ou a do "sem grupo" (null: a de sempre). */
  cor: string | null
```

No `buildGraph`, no `data` da faixa (o `nodes.push` com `type: 'lane'`), depois de `grupo,`:

```ts
          cor: grupo ? (grupo.cor ?? null) : corDoSemGrupo(org),
```

`src/lib/lista.ts`: o import vira
`import { corDaSessao, corDoSemGrupo, grupoDaSessao, nomeDaSessao, type Grupo, type Organizacao } from './organizacao.ts'`.
Em `SecaoDaLista`, depois de `grupo: Grupo | null`:

```ts
  /** A cor do quadro da seção: a do grupo, ou a do "sem grupo" (null: a de sempre; sem grupos, sempre null). */
  cor: string | null
```

No `montarLista`, a seção única (sem grupos) ganha `cor: null`:

```ts
    const secoes = [{ id: SEM_GRUPO, grupo: null, cor: null, contagem: contar(sessoes), sessoes: sessoes.map(naLista) }]
```

e, com grupos:

```ts
    return { id, grupo, cor: grupo ? (grupo.cor ?? null) : corDoSemGrupo(org), contagem: contar(doGrupo), sessoes: doGrupo.map(naLista) }
```

`src/lib/exportar.ts`: o import vira
`import { corDaSessao, corDoSemGrupo, grupoDaSessao, nomeDaSessao, type Grupo, type Organizacao } from './organizacao.ts'`.
Em `SecaoNoDocumento`, depois de `grupo: Grupo | null`:

```ts
  /** A cor do quadro da seção: a do grupo, ou a do "sem grupo" (null: a de sempre; sem grupos, sempre null). */
  cor: string | null
```

No `montarDocumento`, as seções ficam:

```ts
  const secoes: SecaoNoDocumento[] = temGrupos
    ? [...org.grupos, null]
        .map((grupo) => ({
          grupo,
          cor: grupo ? (grupo.cor ?? null) : corDoSemGrupo(org),
          sessoes: sessoes.filter((s) => (grupoDaSessao(org, s) ?? null) === (grupo?.id ?? null)).map(noDocumento),
        }))
        .filter((secao) => secao.sessoes.length > 0)
    : sessoes.length > 0
      ? [{ grupo: null, cor: null, sessoes: sessoes.map(noDocumento) }]
      : []
```

- [ ] **Step 4: Rodar os testes de dados**

Run: `pnpm vitest run test/cor.test.ts`
Expected: PASS.

- [ ] **Step 5: O botão no cabeçalho e os componentes**

`src/nodes.tsx`:

```ts
export type AlvoDaCor = { tipo: 'grupo'; id: string } | { tipo: 'sem-grupo' } | { tipo: 'sessao'; chave: string }
```

No `CabecalhoDoGrupo`, acrescente a prop `cor` (desestruturada logo depois de `grupo: g,`, e no tipo logo
depois de `grupo: Grupo | null`):

```ts
  /** A cor do quadro (a do grupo ou a do "sem grupo"), para o botão de cor. */
  cor: string | null
```

e troque o bloco `{g && (<BotaoDeCor ... />)}` por (o botão aparece também no "Sem grupo"):

```tsx
      <BotaoDeCor
        cor={cor}
        rotulo={g ? `Cor do grupo ${g.nome}` : 'Cor do Sem grupo'}
        aoClicar={(botao, peloTeclado) => acoes.escolherCor(g ? { tipo: 'grupo', id: g.id } : { tipo: 'sem-grupo' }, botao, peloTeclado)}
      />
```

No `LaneNode`, a `<div>` e o cabeçalho usam a cor resolvida:

```tsx
    <div
      className={cls('faixa', !g && 'is-sem-grupo', data.cor && 'tem-cor', data.alvo && 'is-alvo')}
      style={data.cor ? ({ '--cor-grupo': data.cor } as CSSProperties) : undefined}
    >
      <CabecalhoDoGrupo
        grupo={g}
        cor={data.cor}
```

(o resto das props do `CabecalhoDoGrupo` fica igual).

`src/Lista.tsx`, no componente `Secao`:

```tsx
    <section
      className={cls('lista-secao', temGrupos ? !g && 'is-sem-grupo' : 'is-unica', secao.cor && 'tem-cor', props.alvo === secao.id && 'is-alvo')}
      style={secao.cor ? ({ '--cor-grupo': secao.cor } as CSSProperties) : undefined}
```

e no `<CabecalhoDoGrupo` dele, logo depois de `grupo={g}`: `cor={secao.cor}`.

`src/Documento.tsx`, na `<section>` de cada seção:

```tsx
                  className={cls('documento-grupo', doc.temGrupos && 'com-cabeca', secao.cor && 'tem-cor')}
                  style={secao.cor ? ({ '--cor-grupo': secao.cor } as CSSProperties) : undefined}
```

- [ ] **Step 6: O seletor no App**

`src/App.tsx`: acrescente `corDoSemGrupo` e `definirCorDoSemGrupo` ao import de `./lib/organizacao.ts`
(em ordem alfabética: `corDaSessao, corDoSemGrupo, criarGrupo, definirCorDaSessao, definirCorDoGrupo, definirCorDoSemGrupo, ...`).

```ts
const mesmoAlvo = (a: AlvoDaCor, b: AlvoDaCor) =>
  a.tipo === 'grupo'
    ? b.tipo === 'grupo' && a.id === b.id
    : a.tipo === 'sessao'
      ? b.tipo === 'sessao' && a.chave === b.chave
      : b.tipo === 'sem-grupo'
```

```ts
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
```

No `noSeletor`, logo depois do bloco `if (a.tipo === 'grupo') { ... }` e antes do `const s = ...`:

```ts
    // O "sem grupo" só aparece com grupos: sem nenhum, o seletor fecha.
    if (a.tipo === 'sem-grupo') return org.grupos.length > 0 ? { titulo: 'Cor do “Sem grupo”', cor: corDoSemGrupo(org) } : null
```

A `key` do `<SeletorDeCor`:

```tsx
          key={seletor.alvo.tipo === 'grupo' ? `g:${seletor.alvo.id}` : seletor.alvo.tipo === 'sessao' ? `s:${seletor.alvo.chave}` : 'sem-grupo'}
```

No `corNoMinimapa`, a linha da faixa:

```ts
  if (n.type === 'lane' && n.data.cor) return `color-mix(in oklab, ${n.data.cor} 22%, var(--faixa))`
```

(e o comentário acima dela vira: `/** No minimapa, o grupo (e o "sem grupo") e o card com cor escolhida aparecem com ela (os outros ficam com a do CSS). */`).

- [ ] **Step 7: O CSS**

`src/styles/index.css`, logo depois da regra `.faixa.tem-cor { ... }`:

```css
/* O "sem grupo" com cor continua com cara de "sem grupo": tracejado, com a borda na cor e só um tom leve
   dela por cima do mapa. O grupo-alvo do arraste continua por cima. */
.faixa.is-sem-grupo.tem-cor:not(.is-alvo) {
  background: color-mix(in oklab, var(--cor-grupo) calc(var(--tom-faixa) / 2), transparent);
}
```

Logo depois da regra `.react-flow__node.is-arrastando .faixa.is-sem-grupo { ... }`:

```css
.react-flow__node.is-arrastando .faixa.is-sem-grupo.tem-cor {
  background: color-mix(in oklab, var(--cor-grupo) var(--tom-faixa), var(--faixa));
}
```

Logo depois da regra `.lista-secao.tem-cor { ... }`:

```css
.lista-secao.is-sem-grupo.tem-cor:not(.is-alvo) {
  background: color-mix(in oklab, var(--cor-grupo) calc(var(--tom-faixa) / 2), transparent);
}
```

- [ ] **Step 8: Conferir tudo**

Run: `pnpm typecheck && pnpm vitest run`
Expected: typecheck limpo; todos os testes passam (eram 126; agora 131).

- [ ] **Step 9: Commit**

```bash
git add src/layout.ts src/lib/lista.ts src/lib/exportar.ts src/nodes.tsx src/Lista.tsx src/Documento.tsx src/App.tsx src/styles/index.css test/cor.test.ts
git commit -m "feat: o botão de cor no Sem grupo, tracejado na cor no mapa, na lista e no documento"
```

---

### Task 3: A versão 0.8.1 e a documentação

**Files:**
- Modify: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`
- Modify: `CHANGELOG.md`, `README.md`
- Create: `docs/release-0.8.1.md`

- [ ] **Step 1: A versão**

Troque `0.8.0` por `0.8.1` no `"version"` de `package.json` e de `src-tauri/tauri.conf.json`, no `version`
da seção `[package]` de `src-tauri/Cargo.toml`, e só na linha `version` logo abaixo de `name = "vagents"` no
`src-tauri/Cargo.lock` (não rode o cargo, não mexa em outras dependências).

Run: `grep -n '"version"' package.json src-tauri/tauri.conf.json && grep -n '^version' src-tauri/Cargo.toml && grep -n -A1 '^name = "vagents"' src-tauri/Cargo.lock`
Expected: as quatro em `0.8.1`.

- [ ] **Step 2: O CHANGELOG**

Em `CHANGELOG.md`, logo depois de `# Mudanças` e da linha em branco, antes de `## 0.8.0 - 2026-12-16`:

```markdown
## 0.8.1 - 2026-12-17

- **A cor do "Sem grupo":** o "Sem grupo" ganha a paleta no cabeçalho, como os grupos, no mapa e na lista.
  Com uma cor, ele continua tracejado, com a borda na cor e um tom leve dela no fundo. A cor aparece também
  no minimapa e no documento de salvar e imprimir.

```

- [ ] **Step 3: As notas da versão**

Crie `docs/release-0.8.1.md`:

```markdown
O "Sem grupo" também tem cor agora: escolha uma na paleta do cabeçalho dele, como nos outros grupos.

**O que mudou desde a 0.8.0**

- **A cor do "Sem grupo":** a paleta no cabeçalho do "Sem grupo" abre o seletor de cor, no mapa e na lista. Com uma cor, ele continua tracejado, com a borda na cor e um tom leve dela no fundo. A cor aparece também no minimapa e no documento de salvar e imprimir.

**Instalar:** baixe o `vAgents_0.8.1_x64-setup.exe` abaixo e abra. Ele instala só para você, sem pedir administrador. Se uma versão anterior já estiver instalada, instale por cima: os seus grupos, nomes, cores e preferências ficam. O instalador ainda não tem assinatura de código: se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.

**Precisa de:** Windows 10 ou 11 (64 bits) e o Claude Code 2.1 ou mais novo (testado no 2.1.345).
```

- [ ] **Step 4: O README**

Na seção `### Cores` do `README.md`, troque o parágrafo que começa em "Por padrão, tudo fica com as cores de
sempre" e termina em "**Usar o padrão** volta à cor de\nsempre." por:

```markdown
Por padrão, tudo fica com as cores de sempre; a cor é só se você quiser. A paleta ao lado do nome do
grupo abre o seletor de cor: escolha qualquer cor na área de cor e na faixa de matiz, numa das cores
prontas, ou digite o hex. O quadro do grupo fica com um tom dela, e a borda também; a paleta vira um
quadradinho com a cor escolhida. O "Sem grupo" também tem a sua paleta: com uma cor, ele continua
tracejado, com a borda na cor e um tom leve dela no fundo. Cada card pode ter a sua cor do mesmo jeito:
a paleta aparece no canto do card quando o mouse passa por ele (e também no painel da sessão, e antes
do nome, na lista). A faixa no alto do card continua mostrando o estado da sessão. **Usar o padrão**
volta à cor de sempre.
```

E, em "Publicar uma versão", o exemplo passa a ser:

```sh
gh release create v0.8.1 src-tauri/target/release/bundle/nsis/vAgents_0.8.1_x64-setup.exe --title "vAgents 0.8.1" --notes-file docs/release-0.8.1.md
```

- [ ] **Step 5: Conferir e commit**

Run: `pnpm typecheck && pnpm vitest run`
Expected: limpo; todos passam.

```bash
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock CHANGELOG.md README.md docs/release-0.8.1.md
git commit -m "feat: 0.8.1, a cor do Sem grupo"
```
