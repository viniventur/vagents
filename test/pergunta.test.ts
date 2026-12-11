import { describe, expect, it } from 'vitest'
import { blocos, linhasDoDesenho, trechos } from '../src/lib/markdown.ts'
import {
  comDesenhos,
  decisaoDasRespostas,
  decisaoDeContinuarPlanejando,
  decisaoDoPlano,
  decisaoNegar,
  decisaoPermitir,
  opcoesDeSempre,
  questoesDa,
  resumoDaPermissao,
  textoDaResposta,
  tipoDa,
  type Pergunta,
} from '../src/lib/pergunta.ts'

function pergunta(ferramenta: string, entrada: Record<string, unknown>, sugestoes: unknown[] = []): Pergunta {
  return { id: 1, chegou: 0, sessao: 's', chave: 'c|s', titulo: 'Sessão', projeto: 'vagents', ferramenta, entrada, sugestoes, teste: false }
}

const cor = pergunta('AskUserQuestion', {
  questions: [
    {
      question: 'Qual cor?',
      header: 'Cor',
      multiSelect: false,
      options: [{ label: 'Azul', description: 'Escolher azul' }, { label: 'Verde' }],
    },
    { question: 'Quais telas?', header: 'Telas', multiSelect: true, options: [{ label: 'Lista' }, { label: 'Mapa' }] },
  ],
})

describe('as perguntas do AskUserQuestion', () => {
  it('lê as questões e deixa de fora as que não dá para responder', () => {
    const p = pergunta('AskUserQuestion', {
      questions: [{ question: 'Sem opções', options: [] }, { question: '  ', options: [{ label: 'x' }] }, ...(cor.entrada.questions as unknown[])],
    })
    expect(questoesDa(p).map((q) => q.question)).toEqual(['Qual cor?', 'Quais telas?'])
    expect(questoesDa(p)[0]?.options[0]).toEqual({ label: 'Azul', description: 'Escolher azul' })
    expect(questoesDa(p)[1]?.multiSelect).toBe(true)
    expect(tipoDa(p)).toBe('perguntas')
    // Sem nenhuma questão que se possa responder, vira uma permissão comum.
    expect(tipoDa(pergunta('AskUserQuestion', { questions: [] }))).toBe('permissao')
  })

  it('várias opções vão separadas por vírgula, com o Outro no fim', () => {
    expect(textoDaResposta({ escolhidas: ['Lista', 'Mapa'] })).toBe('Lista, Mapa')
    expect(textoDaResposta({ escolhidas: ['Lista'], outro: '  o painel ' })).toBe('Lista, o painel')
    expect(textoDaResposta({ escolhidas: [], outro: '   ' })).toBe('')
    expect(textoDaResposta(undefined)).toBe('')
  })

  it('a resposta devolve o input inteiro com o answers, como o Claude Code pede', () => {
    const d = decisaoDasRespostas(cor, { 'Qual cor?': { escolhidas: ['Azul'] }, 'Quais telas?': { escolhidas: ['Lista', 'Mapa'] } })
    expect(d).toEqual({
      behavior: 'allow',
      updatedInput: { ...cor.entrada, answers: { 'Qual cor?': 'Azul', 'Quais telas?': 'Lista, Mapa' } },
    })
  })
})

describe('os desenhos das opções (preview)', () => {
  const desenho = '\n\n  ┌──────┐\n  │ Menu │\n  └──────┘\n\n'
  const layout = pergunta('AskUserQuestion', {
    questions: [
      {
        question: 'Qual layout?',
        header: 'Layout',
        multiSelect: false,
        options: [
          { label: 'Lateral', description: 'Menu do lado', preview: desenho },
          { label: 'No topo', preview: '[ Menu ]' },
          { label: 'Sem menu' },
        ],
      },
      { question: 'Quais telas?', multiSelect: true, options: [{ label: 'Lista', preview: 'x' }, { label: 'Mapa' }] },
    ],
  })

  it('o desenho fica como veio, com o recuo; só saem as linhas vazias das pontas', () => {
    const [q, telas] = questoesDa(layout)
    expect(q?.options[0]?.preview).toBe('  ┌──────┐\n  │ Menu │\n  └──────┘')
    expect(q?.options[2]).toEqual({ label: 'Sem menu' })
    expect(comDesenhos(q!)).toBe(true)
    // Como no terminal, numa questão de várias opções o desenho não aparece.
    expect(comDesenhos(telas!)).toBe(false)
    expect(comDesenhos(questoesDa(cor)[0]!)).toBe(false)
  })

  it('a resposta leva o desenho da opção escolhida no annotations', () => {
    const d = decisaoDasRespostas(layout, { 'Qual layout?': { escolhidas: ['No topo'] }, 'Quais telas?': { escolhidas: ['Lista'] } })
    expect(d).toEqual({
      behavior: 'allow',
      updatedInput: {
        ...layout.entrada,
        answers: { 'Qual layout?': 'No topo', 'Quais telas?': 'Lista' },
        annotations: { 'Qual layout?': { preview: '[ Menu ]' } },
      },
    })
  })

  it('sem desenho na escolhida, ou com a resposta escrita, não há annotations', () => {
    for (const r of [{ escolhidas: ['Sem menu'] }, { escolhidas: [], outro: 'um menu flutuante' }]) {
      const d = decisaoDasRespostas(layout, { 'Qual layout?': r, 'Quais telas?': { escolhidas: ['Mapa'] } })
      expect(d.behavior === 'allow' && d.updatedInput && 'annotations' in d.updatedInput).toBe(false)
    }
  })

  it('cada linha do desenho fica como veio; o código entre cercas é literal', () => {
    const md = '# Tela\n  **Salvar**  `ctrl+s`\n* um *traço*\n```\n  **cru**\n```\n'
    expect(linhasDoDesenho(md)).toEqual([
      { titulo: true, trechos: [{ tipo: 'texto', texto: 'Tela' }] },
      {
        titulo: false,
        trechos: [
          { tipo: 'texto', texto: '  ' },
          { tipo: 'negrito', texto: 'Salvar' },
          { tipo: 'texto', texto: '  ' },
          { tipo: 'codigo', texto: 'ctrl+s' },
        ],
      },
      { titulo: false, trechos: [{ tipo: 'texto', texto: '* um *traço*' }] },
      { titulo: false, trechos: [{ tipo: 'texto', texto: '  **cru**' }] },
    ])
    // Uma linha vazia no meio do desenho continua lá.
    expect(linhasDoDesenho('a\n\nb').map((l) => l.trechos.length)).toEqual([1, 0, 1])
  })
})

describe('o plano', () => {
  const plano = pergunta('ExitPlanMode', { plan: '## Plano\n1. Fazer', planFilePath: 'C:/p.md' })

  it('aprovar devolve o input; com as edições, o modo da sessão', () => {
    expect(tipoDa(plano)).toBe('plano')
    expect(decisaoDoPlano(plano, false)).toEqual({ behavior: 'allow', updatedInput: plano.entrada })
    expect(decisaoDoPlano(plano, true)).toEqual({
      behavior: 'allow',
      updatedInput: plano.entrada,
      updatedPermissions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }],
    })
  })

  it('continuar planejando leva o que você escreveu', () => {
    const d = decisaoDeContinuarPlanejando(' sem migração agora ')
    expect(d.behavior).toBe('deny')
    expect(d.behavior === 'deny' && d.message).toContain('sem migração agora')
  })
})

describe('as permissões', () => {
  it('resume cada ferramenta com o que importa', () => {
    expect(resumoDaPermissao(pergunta('Bash', { command: 'mkdir x', description: 'Cria a pasta' }))).toEqual({
      pergunta: 'Rodar este comando?',
      codigo: 'mkdir x',
      detalhe: 'Cria a pasta',
    })
    expect(resumoDaPermissao(pergunta('Edit', { file_path: 'C:/a.ts', old_string: 'a', new_string: 'b' }))).toEqual({
      pergunta: 'Editar este arquivo?',
      alvo: 'C:/a.ts',
      troca: { antes: 'a', depois: 'b' },
    })
    expect(resumoDaPermissao(pergunta('WebFetch', { url: 'https://x.dev', prompt: 'ler' })).alvo).toBe('https://x.dev')
    const mcp = resumoDaPermissao(pergunta('mcp__github__get_issue', { numero: 3 }))
    expect(mcp.pergunta).toBe('Usar get_issue (github)?')
    expect(mcp.codigo).toContain('"numero": 3')
    expect(resumoDaPermissao(pergunta('Skill', {})).pergunta).toBe('Usar uma skill?')
  })

  it('as sugestões viram opções com o lugar onde valem', () => {
    const p = pergunta('Bash', { command: 'npm test' }, [
      { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' },
      { type: 'addDirectories', directories: ['C:\\scratch\\hooktest'], destination: 'session' },
      { type: 'setMode', mode: 'acceptEdits', destination: 'session' },
      { type: 'setMode', mode: 'bypassPermissions', destination: 'session' },
      { type: 'removeRules', rules: [{ toolName: 'Bash' }], behavior: 'deny', destination: 'session' },
    ])
    expect(opcoesDeSempre(p).map((o) => o.rotulo)).toEqual([
      'Sempre permitir Bash(npm test) neste projeto',
      'Permitir e liberar a pasta hooktest nesta sessão',
      'Permitir e aceitar as próximas edições nesta sessão',
    ])
    expect(decisaoPermitir(opcoesDeSempre(p)[0]?.sugestao)).toEqual({ behavior: 'allow', updatedPermissions: [p.sugestoes[0]] })
    expect(decisaoPermitir()).toEqual({ behavior: 'allow' })
  })

  it('negar sem motivo para o Claude; com motivo, ele lê e segue', () => {
    expect(decisaoNegar()).toEqual({ behavior: 'deny', message: 'O usuário negou pelo vAgents.', interrupt: true })
    expect(decisaoNegar('  use o pnpm ')).toEqual({ behavior: 'deny', message: 'O usuário negou pelo vAgents e disse: use o pnpm' })
  })
})

describe('o markdown do plano', () => {
  it('lê títulos, listas, código e parágrafos', () => {
    const md = '# Plano\n\nTrocar o **aviso**\npela ilha.\n\n1. Ponte\n2. Hook\n   com o `--responder`\n\n- a\n- b\n\n```rust\nfn main() {}\n```\n---\n> nota'
    expect(blocos(md)).toEqual([
      { tipo: 'titulo', nivel: 1, trechos: [{ tipo: 'texto', texto: 'Plano' }] },
      {
        tipo: 'paragrafo',
        trechos: [
          { tipo: 'texto', texto: 'Trocar o ' },
          { tipo: 'negrito', texto: 'aviso' },
          { tipo: 'texto', texto: ' pela ilha.' },
        ],
      },
      {
        tipo: 'lista',
        ordenada: true,
        itens: [
          [{ tipo: 'texto', texto: 'Ponte' }],
          [
            { tipo: 'texto', texto: 'Hook' },
            { tipo: 'texto', texto: ' ' },
            { tipo: 'texto', texto: 'com o ' },
            { tipo: 'codigo', texto: '--responder' },
          ],
        ],
      },
      { tipo: 'lista', ordenada: false, itens: [[{ tipo: 'texto', texto: 'a' }], [{ tipo: 'texto', texto: 'b' }]] },
      { tipo: 'codigo', texto: 'fn main() {}' },
      { tipo: 'linha' },
      { tipo: 'citacao', trechos: [{ tipo: 'texto', texto: 'nota' }] },
    ])
  })

  it('dentro do código, nada é formatação', () => {
    expect(trechos('rode `a **b** c` e *veja*')).toEqual([
      { tipo: 'texto', texto: 'rode ' },
      { tipo: 'codigo', texto: 'a **b** c' },
      { tipo: 'texto', texto: ' e ' },
      { tipo: 'italico', texto: 'veja' },
    ])
  })
})
