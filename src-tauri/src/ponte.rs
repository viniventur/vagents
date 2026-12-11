//! A ponte entre o hook do Claude Code e o app (o hook está em hook.rs).
//!
//! Quando vai te perguntar algo, o Claude Code roda `vagents.exe --responder` e manda o pedido pelo stdin.
//! O --responder acha o app pelo ponte.json (a porta e um token, na pasta de configuração), manda o pedido
//! numa linha por TCP em 127.0.0.1 e espera a resposta, que imprime para o Claude Code. Com o app fechado,
//! ele sai sem imprimir nada, e o terminal pergunta como sempre.
//!
//! O que se sabe do Claude Code (2.1.345, conferido com uma sessão de verdade): o terminal mostra a
//! pergunta ao mesmo tempo que o hook roda, e vale a primeira resposta. Respondida no terminal, o Claude
//! Code segue em frente sem matar o hook, que fica esperando até o tempo dele acabar. Por isso o app fecha
//! o popup sozinho quando vê que a sessão deixou de esperar (Pedidos::passadas) e responde vazio ao hook.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use vagents_sessoes::model::{SessionStatus, SessionView, Snapshot};

/// O endereço da ponte, na pasta de configuração do app.
pub const ARQUIVO: &str = "ponte.json";
/// A pasta de configuração do app em %APPDATA% (o identifier do tauri.conf.json): o --responder roda sem o
/// Tauri e acha o ponte.json por aqui.
pub const IDENTIFICADOR: &str = "br.com.viniciusventura.vagents";
/// O maior pedido aceito (um Write traz o arquivo inteiro; um plano, o texto todo).
const MAIOR_PEDIDO: u64 = 16 * 1024 * 1024;
/// Quanto o --responder espera para conectar: o app aberto responde na hora.
const CONECTAR_MS: u64 = 500;

/// O que fica no ponte.json.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Endereco {
    pub porta: u16,
    pub token: String,
}

/// A linha que o --responder manda ao app: o token e o pedido do Claude Code, como veio.
#[derive(Serialize, Deserialize)]
struct Envelope {
    token: String,
    entrada: Value,
}

/// Um pedido do Claude Code esperando você, como o popup mostra.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Pergunta {
    pub id: u64,
    /// Quando chegou (ms).
    pub chegou: i64,
    /// O id da sessão do Claude Code.
    pub sessao: String,
    /// A chave da sessão na tela (pasta|id), quando ela está no retrato; abre a sessão.
    pub chave: String,
    /// O nome da sessão como a tela mostra (vazio até achar a sessão no retrato).
    pub titulo: String,
    pub projeto: String,
    /// A ferramenta que pede: AskUserQuestion, ExitPlanMode, Bash, Edit, mcp__...
    pub ferramenta: String,
    /// O tool_input, como veio.
    pub entrada: Value,
    /// O permission_suggestions (as opções de "sempre permitir"), ou uma lista vazia.
    pub sugestoes: Value,
    /// O tipo do subagente que pede, quando não é o agente principal.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub agente: Option<String>,
    /// O modo de permissão da sessão (default, plan, acceptEdits...).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modo: Option<String>,
    /// O exemplo do "Testar" dos Ajustes: responder só fecha.
    pub teste: bool,
}

fn texto(valor: &Value, campo: &str) -> Option<String> {
    valor.get(campo).and_then(Value::as_str).map(str::trim).filter(|t| !t.is_empty()).map(String::from)
}

/// O último pedaço de um caminho do Windows ou do Unix.
fn ultimo_pedaco(caminho: &str) -> String {
    caminho.trim_end_matches(['\\', '/']).rsplit(['\\', '/']).next().unwrap_or_default().to_string()
}

impl Pergunta {
    /// O pedido que o hook mandou (o JSON do PermissionRequest), ainda sem o id e o nome da sessão. Outro
    /// evento, ou um pedido sem ferramenta ou sem sessão, não vira pergunta.
    pub fn da_entrada(entrada: &Value, agora: i64) -> Option<Pergunta> {
        if texto(entrada, "hook_event_name").as_deref() != Some(crate::hook::EVENTO) {
            return None;
        }
        let sugestoes = entrada.get("permission_suggestions").filter(|s| s.is_array()).cloned();
        Some(Pergunta {
            id: 0,
            chegou: agora,
            sessao: texto(entrada, "session_id")?,
            chave: String::new(),
            titulo: String::new(),
            projeto: texto(entrada, "cwd").map(|c| ultimo_pedaco(&c)).unwrap_or_default(),
            ferramenta: texto(entrada, "tool_name")?,
            entrada: entrada.get("tool_input").cloned().unwrap_or(Value::Object(Default::default())),
            sugestoes: sugestoes.unwrap_or(Value::Array(Vec::new())),
            agente: texto(entrada, "agent_type"),
            modo: texto(entrada, "permission_mode"),
            teste: false,
        })
    }

    /// Põe o nome e o projeto da sessão, se ela estiver no retrato. Devolve se mudou algo.
    pub fn nomear(&mut self, retrato: &Snapshot, nome: impl Fn(&SessionView) -> String) -> bool {
        let Some(s) = retrato.sessions.iter().find(|s| s.session_id == self.sessao) else {
            return false;
        };
        let (chave, titulo) = (s.key.clone(), nome(s));
        let mudou = self.chave != chave || self.titulo != titulo || self.projeto != s.project;
        self.chave = chave;
        self.titulo = titulo;
        self.projeto = s.project.clone();
        mudou
    }

    /// A pergunta já passou, respondida no terminal ou com a sessão encerrada? Ela passou quando a sessão,
    /// depois que a pergunta chegou, mudou para um estado que não é o de esperar (no teste, só fecha
    /// quando você responde). Fora do retrato (uma sessão do `claude -p`, que não tem terminal), ela fica
    /// até você responder ou o hook desistir.
    pub fn passou(&self, sessao: Option<&SessionView>) -> bool {
        match sessao {
            _ if self.teste => false,
            None => false,
            Some(s) if s.status == SessionStatus::Ended => true,
            Some(s) => s.status != SessionStatus::Waiting && s.status_since.is_some_and(|t| t > self.chegou),
        }
    }
}

/// Os pedidos esperando você, na ordem em que chegaram, cada um com o canal da resposta (o teste não tem).
#[derive(Default)]
pub struct Pedidos {
    lista: Mutex<Vec<(Pergunta, Option<Sender<String>>)>>,
    proximo: AtomicU64,
}

impl Pedidos {
    /// Guarda o pedido e devolve o id dele.
    pub fn entrar(&self, mut pergunta: Pergunta, resposta: Option<Sender<String>>) -> u64 {
        let id = self.proximo.fetch_add(1, Ordering::Relaxed) + 1;
        pergunta.id = id;
        self.lista.lock().unwrap().push((pergunta, resposta));
        id
    }

    pub fn lista(&self) -> Vec<Pergunta> {
        self.lista.lock().unwrap().iter().map(|(p, _)| p.clone()).collect()
    }

    pub fn vazia(&self) -> bool {
        self.lista.lock().unwrap().is_empty()
    }

    /// Tira o pedido e manda a resposta ao hook (vazia: o Claude Code segue com o terminal). Devolve se o
    /// pedido ainda estava esperando.
    pub fn responder(&self, id: u64, saida: String) -> bool {
        let tirado = {
            let mut lista = self.lista.lock().unwrap();
            lista.iter().position(|(p, _)| p.id == id).map(|i| lista.remove(i))
        };
        match tirado {
            Some((_, canal)) => {
                if let Some(canal) = canal {
                    let _ = canal.send(saida);
                }
                true
            }
            None => false,
        }
    }

    /// Tira todas as perguntas e deixa cada uma com o terminal (o responder foi desligado). Devolve se
    /// havia alguma.
    pub fn esvaziar(&self) -> bool {
        let tiradas: Vec<_> = self.lista.lock().unwrap().drain(..).collect();
        for (_, canal) in &tiradas {
            if let Some(canal) = canal {
                let _ = canal.send(String::new());
            }
        }
        !tiradas.is_empty()
    }

    /// Alguma pergunta dessa sessão (pelo id do Claude Code) está esperando?
    pub fn tem_da_sessao(&self, sessao: &str) -> bool {
        self.lista.lock().unwrap().iter().any(|(p, _)| p.sessao == sessao)
    }

    /// Dá nome às perguntas pelo retrato e devolve as que já passaram (veja Pergunta::passou). Devolve
    /// também se algum nome mudou.
    pub fn rever(&self, retrato: &Snapshot, nome: impl Fn(&SessionView) -> String) -> (Vec<u64>, bool) {
        let mut lista = self.lista.lock().unwrap();
        let mut passadas = Vec::new();
        let mut mudou = false;
        for (p, _) in lista.iter_mut() {
            mudou |= p.nomear(retrato, &nome);
            if p.passou(retrato.sessions.iter().find(|s| s.session_id == p.sessao)) {
                passadas.push(p.id);
            }
        }
        (passadas, mudou)
    }
}

/// O hook de verdade espera a resposta e, com ela, o JSON que o Claude Code lê.
pub fn saida_do_hook(decisao: &Value) -> Result<String, String> {
    let comportamento = decisao.get("behavior").and_then(Value::as_str);
    if !matches!(comportamento, Some("allow" | "deny")) {
        return Err("a resposta precisa ser allow ou deny".into());
    }
    let saida = serde_json::json!({
        "hookSpecificOutput": { "hookEventName": crate::hook::EVENTO, "decision": decisao }
    });
    Ok(saida.to_string())
}

/// Um token novo: 256 bits das chaves aleatórias que o Rust tira do sistema para os HashMap.
pub fn token_novo() -> String {
    let estado = std::collections::hash_map::RandomState::new();
    (0..4u64)
        .map(|i| {
            let mut h = estado.build_hasher();
            h.write_u64(i);
            h.write_u128(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
            format!("{:016x}", h.finish())
        })
        .collect()
}

/// O que a ponte pede ao app: um pedido chegou (o app devolve o id e o canal da resposta, ou None para
/// deixar com o terminal), e a conexão de um pedido caiu (o hook desistiu).
pub trait Destino: Send + Sync + 'static {
    fn chegou(&self, entrada: Value) -> Option<(u64, Receiver<String>)>;
    fn caiu(&self, id: u64);
}

/// Abre a ponte numa porta livre de 127.0.0.1 e atende cada pedido na sua linha de execução. Devolve o
/// endereço, para gravar no ponte.json.
pub fn abrir(destino: Arc<dyn Destino>) -> std::io::Result<Endereco> {
    let ouvinte = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    let endereco = Endereco { porta: ouvinte.local_addr()?.port(), token: token_novo() };
    let token = endereco.token.clone();
    std::thread::Builder::new().name("ponte".into()).spawn(move || {
        for conexao in ouvinte.incoming().flatten() {
            let (destino, token) = (destino.clone(), token.clone());
            let _ = std::thread::Builder::new().name("ponte-pedido".into()).spawn(move || atender(destino, conexao, &token));
        }
    })?;
    Ok(endereco)
}

fn atender(destino: Arc<dyn Destino>, mut conexao: TcpStream, token: &str) {
    let _ = conexao.set_read_timeout(Some(Duration::from_secs(10)));
    let mut linha = String::new();
    {
        let mut leitor = BufReader::new((&conexao).take(MAIOR_PEDIDO));
        if leitor.read_line(&mut linha).is_err() {
            return;
        }
    }
    let Ok(envelope) = serde_json::from_str::<Envelope>(&linha) else {
        return;
    };
    if envelope.token != token {
        return;
    }
    let saida = match destino.chegou(envelope.entrada) {
        Some((id, resposta)) => {
            let _ = conexao.set_read_timeout(None);
            // O --responder não manda mais nada: a leitura só volta quando a conexão cai (o Claude Code
            // desistiu do hook) ou quando a resposta já saiu e a conexão fecha.
            if let Ok(mut vigia) = conexao.try_clone() {
                let destino = destino.clone();
                let _ = std::thread::Builder::new().name("ponte-vigia".into()).spawn(move || {
                    let mut lixo = [0u8; 64];
                    while matches!(vigia.read(&mut lixo), Ok(n) if n > 0) {}
                    destino.caiu(id);
                });
            }
            resposta.recv().unwrap_or_default()
        }
        None => String::new(),
    };
    let _ = conexao.write_all(saida.as_bytes());
    let _ = conexao.write_all(b"\n");
    let _ = conexao.flush();
    let _ = conexao.shutdown(Shutdown::Both);
}

/// O lado do hook: manda o pedido ao app e espera a resposta. None: o app não está aberto, não
/// respondeu, ou respondeu algo que não é a saída de um hook.
pub fn perguntar(endereco: &Endereco, entrada: &str) -> Option<String> {
    let entrada: Value = serde_json::from_str(entrada).ok()?;
    let alvo = SocketAddr::from((Ipv4Addr::LOCALHOST, endereco.porta));
    let mut conexao = TcpStream::connect_timeout(&alvo, Duration::from_millis(CONECTAR_MS)).ok()?;
    let linha = serde_json::to_string(&Envelope { token: endereco.token.clone(), entrada }).ok()?;
    conexao.write_all(linha.as_bytes()).ok()?;
    conexao.write_all(b"\n").ok()?;
    conexao.flush().ok()?;
    let mut resposta = String::new();
    conexao.take(MAIOR_PEDIDO).read_to_string(&mut resposta).ok()?;
    let resposta = resposta.trim();
    // Só a saída de um hook: um outro programa que tenha pego a porta não fala por você.
    let valor: Value = serde_json::from_str(resposta).ok()?;
    valor.get("hookSpecificOutput")?;
    Some(resposta.to_string())
}

/// O ponte.json do app, pela %APPDATA%.
fn arquivo_do_endereco() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("APPDATA")?).join(IDENTIFICADOR).join(ARQUIVO))
}

/// O `vagents.exe --responder` que o hook roda: lê o pedido no stdin, leva ao app e imprime a resposta. Sem
/// o app, ou com qualquer falha, não imprime nada (o Claude Code segue com o terminal).
pub fn responder_ao_hook() {
    let mut entrada = String::new();
    if std::io::stdin().take(MAIOR_PEDIDO).read_to_string(&mut entrada).is_err() {
        return;
    }
    let Some(endereco) = arquivo_do_endereco()
        .and_then(|arquivo| std::fs::read_to_string(arquivo).ok())
        .and_then(|texto| serde_json::from_str::<Endereco>(&texto).ok())
    else {
        return;
    };
    if let Some(saida) = perguntar(&endereco, &entrada) {
        let mut stdout = std::io::stdout();
        let _ = stdout.write_all(saida.as_bytes());
        let _ = stdout.flush();
    }
}

/// O canal de uma pergunta: o app guarda o Sender, a ponte espera no Receiver.
pub fn canal() -> (Sender<String>, Receiver<String>) {
    mpsc::channel()
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    fn entrada(ferramenta: &str) -> Value {
        json!({
            "session_id": "3e48", "transcript_path": "C:\\u\\.claude\\projects\\D--x\\3e48.jsonl",
            "cwd": "D:\\trabalhos\\vagents", "permission_mode": "default", "hook_event_name": "PermissionRequest",
            "tool_name": ferramenta,
            "tool_input": { "questions": [{ "question": "Qual cor?", "header": "Cor", "multiSelect": false,
                "options": [{ "label": "Azul", "description": "Escolher azul" }, { "label": "Verde" }] }] },
        })
    }

    fn sessao(id: &str, status: SessionStatus, desde: Option<i64>) -> SessionView {
        let mut s: SessionView = serde_json::from_value(json!({
            "key": format!("C:/u/.claude|{id}"), "sessionId": id, "configDir": "C:/u/.claude", "account": "Pessoal",
            "cwd": "D:\\trabalhos\\vagents", "project": "vagents", "title": "Notificações", "status": status,
            "updatedAt": 0, "agents": []
        }))
        .unwrap();
        s.status_since = desde;
        s
    }

    fn retrato(sessions: Vec<SessionView>) -> Snapshot {
        Snapshot { generated_at: 0, config_dirs: vec![], retention_ms: 0, sessions }
    }

    #[test]
    fn le_o_pedido_do_hook() {
        let p = Pergunta::da_entrada(&entrada("AskUserQuestion"), 1000).unwrap();
        assert_eq!(p.sessao, "3e48");
        assert_eq!(p.ferramenta, "AskUserQuestion");
        assert_eq!(p.projeto, "vagents");
        assert_eq!(p.modo.as_deref(), Some("default"));
        assert_eq!(p.sugestoes, json!([]));
        assert_eq!(p.entrada["questions"][0]["question"], json!("Qual cor?"));
        assert!(p.agente.is_none() && p.titulo.is_empty());
    }

    #[test]
    fn so_o_permission_request_vira_pergunta() {
        let mut outro = entrada("Bash");
        outro["hook_event_name"] = json!("PreToolUse");
        assert!(Pergunta::da_entrada(&outro, 0).is_none());
        let mut sem_ferramenta = entrada("Bash");
        sem_ferramenta.as_object_mut().unwrap().remove("tool_name");
        assert!(Pergunta::da_entrada(&sem_ferramenta, 0).is_none());
    }

    #[test]
    fn da_o_nome_da_tela_quando_acha_a_sessao() {
        let mut p = Pergunta::da_entrada(&entrada("Bash"), 0).unwrap();
        assert!(!p.nomear(&retrato(vec![sessao("outra", SessionStatus::Waiting, None)]), |s| s.title.clone()));
        assert!(p.nomear(&retrato(vec![sessao("3e48", SessionStatus::Waiting, None)]), |_| "Meu nome".into()));
        assert_eq!((p.chave.as_str(), p.titulo.as_str()), ("C:/u/.claude|3e48", "Meu nome"));
    }

    #[test]
    fn passa_quando_a_sessao_deixa_de_esperar_depois_de_chegar() {
        let p = Pergunta::da_entrada(&entrada("Bash"), 1000).unwrap();
        // Ainda trabalhando desde antes: o terminal nem mostrou a pergunta ainda.
        assert!(!p.passou(Some(&sessao("3e48", SessionStatus::Running, Some(500)))));
        assert!(!p.passou(Some(&sessao("3e48", SessionStatus::Waiting, Some(1200)))));
        // Respondida no terminal: voltou a trabalhar depois que a pergunta chegou.
        assert!(p.passou(Some(&sessao("3e48", SessionStatus::Running, Some(1500)))));
        assert!(p.passou(Some(&sessao("3e48", SessionStatus::Idle, Some(1500)))));
        assert!(p.passou(Some(&sessao("3e48", SessionStatus::Ended, None))));
        // Sem a sessão no retrato (um claude -p), fica.
        assert!(!p.passou(None));
        let teste = Pergunta { teste: true, ..p };
        assert!(!teste.passou(Some(&sessao("3e48", SessionStatus::Ended, None))));
    }

    #[test]
    fn os_pedidos_respondem_uma_vez_e_saem() {
        let pedidos = Pedidos::default();
        let (envia, recebe) = canal();
        let p = Pergunta::da_entrada(&entrada("Bash"), 1000).unwrap();
        let id = pedidos.entrar(p.clone(), Some(envia));
        let outro = pedidos.entrar(p, None);
        assert_ne!(id, outro);
        assert!(pedidos.tem_da_sessao("3e48"));
        assert!(pedidos.responder(id, "ok".into()));
        assert_eq!(recebe.recv().unwrap(), "ok");
        assert!(!pedidos.responder(id, "de novo".into()));
        assert_eq!(pedidos.lista().len(), 1);
        let (passadas, _) = pedidos.rever(&retrato(vec![sessao("3e48", SessionStatus::Idle, Some(2000))]), |s| s.title.clone());
        assert_eq!(passadas, vec![outro]);
    }

    #[test]
    fn a_saida_do_hook_e_a_do_permission_request() {
        let saida = saida_do_hook(&json!({ "behavior": "allow", "updatedInput": { "answers": { "Qual cor?": "Azul" } } })).unwrap();
        let valor: Value = serde_json::from_str(&saida).unwrap();
        assert_eq!(valor["hookSpecificOutput"]["hookEventName"], json!("PermissionRequest"));
        assert_eq!(valor["hookSpecificOutput"]["decision"]["behavior"], json!("allow"));
        assert!(saida_do_hook(&json!({ "behavior": "talvez" })).is_err());
    }

    #[test]
    fn o_token_e_longo_e_muda() {
        let (a, b) = (token_novo(), token_novo());
        assert_eq!(a.len(), 64);
        assert_ne!(a, b);
    }

    /// Um app de mentira: responde "allow" a tudo, depois de um tempo, e conta as conexões que caíram.
    struct Eco {
        caidas: Mutex<Vec<u64>>,
    }

    impl Destino for Eco {
        fn chegou(&self, entrada: Value) -> Option<(u64, Receiver<String>)> {
            if entrada["tool_name"] == json!("Nada") {
                return None;
            }
            let (envia, recebe) = canal();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(50));
                let _ = envia.send(saida_do_hook(&json!({ "behavior": "allow" })).unwrap());
            });
            Some((7, recebe))
        }
        fn caiu(&self, id: u64) {
            self.caidas.lock().unwrap().push(id);
        }
    }

    #[test]
    fn o_responder_leva_o_pedido_e_traz_a_resposta() {
        let eco = Arc::new(Eco { caidas: Mutex::new(vec![]) });
        let endereco = abrir(eco.clone()).unwrap();
        let resposta = perguntar(&endereco, &entrada("Bash").to_string()).unwrap();
        assert!(resposta.contains(r#""behavior":"allow""#), "{resposta}");
        // Respondido, a conexão fecha e a vigia dela avisa (o app só confere que já não espera).
        std::thread::sleep(Duration::from_millis(200));
        assert_eq!(*eco.caidas.lock().unwrap(), vec![7]);
        // O app deixou com o terminal: nada a imprimir.
        assert_eq!(perguntar(&endereco, &entrada("Nada").to_string()), None);
        // Token errado: o app nem olha.
        let errado = Endereco { token: "x".into(), ..endereco.clone() };
        assert_eq!(perguntar(&errado, &entrada("Bash").to_string()), None);
        // O que não é JSON nem sai.
        assert_eq!(perguntar(&endereco, "isto não é json"), None);
    }

    #[test]
    fn sem_o_app_o_responder_desiste_rapido() {
        // Uma porta que acabou de ser liberada: ninguém ouvindo.
        let porta = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap().local_addr().unwrap().port();
        let inicio = std::time::Instant::now();
        assert_eq!(perguntar(&Endereco { porta, token: "t".into() }, &entrada("Bash").to_string()), None);
        assert!(inicio.elapsed() < Duration::from_secs(2));
    }
}
