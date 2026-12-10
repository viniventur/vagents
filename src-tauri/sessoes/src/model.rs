//! O que vai para a tela: as sessões e os subagentes de cada uma.
//!
//! O JSON é exatamente o do `shared/model.ts`: nomes em camelCase, os campos opcionais ausentes
//! ficam de fora, os horários são milissegundos desde 1970 e o `parentId` de um subagente vai como
//! `null` quando quem o criou foi o agente principal.

use serde::{Deserialize, Serialize};

/// running: trabalhando · waiting: esperando você · shell: o turno acabou, mas um shell em segundo
/// plano ainda roda (quando ele acabar, o Claude volta a trabalhar) · idle: parada, pronta para o
/// próximo pedido · ended: processo fechado.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    Running,
    Waiting,
    Shell,
    Idle,
    Ended,
}

/// running: rodando · done: terminou · interrupted: parou sem terminar.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum AgentStatus {
    Running,
    Done,
    Interrupted,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentView {
    /// O id do subagente (o nome do arquivo, sem "agent-").
    pub id: String,
    /// O subagente que criou este; `None` (`null` no JSON) quando foi o agente principal.
    pub parent_id: Option<String>,
    pub description: String,
    pub agent_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    pub status: AgentStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<i64>,
    /// A última escrita no histórico do subagente (ou o fim, se já terminou).
    pub updated_at: i64,
    /// O último passo: a ferramenta em uso ou o começo do último texto.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity: Option<String>,
    pub depth: u32,
}

/// pending: ainda não começou · running: em andamento · done: concluída.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Pending,
    Running,
    Done,
}

/// Uma tarefa da lista de tarefas da sessão (a ferramenta TaskCreate do Claude Code).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskView {
    /// O id que o Claude Code dá à tarefa ("1", "2"...).
    pub id: String,
    /// O título, sem o "Etapa N · " do começo.
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// O que ela está fazendo enquanto está em andamento ("Escrevendo os testes").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_form: Option<String>,
    pub status: TaskStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub finished_at: Option<i64>,
}

/// Uma etapa do plano: as tarefas com o mesmo "Etapa N · " no título (ou, sem ele, o mesmo
/// `metadata.etapa`). As tarefas sem etapa nenhuma ficam numa etapa sem número nem nome.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StageView {
    /// O N do "Etapa N · ".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub number: Option<u32>,
    /// O nome da etapa, do `metadata.etapa` ("Implementar").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub tasks: Vec<TaskView>,
}

/// A lista de tarefas da sessão, em etapas, na ordem do plano.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PlanView {
    pub stages: Vec<StageView>,
    /// A última mudança na lista.
    pub updated_at: i64,
}

/// Uma pasta de configuração do Claude Code, que é uma conta (ex.: ~/.claude-trabalho = "Trabalho").
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub dir: String,
    pub name: String,
    /// O comando que abre o Claude nessa conta (ex.: "claude-trabalho"), para retomar uma sessão.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SessionView {
    /// Único entre as pastas de configuração: pasta + id da sessão.
    pub key: String,
    pub session_id: String,
    pub config_dir: String,
    /// O nome da conta (da pasta de configuração).
    pub account: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_command: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    pub cwd: String,
    pub project: String,
    /// O tema: o nome dado por você ou o título que o Claude gera.
    pub title: String,
    /// O seu último pedido nessa sessão.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_prompt: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub git_branch: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub permission_mode: Option<String>,
    pub status: SessionStatus,
    /// O motivo da espera, como o Claude Code grava (ex.: "input needed").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub waiting_for: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_since: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<i64>,
    pub updated_at: i64,
    pub agents: Vec<AgentView>,
    /// A lista de tarefas da sessão, quando o Claude montou uma.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plan: Option<PlanView>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub generated_at: i64,
    pub config_dirs: Vec<String>,
    /// Por quanto tempo uma sessão encerrada continua na lista.
    pub retention_ms: i64,
    pub sessions: Vec<SessionView>,
}
