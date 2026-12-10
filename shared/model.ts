// O que o servidor manda para a tela: as sessões e os subagentes de cada uma.

/**
 * running: trabalhando · waiting: esperando você · shell: o turno acabou, mas um shell em segundo plano ainda
 * roda (quando ele acabar, o Claude volta a trabalhar) · idle: parada, pronta para o próximo pedido ·
 * ended: processo fechado.
 */
export type SessionStatus = 'running' | 'waiting' | 'shell' | 'idle' | 'ended'

export type AgentStatus = 'running' | 'done' | 'interrupted'

export interface AgentView {
  /** O id do subagente (o nome do arquivo, sem "agent-"). */
  id: string
  /** O subagente que criou este; null quando foi o agente principal. */
  parentId: string | null
  description: string
  agentType: string
  name?: string
  model?: string
  status: AgentStatus
  startedAt?: number
  /** A última escrita no histórico do subagente (ou o fim, se já terminou). */
  updatedAt: number
  /** O último passo: a ferramenta em uso ou o começo do último texto. */
  activity?: string
  depth: number
}

/** pending: ainda não começou · running: em andamento · done: concluída. */
export type TaskStatus = 'pending' | 'running' | 'done'

/** Uma tarefa da lista de tarefas da sessão (a ferramenta TaskCreate do Claude Code). */
export interface TaskView {
  /** O id que o Claude Code dá à tarefa ("1", "2"...). */
  id: string
  /** O título, sem o "Etapa N · " do começo. */
  title: string
  description?: string
  /** O que ela está fazendo enquanto está em andamento ("Escrevendo os testes"). */
  activeForm?: string
  status: TaskStatus
  createdAt?: number
  startedAt?: number
  finishedAt?: number
}

/**
 * Uma etapa do plano: as tarefas com o mesmo "Etapa N · " no título (ou, sem ele, o mesmo metadata.etapa).
 * As tarefas sem etapa nenhuma ficam numa etapa sem número nem nome.
 */
export interface StageView {
  /** O N do "Etapa N · ". */
  number?: number
  /** O nome da etapa, do metadata.etapa ("Implementar"). */
  name?: string
  tasks: TaskView[]
}

/** A lista de tarefas da sessão, em etapas, na ordem do plano. */
export interface PlanView {
  stages: StageView[]
  /** A última mudança na lista. */
  updatedAt: number
}

/** Uma pasta de configuração do Claude Code, que é uma conta (ex.: ~/.claude-trabalho = "Trabalho"). */
export interface Account {
  dir: string
  name: string
  /** O comando que abre o Claude nessa conta (ex.: "claude-trabalho"), para retomar uma sessão. */
  command?: string
}

export interface SessionView {
  /** Único entre as pastas de configuração: pasta + id da sessão. */
  key: string
  sessionId: string
  configDir: string
  /** O nome da conta (da pasta de configuração). */
  account: string
  accountCommand?: string
  pid?: number
  kind?: string
  cwd: string
  project: string
  /** O tema: o nome dado por você ou o título que o Claude gera. */
  title: string
  /** O seu último pedido nessa sessão. */
  lastPrompt?: string
  activity?: string
  activityAt?: number
  model?: string
  gitBranch?: string
  permissionMode?: string
  status: SessionStatus
  /** O motivo da espera, como o Claude Code grava (ex.: "input needed"). */
  waitingFor?: string
  statusSince?: number
  startedAt?: number
  updatedAt: number
  agents: AgentView[]
  /** A lista de tarefas da sessão, quando o Claude montou uma. */
  plan?: PlanView
}

export interface Snapshot {
  generatedAt: number
  configDirs: string[]
  /** Por quanto tempo uma sessão encerrada continua na lista. */
  retentionMs: number
  sessions: SessionView[]
}
