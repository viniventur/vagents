//! Os agentes de um Workflow (a ferramenta que orquestra vários subagentes por um script):
//! `<sessão>/subagents/workflows/<run>/agent-<id>.meta.json` e `agent-<id>.jsonl`, como os outros
//! subagentes, e o `journal.jsonl` do run, com um `started` quando um agente começa e um `result`
//! quando ele termina. O meta desses agentes nunca ganha o "finished": quem diz que acabou é o journal.
//!
//! Na tela, cada run vira um cartão "workflow" ligado ao agente principal, com os agentes dele como
//! filhos.

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::clock::system_time_ms;
use crate::jsonl::JsonlTail;
use crate::model::{AgentStatus, AgentView, SessionStatus};
use crate::subagents::{agent_id, contains, AgentTracker};
use crate::transcript::{clip, MAX_ACTIVITY};

/// Sem `result` no journal e sem escrever há mais que isso, o agente parou sem terminar. Uma
/// ferramenta em primeiro plano pode deixá-lo calado por até 10 minutos.
pub(crate) const WORKFLOW_SILENCE_MS: i64 = 15 * 60_000;
/// O journal escrito há pouco: o Workflow está passando de um agente para o próximo.
const JOURNAL_RECENT_MS: i64 = 120_000;
/// O tamanho máximo do título do cartão.
const MAX_TITLE: usize = 100;
/// O texto que a ferramenta Workflow devolve ao lançar um run (com o "Summary" e o "Script file").
const LAUNCH_MARKER: &str = "Workflow launched in background";

pub(crate) fn workflow_agent_status(
    done: bool,
    interrupted: bool,
    session: SessionStatus,
    last_write_at: i64,
    now: i64,
) -> AgentStatus {
    if done {
        AgentStatus::Done
    } else if interrupted || session == SessionStatus::Ended {
        // O Workflow roda dentro do processo do Claude Code: fechado o processo, ele parou junto.
        AgentStatus::Interrupted
    } else if now.saturating_sub(last_write_at) < WORKFLOW_SILENCE_MS {
        AgentStatus::Running
    } else {
        AgentStatus::Interrupted
    }
}

/// Um run de Workflow: o journal e os agentes da pasta dele.
pub(crate) struct WorkflowRun {
    pub(crate) id: String,
    dir: PathBuf,
    agents: Vec<AgentTracker>,
    agent_ids: HashSet<String>,
    journal: JsonlTail,
    journal_mtime: i64,
    journal_created: Option<i64>,
    /// Os agentes com `result` no journal.
    done: HashSet<String>,
    title: Option<String>,
    title_searched: bool,
}

impl WorkflowRun {
    pub(crate) fn new(id: String, dir: PathBuf) -> WorkflowRun {
        let journal = JsonlTail::new(dir.join("journal.jsonl"), 0);
        WorkflowRun {
            id,
            dir,
            agents: Vec::new(),
            agent_ids: HashSet::new(),
            journal,
            journal_mtime: 0,
            journal_created: None,
            done: HashSet::new(),
            title: None,
            title_searched: false,
        }
    }

    /// `transcript`: o histórico da sessão, onde está o título do run (lido uma vez só).
    pub(crate) fn refresh(&mut self, transcript: &Path) {
        if let Ok(st) = fs::metadata(self.dir.join("journal.jsonl")) {
            self.journal_mtime = st.modified().map(system_time_ms).unwrap_or(0);
            if self.journal_created.is_none() {
                self.journal_created = st.created().map(system_time_ms).ok().filter(|&t| t > 0);
            }
        }
        for line in self.journal.read_new() {
            let Ok(Value::Object(e)) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            if e.get("type").and_then(Value::as_str) != Some("result") {
                continue;
            }
            if let Some(id) = e.get("agentId").and_then(Value::as_str) {
                self.done.insert(id.to_string());
            }
        }
        if let Ok(entries) = fs::read_dir(&self.dir) {
            for entry in entries.flatten() {
                let name = entry.file_name();
                let Some(id) = name.to_str().and_then(agent_id) else {
                    continue;
                };
                if self.agent_ids.insert(id.to_string()) {
                    self.agents
                        .push(AgentTracker::new(self.dir.clone(), id.to_string()));
                }
            }
        }
        for agent in &mut self.agents {
            agent.refresh();
        }
        if !self.title_searched {
            self.title_searched = true;
            self.title = find_title(transcript, &self.id);
        }
    }

    /// O cartão do run e, ligados a ele, os agentes. Um run ainda sem agente não aparece.
    pub(crate) fn views(&self, session: SessionStatus, now: i64) -> Vec<AgentView> {
        let mut children: Vec<AgentView> = self
            .agents
            .iter()
            .filter(|agent| agent.meta.is_some() || agent.updated_at > 0)
            .map(|agent| {
                let mut view = agent.view(session, now);
                let meta = agent.meta.as_ref();
                view.status = workflow_agent_status(
                    self.done.contains(&agent.id) || meta.is_some_and(|m| m.finished),
                    agent.info.interrupted == Some(true),
                    session,
                    agent.updated_at,
                    now,
                );
                view.parent_id = Some(self.id.clone());
                view.depth = 2;
                if let Some(phase) = meta.and_then(|m| m.workflow_phase.clone()) {
                    view.agent_type = phase;
                }
                view
            })
            .collect();
        if children.is_empty() {
            return children;
        }
        children.sort_by_key(|agent| agent.started_at.unwrap_or(0));

        let newest_running = children
            .iter()
            .rev()
            .find(|agent| agent.status == AgentStatus::Running);
        let between_agents = session != SessionStatus::Ended
            && now.saturating_sub(self.journal_mtime) < JOURNAL_RECENT_MS;
        let status = if newest_running.is_some() || between_agents {
            AgentStatus::Running
        } else if children
            .iter()
            .all(|agent| agent.status == AgentStatus::Done)
        {
            AgentStatus::Done
        } else {
            AgentStatus::Interrupted
        };
        let activity = match newest_running {
            Some(agent) => Some(clip(
                &format!("{}: {}", agent.agent_type, agent.description),
                MAX_ACTIVITY,
            )),
            None if status == AgentStatus::Running => None,
            None => Some(agent_count(children.len())),
        };
        let group = AgentView {
            id: self.id.clone(),
            parent_id: None,
            description: self.title.clone().unwrap_or_else(|| "Workflow".to_string()),
            agent_type: "workflow".to_string(),
            name: None,
            model: children.iter().rev().find_map(|agent| agent.model.clone()),
            status,
            started_at: self
                .journal_created
                .or_else(|| children.iter().filter_map(|agent| agent.started_at).min()),
            updated_at: children
                .iter()
                .map(|agent| agent.updated_at)
                .max()
                .unwrap_or(0)
                .max(self.journal_mtime),
            activity,
            depth: 1,
        };
        let mut views = Vec::with_capacity(children.len() + 1);
        views.push(group);
        views.extend(children);
        views
    }
}

fn agent_count(n: usize) -> String {
    if n == 1 {
        "1 agente".to_string()
    } else {
        format!("{n} agentes")
    }
}

/// O título de um run: o "Summary" que a ferramenta Workflow devolveu ao lançá-lo (a descrição do
/// script), achado no histórico da sessão; sem ele, o nome do arquivo do script.
pub(crate) fn find_title(transcript: &Path, run_id: &str) -> Option<String> {
    let mut reader = BufReader::new(File::open(transcript).ok()?);
    let mut buf = Vec::new();
    loop {
        buf.clear();
        match reader.read_until(b'\n', &mut buf) {
            Ok(0) | Err(_) => return None,
            Ok(_) => {}
        }
        if !contains(&buf, LAUNCH_MARKER.as_bytes()) || !contains(&buf, run_id.as_bytes()) {
            continue;
        }
        let Ok(Value::Object(e)) = serde_json::from_slice::<Value>(&buf) else {
            continue;
        };
        let found = tool_result_texts(&e)
            .into_iter()
            .find(|text| text.contains(LAUNCH_MARKER) && text.contains(run_id));
        if let Some(text) = found {
            return title_from_launch(&text);
        }
    }
}

/// Os textos dos resultados de ferramenta de uma linha do histórico.
fn tool_result_texts(e: &serde_json::Map<String, Value>) -> Vec<String> {
    let Some(Value::Array(blocks)) = e.get("message").and_then(|m| m.get("content")) else {
        return Vec::new();
    };
    let mut texts = Vec::new();
    for block in blocks.iter().filter_map(Value::as_object) {
        if block.get("type").and_then(Value::as_str) != Some("tool_result") {
            continue;
        }
        match block.get("content") {
            Some(Value::String(s)) => texts.push(s.clone()),
            Some(Value::Array(parts)) => texts.extend(
                parts
                    .iter()
                    .filter_map(|p| p.get("text").and_then(Value::as_str))
                    .map(str::to_string),
            ),
            _ => {}
        }
    }
    texts
}

pub(crate) fn title_from_launch(text: &str) -> Option<String> {
    let field = |name: &str| {
        text.lines()
            .find_map(|l| l.trim().strip_prefix(name).map(|v| v.trim().to_string()))
            .filter(|v| !v.is_empty())
    };
    if let Some(summary) = field("Summary:") {
        // O parêntese do fim costuma ser detalhe ("(v4: o v3 mais ...)").
        let short = match summary.find(" (") {
            Some(i) if i >= 20 => summary[..i].to_string(),
            _ => summary,
        };
        return Some(clip(&short, MAX_TITLE));
    }
    let script = field("Script file:")?;
    let file = script.rsplit(['\\', '/']).next().unwrap_or(&script);
    let stem = file.rsplit_once('.').map_or(file, |(stem, _)| stem);
    (!stem.is_empty()).then(|| stem.to_string())
}
