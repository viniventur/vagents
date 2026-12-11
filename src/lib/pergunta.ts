// As perguntas do Claude Code que chegam pelo hook (src-tauri/src/ponte.rs) e as respostas que voltam: o
// que cada tipo mostra e a decisão do PermissionRequest que cada resposta vira.

/** Uma pergunta esperando você, como a casca manda (ponte.rs, Pergunta). */
export interface Pergunta {
  id: number
  /** Quando chegou (ms). */
  chegou: number
  /** O id da sessão do Claude Code. */
  sessao: string
  /** A chave da sessão na tela (pasta|id): abre a sessão no vAgents. Vazia fora do retrato. */
  chave: string
  /** O nome da sessão como a tela mostra (vazio se ela não está no retrato). */
  titulo: string
  projeto: string
  /** A ferramenta que pede: AskUserQuestion, ExitPlanMode, Bash, Edit, mcp__... */
  ferramenta: string
  /** O tool_input, como veio. */
  entrada: Record<string, unknown>
  /** As opções de "sempre permitir" que o Claude Code sugere (permission_suggestions). */
  sugestoes: unknown[]
  /** O tipo do subagente que pede, quando não é o agente principal. */
  agente?: string
  modo?: string
  /** O exemplo do "Testar": responder só fecha. */
  teste: boolean
}

export type TipoDaPergunta = 'perguntas' | 'plano' | 'permissao'

/** A decisão do PermissionRequest (o hookSpecificOutput.decision). */
export type Decisao =
  | { behavior: 'allow'; updatedInput?: Record<string, unknown>; updatedPermissions?: Sugestao[] }
  | { behavior: 'deny'; message: string; interrupt?: boolean }

export interface Opcao {
  label: string
  description?: string
  /** O desenho da opção (um esboço da tela, um trecho de código), em markdown, numa caixa de fonte fixa ao
   *  lado das opções. O Claude Code só usa numa questão de uma opção. */
  preview?: string
}

export interface Questao {
  question: string
  header?: string
  options: Opcao[]
  multiSelect: boolean
}

/** Uma resposta a uma questão: os rótulos marcados e, se você escreveu, o texto do "Outro". */
export interface Resposta {
  escolhidas: string[]
  outro?: string
}

/** Uma entrada do permission_suggestions (e do updatedPermissions). */
export interface Sugestao {
  type: string
  rules?: { toolName: string; ruleContent?: string }[]
  behavior?: string
  destination?: string
  mode?: string
  directories?: string[]
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : '')

/** As questões do AskUserQuestion, só as que dá para responder (com texto e opções). */
export function questoesDa(p: Pergunta): Questao[] {
  const lista = p.entrada.questions
  if (!Array.isArray(lista)) return []
  return lista.flatMap((q): Questao[] => {
    if (!q || typeof q !== 'object') return []
    const bruta = q as Record<string, unknown>
    const question = texto(bruta.question).trim()
    const options = (Array.isArray(bruta.options) ? bruta.options : [])
      .map((o): Opcao | null => {
        const op = (o ?? {}) as Record<string, unknown>
        const label = texto(op.label).trim()
        if (!label) return null
        // O desenho fica como veio (o recuo da primeira linha também é desenho): só saem as linhas vazias das
        // pontas.
        const preview = texto(op.preview).replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd()
        return { label, description: texto(op.description).trim() || undefined, ...(preview ? { preview } : {}) }
      })
      .filter((o): o is Opcao => o !== null)
    if (!question || options.length === 0) return []
    return [{ question, header: texto(bruta.header).trim() || undefined, options, multiSelect: bruta.multiSelect === true }]
  })
}

/** A questão mostra os desenhos das opções: como no terminal, só numa questão de uma opção. */
export function comDesenhos(q: Questao): boolean {
  return !q.multiSelect && q.options.some((o) => o.preview)
}

export function tipoDa(p: Pergunta): TipoDaPergunta {
  if (p.ferramenta === 'AskUserQuestion' && questoesDa(p).length > 0) return 'perguntas'
  if (p.ferramenta === 'ExitPlanMode') return 'plano'
  return 'permissao'
}

/** O valor de answers[question]: os rótulos separados por vírgula (o formato do Claude Code para várias) e
 *  o texto do "Outro" no fim. */
export function textoDaResposta(r: Resposta | undefined): string {
  if (!r) return ''
  const outro = r.outro?.trim()
  return [...r.escolhidas, ...(outro ? [outro] : [])].join(', ')
}

export function respondida(r: Resposta | undefined): boolean {
  return textoDaResposta(r) !== ''
}

/** As respostas viram o answers do AskUserQuestion: o input inteiro de volta, com elas. Numa questão com
 *  desenhos, o desenho da opção escolhida vai junto no annotations (o que o terminal também manda). */
export function decisaoDasRespostas(p: Pergunta, respostas: Record<string, Resposta>): Decisao {
  const questoes = questoesDa(p)
  const answers = Object.fromEntries(questoes.map((q) => [q.question, textoDaResposta(respostas[q.question])]))
  const desenhos = questoes.flatMap((q) => {
    const r = respostas[q.question]
    if (!comDesenhos(q) || !r || r.outro?.trim()) return []
    const preview = q.options.find((o) => o.label === r.escolhidas[0])?.preview
    return preview ? [[q.question, { preview }] as const] : []
  })
  const antes = p.entrada.annotations
  const annotations = desenhos.length
    ? { annotations: { ...(antes && typeof antes === 'object' ? antes : {}), ...Object.fromEntries(desenhos) } }
    : {}
  return { behavior: 'allow', updatedInput: { ...p.entrada, answers, ...annotations } }
}

/** O plano do ExitPlanMode (o Claude Code põe o texto do arquivo no input). */
export function planoDa(p: Pergunta): string {
  return texto(p.entrada.plan).trim()
}

/** Aprovar o plano: o input de volta (sem ele, o Claude Code ignora o "allow") e, se você quiser, o modo de
 *  aceitar as edições nesta sessão. */
export function decisaoDoPlano(p: Pergunta, aceitarEdicoes: boolean): Decisao {
  return {
    behavior: 'allow',
    updatedInput: p.entrada,
    ...(aceitarEdicoes ? { updatedPermissions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }] } : {}),
  }
}

/** Continuar planejando: o Claude lê o que você escreveu e segue no modo de plano. */
export function decisaoDeContinuarPlanejando(observacao: string): Decisao {
  const t = observacao.trim()
  return {
    behavior: 'deny',
    message: t
      ? `O usuário não aprovou o plano (pelo vAgents) e pediu: ${t}`
      : 'O usuário não aprovou o plano (pelo vAgents). Continue planejando e pergunte o que ajustar.',
  }
}

export function decisaoPermitir(sugestao?: Sugestao): Decisao {
  return sugestao ? { behavior: 'allow', updatedPermissions: [sugestao] } : { behavior: 'allow' }
}

/** Negar. Sem motivo, o Claude para, como no "No" do terminal; com motivo, ele lê e segue com ele. */
export function decisaoNegar(motivo?: string): Decisao {
  const t = motivo?.trim()
  return t
    ? { behavior: 'deny', message: `O usuário negou pelo vAgents e disse: ${t}` }
    : { behavior: 'deny', message: 'O usuário negou pelo vAgents.', interrupt: true }
}

/** O que uma permissão pede, curto: a pergunta, o alvo (arquivo, endereço), o código e a explicação do Claude. */
export interface Resumo {
  pergunta: string
  alvo?: string
  codigo?: string
  detalhe?: string
  /** Numa edição: o trecho antes e depois. */
  troca?: { antes: string; depois: string }
}

function json(entrada: Record<string, unknown>): string | undefined {
  return Object.keys(entrada).length ? JSON.stringify(entrada, null, 2) : undefined
}

export function resumoDaPermissao(p: Pergunta): Resumo {
  const e = p.entrada
  const detalhe = texto(e.description).trim() || undefined
  switch (p.ferramenta) {
    case 'Bash':
      return { pergunta: 'Rodar este comando?', codigo: texto(e.command), detalhe }
    case 'PowerShell':
      return { pergunta: 'Rodar este comando no PowerShell?', codigo: texto(e.command), detalhe }
    case 'Edit':
      return {
        pergunta: 'Editar este arquivo?',
        alvo: texto(e.file_path),
        troca: { antes: texto(e.old_string), depois: texto(e.new_string) },
      }
    case 'MultiEdit': {
      const trechos = Array.isArray(e.edits) ? e.edits.length : 0
      return { pergunta: trechos > 1 ? `Editar ${trechos} trechos deste arquivo?` : 'Editar este arquivo?', alvo: texto(e.file_path) }
    }
    case 'Write':
      return { pergunta: 'Gravar este arquivo?', alvo: texto(e.file_path), codigo: texto(e.content) }
    case 'NotebookEdit':
      return { pergunta: 'Editar este notebook?', alvo: texto(e.notebook_path), codigo: texto(e.new_source) || undefined }
    case 'Read':
      return { pergunta: 'Ler este arquivo?', alvo: texto(e.file_path) }
    case 'WebFetch':
      return { pergunta: 'Abrir esta página?', alvo: texto(e.url), detalhe: texto(e.prompt).trim() || undefined }
    case 'WebSearch':
      return { pergunta: 'Pesquisar isto na web?', alvo: texto(e.query) }
    case 'Glob':
    case 'Grep':
      return { pergunta: 'Procurar nos arquivos?', alvo: [texto(e.pattern), texto(e.path)].filter(Boolean).join(' em ') }
    case 'Agent':
    case 'Task':
      return { pergunta: 'Começar um subagente?', detalhe: detalhe ?? (texto(e.prompt).trim() || undefined) }
    case 'Skill': {
      const nome = texto(e.skill) || texto(e.name)
      return { pergunta: nome ? `Usar a skill ${nome}?` : 'Usar uma skill?' }
    }
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(p.ferramenta)
  if (mcp) return { pergunta: `Usar ${mcp[2]} (${mcp[1]})?`, codigo: json(e) }
  return { pergunta: `Usar ${p.ferramenta}?`, codigo: json(e), detalhe }
}

const DESTINOS: Record<string, string> = {
  session: 'nesta sessão',
  localSettings: 'neste projeto',
  projectSettings: 'neste projeto, para todos',
  userSettings: 'em todos os projetos',
}

function regra(r: { toolName: string; ruleContent?: string }): string {
  return r.ruleContent ? `${r.toolName}(${r.ruleContent})` : r.toolName
}

function pasta(caminho: string): string {
  return caminho.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || caminho
}

/** As sugestões que dá para mostrar como opção, cada uma com o seu texto. As que não se sabe dizer ficam
 *  de fora (o terminal continua oferecendo). */
export function opcoesDeSempre(p: Pergunta): { sugestao: Sugestao; rotulo: string }[] {
  return p.sugestoes.flatMap((bruta) => {
    if (!bruta || typeof bruta !== 'object') return []
    const s = bruta as Sugestao
    const onde = DESTINOS[s.destination ?? ''] ?? ''
    let rotulo: string | null = null
    if (s.type === 'addRules' && s.behavior === 'allow' && s.rules?.length) {
      rotulo = `Sempre permitir ${s.rules.map(regra).join(', ')}`
    } else if (s.type === 'addDirectories' && s.directories?.length) {
      rotulo = s.directories.length === 1 ? `Permitir e liberar a pasta ${pasta(s.directories[0] ?? '')}` : `Permitir e liberar ${s.directories.length} pastas`
    } else if (s.type === 'setMode' && s.mode === 'acceptEdits') {
      rotulo = 'Permitir e aceitar as próximas edições'
    } else if (s.type === 'setMode' && s.mode === 'auto') {
      rotulo = 'Permitir e passar para o modo automático'
    }
    return rotulo ? [{ sugestao: s, rotulo: onde ? `${rotulo} ${onde}` : rotulo }] : []
  })
}

/** O que a pílula recolhida diz. */
export function rotuloDoTipo(tipo: TipoDaPergunta): string {
  return tipo === 'perguntas' ? 'Pergunta' : tipo === 'plano' ? 'Plano pronto' : 'Permissão'
}
