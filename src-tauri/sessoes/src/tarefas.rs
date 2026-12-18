//! A lista de tarefas de uma sessão: o que o Claude Code grava quando usa as ferramentas TaskCreate e
//! TaskUpdate (nos modelos novos, ligadas pelo `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`).
//!
//! - `<config>/tasks/<sessão>/<id>.json`: o estado de cada tarefa (`subject`, `description`,
//!   `activeForm`, `status` e `metadata`), reescrito a cada mudança. A tarefa apagada some da pasta.
//! - O histórico da sessão: o `toolUseResult` de cada chamada, `{task: {id, ...}}` quando a tarefa
//!   nasce e `{taskId, statusChange: {from, to}}` quando ela muda de estado, com o horário da linha.
//!   Daí vêm os horários de cada tarefa.
//!
//! As etapas são uma convenção, pedida no CLAUDE.md: o título começa com "Etapa N · " e o nome da
//! etapa vai em `metadata.etapa`.

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::clock::{parse_iso_ms, system_time_ms};
use crate::json::{js_trim, text, Json};
use crate::model::{PlanView, StageView, TaskStatus, TaskView};
use crate::subagents::contains;
use crate::transcript::{clip, parse_line, MAX_ACTIVITY};

/// Numa sessão encerrada, a pasta é relida no máximo a cada 10 s.
const ENDED_EVERY_MS: i64 = 10_000;
const MAX_TITLE: usize = 200;
const MAX_DESCRIPTION: usize = 600;

/// As palavras que abrem o título de uma tarefa com etapa ("Etapa 2 · Escrever os testes").
const STAGE_WORDS: [&str; 4] = ["etapa", "fase", "stage", "phase"];

/// O que interessa de um arquivo de tarefa.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct TaskFile {
    pub(crate) id: String,
    pub(crate) subject: String,
    pub(crate) description: Option<String>,
    pub(crate) active_form: Option<String>,
    pub(crate) status: TaskStatus,
    /// O nome da etapa, do `metadata.etapa`.
    pub(crate) stage_name: Option<String>,
    /// O número da etapa que veio no `metadata.etapa` ("2", "Etapa 2 · Implementar").
    pub(crate) stage_number: Option<u32>,
    /// O `metadata.etapa` inteiro quando ele é só uma palavra e um número ("Fase 14"): vira o nome
    /// da etapa se o título der a ela outro número ("Etapa 13 · Fase 14: travas").
    pub(crate) stage_label: Option<String>,
}

/// Um arquivo da pasta e o que se leu dele da última vez. `task` é None quando ele não era uma
/// tarefa (ou estava pela metade e não havia leitura anterior).
struct Seen {
    mtime_ms: i64,
    size: u64,
    task: Option<TaskFile>,
}

/// Os horários de uma tarefa, tirados do histórico.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Times {
    created_at: Option<i64>,
    started_at: Option<i64>,
    finished_at: Option<i64>,
}

/// Acompanha a lista de tarefas de uma sessão.
pub(crate) struct TaskList {
    dir: PathBuf,
    /// Pelo nome do arquivo.
    files: HashMap<String, Seen>,
    /// Pelo id da tarefa.
    times: HashMap<String, Times>,
    read_at: Option<i64>,
    history_read: bool,
}

impl TaskList {
    /// `config_dir`: a pasta de configuração da sessão; `session_id`: o id dela.
    pub(crate) fn new(config_dir: &str, session_id: &str) -> TaskList {
        TaskList {
            dir: Path::new(config_dir).join("tasks").join(session_id),
            files: HashMap::new(),
            times: HashMap::new(),
            read_at: None,
            history_read: false,
        }
    }

    /// Já leu o histórico atrás dos horários? Antes disso, as linhas novas do histórico não contam:
    /// a leitura do começo pega também essas.
    pub(crate) fn history_read(&self) -> bool {
        self.history_read
    }

    /// O histórico da sessão mudou de arquivo: os horários são lidos de novo, do começo.
    pub(crate) fn forget_history(&mut self) {
        self.history_read = false;
        self.times.clear();
    }

    pub(crate) fn has_tasks(&self) -> bool {
        self.files.values().any(|seen| seen.task.is_some())
    }

    /// Relê a pasta das tarefas, abrindo só os arquivos que mudaram. Numa sessão encerrada, no máximo
    /// a cada 10 s.
    pub(crate) fn refresh(&mut self, now: i64, ended: bool) {
        if ended
            && self
                .read_at
                .is_some_and(|at| now.saturating_sub(at) < ENDED_EVERY_MS)
        {
            return;
        }
        self.read_at = Some(now);
        let Ok(entries) = fs::read_dir(&self.dir) else {
            self.files.clear();
            return;
        };
        let mut present = HashSet::new();
        for entry in entries.flatten() {
            let name = entry.file_name();
            let Some(name) = name.to_str() else {
                continue;
            };
            // O ".lock" e o que mais aparecer na pasta não são tarefas.
            let Some(stem) = name.strip_suffix(".json") else {
                continue;
            };
            if stem.is_empty() || stem.starts_with('.') {
                continue;
            }
            let Ok(st) = entry.metadata() else {
                continue;
            };
            if !st.is_file() {
                continue;
            }
            present.insert(name.to_string());
            let mtime_ms = st.modified().map(system_time_ms).unwrap_or(0);
            let size = st.len();
            if self
                .files
                .get(name)
                .is_some_and(|seen| seen.mtime_ms == mtime_ms && seen.size == size)
            {
                continue;
            }
            // Preso ou sumido agora: tenta de novo no próximo tick.
            let Ok(content) = fs::read_to_string(entry.path()) else {
                continue;
            };
            let task = parse_task(&content, stem);
            if task.is_none() {
                // Pego no meio da escrita: fica o que se leu antes, até o arquivo mudar de novo.
                if let Some(seen) = self.files.get_mut(name) {
                    seen.mtime_ms = mtime_ms;
                    seen.size = size;
                    continue;
                }
            }
            self.files.insert(
                name.to_string(),
                Seen {
                    mtime_ms,
                    size,
                    task,
                },
            );
        }
        self.files.retain(|name, _| present.contains(name));
    }

    /// Lê o histórico do começo até `until`, onde o acompanhamento das linhas novas começa. Só as
    /// linhas com o resultado de um TaskCreate ou de um TaskUpdate viram JSON.
    pub(crate) fn read_history(&mut self, transcript: &Path, until: u64) {
        self.history_read = true;
        self.times.clear();
        let Ok(file) = File::open(transcript) else {
            return;
        };
        let mut reader = BufReader::new(file.take(until));
        let mut buf = Vec::new();
        loop {
            buf.clear();
            match reader.read_until(b'\n', &mut buf) {
                Ok(0) | Err(_) => return,
                Ok(_) => {}
            }
            if worth_parsing(&buf) {
                if let Some(e) = parse_line(&String::from_utf8_lossy(&buf)) {
                    self.apply_entry(&e);
                }
            }
        }
    }

    /// Uma linha nova do histórico da sessão.
    pub(crate) fn apply_history_line(&mut self, line: &str) {
        if !worth_parsing(line.as_bytes()) {
            return;
        }
        if let Some(e) = parse_line(line) {
            self.apply_entry(&e);
        }
    }

    fn apply_entry(&mut self, e: &Json) {
        // As linhas de subagente não mexem na lista da sessão.
        if e.get("isSidechain") == Some(&Value::Bool(true)) {
            return;
        }
        let Some(at) = e
            .get("timestamp")
            .and_then(Value::as_str)
            .and_then(parse_iso_ms)
        else {
            return;
        };
        let Some(result) = e.get("toolUseResult").and_then(Value::as_object) else {
            return;
        };
        if let Some(task) = result.get("task").and_then(Value::as_object) {
            // A tarefa nasce: começa do zero, mesmo que o id já tenha sido de outra.
            if let Some(id) = id_text(task.get("id")) {
                self.times.insert(
                    id,
                    Times {
                        created_at: Some(at),
                        ..Times::default()
                    },
                );
            }
            return;
        }
        let Some(change) = result.get("statusChange").and_then(Value::as_object) else {
            return;
        };
        let Some(id) = id_text(result.get("taskId")) else {
            return;
        };
        let times = self.times.entry(id).or_default();
        match change.get("to").and_then(Value::as_str) {
            Some("in_progress") => {
                // Reaberta depois de concluída: o começo continua o da primeira vez.
                times.started_at = times.started_at.or(Some(at));
                times.finished_at = None;
            }
            Some("completed") => times.finished_at = Some(at),
            Some("pending") => times.finished_at = None,
            _ => {}
        }
    }

    /// O plano para a tela: as etapas na ordem do número delas, cada uma com as tarefas na ordem do
    /// id. None sem tarefa nenhuma.
    pub(crate) fn view(&self) -> Option<PlanView> {
        let mut tasks: Vec<(&TaskFile, i64)> = self
            .files
            .values()
            .filter_map(|seen| seen.task.as_ref().map(|task| (task, seen.mtime_ms)))
            .collect();
        if tasks.is_empty() {
            return None;
        }
        tasks.sort_by(|a, b| compare_ids(&a.0.id, &b.0.id));
        let updated_at = tasks.iter().map(|(_, mtime)| *mtime).max().unwrap_or(0);

        // O número de cada tarefa: o do título, senão o do metadata, senão o de outra tarefa com o
        // mesmo nome de etapa. O nome: o do metadata, ou o metadata inteiro quando ele numera outra
        // coisa ("Etapa 13 · …" com a etapa "Fase 14").
        let parsed: Vec<(Option<u32>, &str, Option<String>)> = tasks
            .iter()
            .map(|(task, _)| {
                let (number, title) = split_stage(&task.subject);
                let name = task
                    .stage_name
                    .clone()
                    .or_else(|| match (number, task.stage_number) {
                        (Some(a), Some(b)) if a != b => task.stage_label.clone(),
                        _ => None,
                    });
                (number.or(task.stage_number), title, name)
            })
            .collect();
        let mut number_of_name: HashMap<String, u32> = HashMap::new();
        for (number, _, name) in &parsed {
            if let (Some(number), Some(name)) = (number, name) {
                number_of_name.entry(name.to_lowercase()).or_insert(*number);
            }
        }

        let mut stages: Vec<(StageKey, usize, StageView)> = Vec::new();
        for (index, ((task, mtime), (number, title, name))) in tasks.iter().zip(&parsed).enumerate()
        {
            let number = number.or_else(|| {
                name.as_ref()
                    .and_then(|name| number_of_name.get(&name.to_lowercase()).copied())
            });
            let key = match (number, name) {
                (Some(number), _) => StageKey::Number(number),
                (None, Some(name)) => StageKey::Name(name.to_lowercase()),
                (None, None) => StageKey::Loose,
            };
            let view = self.task_view(task, title, *mtime);
            match stages.iter_mut().find(|(k, _, _)| *k == key) {
                Some((_, _, stage)) => {
                    if stage.name.is_none() {
                        stage.name.clone_from(name);
                    }
                    stage.tasks.push(view);
                }
                None => stages.push((
                    key,
                    index,
                    StageView {
                        number,
                        name: name.clone(),
                        tasks: vec![view],
                    },
                )),
            }
        }
        stages.sort_by_key(|(key, first, _)| match key {
            StageKey::Number(number) => (0, *number, *first),
            StageKey::Name(_) => (1, 0, *first),
            StageKey::Loose => (2, 0, *first),
        });
        Some(PlanView {
            stages: stages.into_iter().map(|(_, _, stage)| stage).collect(),
            updated_at,
        })
    }

    fn task_view(&self, task: &TaskFile, title: &str, mtime: i64) -> TaskView {
        let times = self.times.get(&task.id).copied().unwrap_or_default();
        // Sem o horário no histórico (a mudança veio de um subagente, ou o histórico não foi lido), a
        // última escrita do arquivo serve de aproximação.
        let started_at = match task.status {
            TaskStatus::Running => times.started_at.or(Some(mtime)),
            _ => times.started_at,
        };
        let finished_at = match task.status {
            TaskStatus::Done => times.finished_at.or(Some(mtime)),
            _ => None,
        };
        TaskView {
            id: task.id.clone(),
            title: clip(title, MAX_TITLE),
            description: task.description.clone(),
            active_form: task.active_form.clone(),
            status: task.status,
            created_at: times.created_at,
            started_at,
            finished_at,
        }
    }
}

/// Como se agrupam as tarefas: pelo número da etapa, senão pelo nome, senão numa etapa à parte.
#[derive(Clone, Debug, PartialEq, Eq)]
enum StageKey {
    Number(u32),
    Name(String),
    Loose,
}

/// A linha é o resultado de um TaskCreate ou de um TaskUpdate que mudou o estado? (Sem ler o JSON.)
fn worth_parsing(line: &[u8]) -> bool {
    contains(line, b"\"toolUseResult\"")
        && (contains(line, b"\"statusChange\"") || contains(line, b"\"task\":{"))
}

/// Um arquivo de tarefa. None se não for uma (sem título, apagada, ou JSON pela metade).
pub(crate) fn parse_task(content: &str, file_id: &str) -> Option<TaskFile> {
    let Ok(Value::Object(task)) = serde_json::from_str::<Value>(content) else {
        return None;
    };
    let subject = text(task.get("subject"))?;
    let status = match task.get("status").and_then(Value::as_str) {
        Some("in_progress") => TaskStatus::Running,
        Some("completed") => TaskStatus::Done,
        Some("deleted") => return None,
        _ => TaskStatus::Pending,
    };
    let (stage_number, stage_name, stage_label) = match task
        .get("metadata")
        .and_then(Value::as_object)
        .and_then(|metadata| metadata.get("etapa"))
    {
        Some(Value::String(raw)) => {
            let (number, name) = split_numbered(raw);
            // "Fase 14" (uma palavra e o número, sem nome): guardado inteiro, para o caso de o título
            // numerar a etapa de outro jeito.
            let label = (name.is_empty() && split_stage(raw).0.is_some())
                .then(|| clip(js_trim(raw), MAX_ACTIVITY));
            (
                number,
                (!name.is_empty()).then(|| clip(name, MAX_ACTIVITY)),
                label,
            )
        }
        Some(Value::Number(n)) => (n.as_u64().and_then(|n| u32::try_from(n).ok()), None, None),
        _ => (None, None, None),
    };
    Some(TaskFile {
        id: id_text(task.get("id")).unwrap_or_else(|| file_id.to_string()),
        subject,
        description: text(task.get("description")).map(|d| clip(&d, MAX_DESCRIPTION)),
        active_form: text(task.get("activeForm")).map(|a| clip(&a, MAX_ACTIVITY)),
        status,
        stage_name,
        stage_number,
        stage_label,
    })
}

/// Um id de tarefa: texto ("3") ou número (3).
fn id_text(value: Option<&Value>) -> Option<String> {
    match value? {
        Value::String(_) => text(value),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

/// Os ids na ordem de criação: os numéricos pelo valor ("2" antes de "10"), os outros depois, pelo texto.
fn compare_ids(a: &str, b: &str) -> Ordering {
    match (a.parse::<u64>(), b.parse::<u64>()) {
        (Ok(x), Ok(y)) => x.cmp(&y),
        (Ok(_), Err(_)) => Ordering::Less,
        (Err(_), Ok(_)) => Ordering::Greater,
        (Err(_), Err(_)) => a.cmp(b),
    }
}

/// "Etapa 2 · Escrever os testes" → (Some(2), "Escrever os testes"). Vale também "Fase", "Stage" e
/// "Phase", com qualquer caixa, e ":", "-", "–", "—", ".", ")" ou "|" no lugar do "·". Sem o
/// prefixo, o título fica como veio.
pub(crate) fn split_stage(subject: &str) -> (Option<u32>, &str) {
    let trimmed = js_trim(subject);
    for word in STAGE_WORDS {
        let Some(head) = trimmed.get(..word.len()) else {
            continue;
        };
        if !head.eq_ignore_ascii_case(word) {
            continue;
        }
        let (number, rest) = split_number(&trimmed[word.len()..]);
        let Some(number) = number else {
            continue;
        };
        // "Etapa 2" sozinho: o título é ele mesmo.
        return (Some(number), if rest.is_empty() { trimmed } else { rest });
    }
    (None, trimmed)
}

/// O nome de uma etapa, que pode vir com o número na frente ("2. Implementar", "Etapa 2 ·
/// Implementar") ou ser só o número ("2").
fn split_numbered(raw: &str) -> (Option<u32>, &str) {
    let (number, rest) = split_stage(raw);
    if number.is_some() {
        // "Etapa 2" sozinho não tem nome.
        return (number, if rest == js_trim(raw) { "" } else { rest });
    }
    let (number, rest) = split_number(js_trim(raw));
    match number {
        Some(number) => (Some(number), rest),
        None => (None, js_trim(raw)),
    }
}

/// " 2 · resto" → (Some(2), "resto"); sem número no começo, (None, o texto aparado).
fn split_number(value: &str) -> (Option<u32>, &str) {
    let value = value.trim_start();
    let digits = value.bytes().take_while(u8::is_ascii_digit).count();
    let Some(number) = value[..digits].parse::<u32>().ok() else {
        return (None, js_trim(value));
    };
    let rest = value[digits..].trim_start();
    let rest = rest
        .strip_prefix(|c: char| matches!(c, '·' | ':' | '-' | '–' | '—' | '.' | ')' | '|'))
        .unwrap_or(rest);
    (Some(number), js_trim(rest))
}
