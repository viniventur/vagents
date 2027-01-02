//! A janela da pergunta: o popup em que você responde ao Claude Code sem ir até o terminal. Uma janela só,
//! com todas as perguntas esperando (a tela mostra uma de cada vez, "1 de 3"). Ela fica no topo, no meio
//! da tela, como uma ilha, ou no canto de baixo, como os avisos (as preferências escolhem). Não rouba o
//! foco ao aparecer: o clique nela é que a ativa, para dar para escrever.
//!
//! Os pedidos chegam pela ponte (ponte.rs) e somem quando você responde aqui, quando o Claude Code
//! desiste do hook ou quando a sessão deixa de esperar (você respondeu no terminal).

use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Receiver;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use vagents_sessoes::model::{SessionView, Snapshot};

use crate::ponte::{self, Pedidos, Pergunta};
use crate::{aviso, avisos, preferencias, Estado};

pub const JANELA: &str = "pergunta";
/// O tamanho de partida; a tela ajusta a janela ao cartão (ajustar_pergunta).
const LARGURA: f64 = 476.0;
const ALTURA: f64 = 220.0;
/// A distância da borda da área útil, no canto (a mesma dos avisos).
const MARGEM: f64 = 8.0;

/// "topo" (a ilha) ou "canto".
fn posicao(app: &AppHandle) -> String {
    let p = app.state::<Estado>().preferencias.lock().unwrap().posicao_da_pergunta.clone();
    if p == "canto" { p } else { "topo".into() }
}

/// O nome da sessão como a tela mostra (o seu, ou o título).
fn nome(organizacao: &Value, s: &SessionView) -> String {
    preferencias::nome_da_sessao(organizacao, &s.key).unwrap_or_else(|| s.title.clone())
}

fn agora() -> i64 {
    crate::agora()
}

/// Onde a janela fica (o canto de cima à esquerda, em pixels lógicos), para o tamanho dado.
fn lugar(app: &AppHandle, posicao: &str, largura: f64, altura: f64) -> Option<(f64, f64)> {
    let area = aviso::area_util(app)?;
    Some(match posicao {
        "canto" => (area.direita - largura - MARGEM, area.baixo - MARGEM - altura),
        // A ilha encosta no topo: a folga da sombra, dentro da janela, já a afasta da borda.
        _ => (area.esquerda + (area.direita - area.esquerda - largura) / 2.0, area.topo),
    })
}

/// Uma linha de execução de cada vez abre a janela. O Tauri confere o rótulo antes de criar e só registra a
/// janela depois de criada: duas linhas ao mesmo tempo (duas perguntas juntas, ou uma pergunta e a vigia)
/// criavam duas janelas iguais, uma em cima da outra, e a primeira ficava sem registro. Ninguém mais a
/// alcançava: ela não se ajustava ao cartão nem fechava depois da resposta.
///
/// Quem não pega a vez segue em frente, sem esperar: uma trava presa enquanto a janela nasce (o que espera a
/// linha principal) poderia travar o app inteiro, como nas vagas dos avisos (aviso.rs).
struct Vez(AtomicBool);

/// A vez de quem está abrindo: ela acaba quando este valor sai de cena.
struct NaVez<'a>(&'a Vez);

impl Vez {
    fn pegar(&self) -> Option<NaVez<'_>> {
        (!self.0.swap(true, Ordering::SeqCst)).then(|| NaVez(self))
    }
}

impl Drop for NaVez<'_> {
    fn drop(&mut self) {
        self.0 .0.store(false, Ordering::SeqCst);
    }
}

static ABRINDO: Vez = Vez(AtomicBool::new(false));

/// Abre, atualiza ou fecha a janela conforme as perguntas esperando. Com o Windows pedindo silêncio (tela
/// cheia, apresentação), ela espera: a vigia tenta de novo a cada segundo.
pub fn sincronizar(app: &AppHandle) {
    sincronizar_com(app, false);
}

fn sincronizar_com(app: &AppHandle, forcar: bool) {
    if conferir(app) || !(forcar || aviso::windows_aceita_avisos()) {
        return;
    }
    {
        // Outra linha já está abrindo: ela confere a lista quando terminar.
        let Some(_vez) = ABRINDO.pegar() else {
            return;
        };
        // A janela pode ter nascido entre a conferência e a vez.
        if app.get_webview_window(JANELA).is_none() {
            if let Err(erro) = abrir(app) {
                eprintln!("[vagents] não deu para abrir a pergunta: {erro}");
            }
        }
    }
    // Enquanto a janela nascia, ninguém a via: o que chegou ou foi respondido nesse meio tempo vale agora.
    conferir(app);
}

/// Leva as perguntas à janela aberta ou, sem nenhuma esperando, fecha a janela. Devolve false quando há
/// perguntas e falta abrir a janela.
fn conferir(app: &AppHandle) -> bool {
    let lista = app.state::<Pedidos>().lista();
    let janela = app.get_webview_window(JANELA);
    if lista.is_empty() {
        if let Some(janela) = janela {
            let _ = janela.close();
        }
        aviso::reservar(app, 0.0);
        return true;
    }
    if janela.is_none() {
        return false;
    }
    let _ = app.emit_to(JANELA, "perguntas", &lista);
    true
}

fn abrir(app: &AppHandle) -> tauri::Result<()> {
    let posicao = posicao(app);
    let Some((x, y)) = lugar(app, &posicao, LARGURA, ALTURA) else {
        return Ok(());
    };
    let dados = json!({ "posicao": posicao });
    WebviewWindowBuilder::new(app, JANELA, WebviewUrl::App("index.html".into()))
        .title("vAgents · pergunta")
        .inner_size(LARGURA, ALTURA)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(true)
        .initialization_script(format!("window.__PERGUNTA__ = {dados};"))
        .build()?;
    Ok(())
}

/// A posição mudou nos Ajustes: a janela aberta reabre no lugar novo.
pub fn reabrir(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window(JANELA) {
        let _ = janela.destroy();
        aviso::reservar(app, 0.0);
        sincronizar(app);
    }
}

/// Uma pergunta chegou: some o aviso de "esperando" da mesma sessão, a janela abre e toca o som do aviso de
/// esperando (se ele estiver ligado e o Windows não pedir silêncio).
fn chegou(app: &AppHandle, chave: &str) {
    if !chave.is_empty() {
        let _ = app.emit("fechar-aviso", chave);
    }
    sincronizar(app);
    let estado = app.state::<Estado>();
    let p = estado.preferencias.lock().unwrap().clone();
    if aviso::windows_aceita_avisos() {
        if let Some(toque) = crate::toque_do_aviso(&estado, &p, avisos::Tipo::Esperando) {
            aviso::tocar(&toque);
        }
    }
}

/// Dá nome às perguntas e tira as que já passaram (respondidas no terminal, sessão encerrada). Com
/// perguntas esperando e a janela fechada (o Windows pedia silêncio), tenta abrir de novo; sem nenhuma e a
/// janela ainda aberta, fecha.
pub fn rever(app: &AppHandle, retrato: Option<&Snapshot>) {
    let pedidos = app.state::<Pedidos>();
    if pedidos.vazia() {
        if app.get_webview_window(JANELA).is_some() {
            sincronizar(app);
        }
        return;
    }
    let mut mexeu = false;
    if let Some(retrato) = retrato {
        let organizacao = app.state::<Estado>().organizacao.lock().unwrap().clone();
        let (passadas, mudou) = pedidos.rever(retrato, |s| nome(&organizacao, s));
        for id in &passadas {
            pedidos.responder(*id, String::new());
        }
        mexeu = mudou || !passadas.is_empty();
    }
    if mexeu || app.get_webview_window(JANELA).is_none() {
        sincronizar(app);
    }
}

/// O que a ponte chama: o pedido do hook vira uma pergunta na janela (com o responder desligado, fica com
/// o terminal), e a conexão que caiu tira a pergunta.
pub struct Ponte(pub AppHandle);

impl ponte::Destino for Ponte {
    fn chegou(&self, entrada: Value) -> Option<(u64, Receiver<String>)> {
        let app = &self.0;
        let estado = app.state::<Estado>();
        if !estado.preferencias.lock().unwrap().responder {
            return None;
        }
        let mut pergunta = Pergunta::da_entrada(&entrada, agora())?;
        if let Some(retrato) = estado.retrato.lock().unwrap().as_ref() {
            let organizacao = estado.organizacao.lock().unwrap().clone();
            pergunta.nomear(retrato, |s| nome(&organizacao, s));
        }
        let chave = pergunta.chave.clone();
        let (envia, recebe) = ponte::canal();
        let id = app.state::<Pedidos>().entrar(pergunta, Some(envia));
        chegou(app, &chave);
        Some((id, recebe))
    }

    fn caiu(&self, id: u64) {
        if self.0.state::<Pedidos>().responder(id, String::new()) {
            sincronizar(&self.0);
        }
    }
}

/// As perguntas esperando (a janela pede ao abrir; depois, chegam pelo evento "perguntas").
#[tauri::command]
pub fn perguntas(app: AppHandle) -> Vec<Pergunta> {
    app.state::<Pedidos>().lista()
}

/// A sua resposta: a decisão do PermissionRequest (allow ou deny, com o que cada uma leva), ou nada, para
/// deixar a pergunta com o terminal.
#[tauri::command]
pub async fn responder_pergunta(app: AppHandle, id: u64, decisao: Option<Value>) -> Result<(), String> {
    let saida = match decisao {
        Some(decisao) => ponte::saida_do_hook(&decisao)?,
        None => String::new(),
    };
    app.state::<Pedidos>().responder(id, saida);
    sincronizar(&app);
    Ok(())
}

/// A tela mediu o cartão: a janela fica do tamanho dele, no lugar certo. No canto, os avisos sobem para
/// ficar acima dela.
#[tauri::command]
pub async fn ajustar_pergunta(app: AppHandle, janela: WebviewWindow, largura: f64, altura: f64) -> Result<(), String> {
    let (largura, altura) = (largura.clamp(120.0, 1100.0), altura.clamp(40.0, 960.0));
    let posicao = posicao(&app);
    let Some((x, y)) = lugar(&app, &posicao, largura, altura) else {
        return Ok(());
    };
    // Crescendo no canto, sobe antes de crescer: assim ela não passa da borda de baixo nem por um quadro.
    janela.set_position(LogicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    janela.set_size(LogicalSize::new(largura, altura)).map_err(|e| e.to_string())?;
    aviso::reservar(&app, if posicao == "canto" { altura } else { 0.0 });
    Ok(())
}

/// O "Testar" dos Ajustes: uma pergunta de exemplo, com a primeira sessão aberta (responder só fecha).
#[tauri::command]
pub async fn testar_pergunta(app: AppHandle) -> Result<(), String> {
    let estado = app.state::<Estado>();
    let entrada = json!({
        "hook_event_name": crate::hook::EVENTO,
        "session_id": "teste",
        "cwd": "exemplo",
        "tool_name": "AskUserQuestion",
        "tool_input": { "questions": [{
            "question": "Gostou de responder por aqui?",
            "header": "Teste",
            "multiSelect": false,
            "options": [
                { "label": "Gostei", "description": "Responder sem ir até o terminal" },
                { "label": "Prefiro o terminal", "description": "Desligue nos Ajustes quando quiser" }
            ]
        }] }
    });
    let mut pergunta = Pergunta::da_entrada(&entrada, agora()).ok_or("exemplo inválido")?;
    pergunta.teste = true;
    let sessao = estado.retrato.lock().unwrap().as_ref().and_then(|r| {
        r.sessions.iter().find(|s| s.status != vagents_sessoes::model::SessionStatus::Ended).cloned()
    });
    match sessao {
        Some(s) => {
            let organizacao = estado.organizacao.lock().unwrap().clone();
            pergunta.titulo = nome(&organizacao, &s);
            pergunta.projeto = s.project.clone();
            pergunta.chave = s.key.clone();
        }
        None => pergunta.titulo = "Uma sessão do Claude Code".into(),
    }
    app.state::<Pedidos>().entrar(pergunta, None);
    sincronizar_com(&app, true);
    let p = estado.preferencias.lock().unwrap().clone();
    if let Some(toque) = crate::toque_do_aviso(&estado, &p, avisos::Tipo::Esperando) {
        aviso::tocar(&toque);
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_uma_linha_abre_a_janela_de_cada_vez() {
        let vez = Vez(AtomicBool::new(false));
        let primeira = vez.pegar();
        assert!(primeira.is_some());
        // Quem chega enquanto a janela nasce desiste na hora, e não atrapalha a vez de quem está abrindo.
        assert!(vez.pegar().is_none());
        assert!(vez.pegar().is_none());
        // Aberta a janela, a vez fica livre para a próxima.
        drop(primeira);
        assert!(vez.pegar().is_some());
        assert!(vez.pegar().is_some());
    }
}
