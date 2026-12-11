//! O hook que o vAgents põe no settings.json de cada conta do Claude Code, para você responder pelo popup.
//!
//! É um hook PermissionRequest, que o Claude Code roda quando vai te perguntar algo: uma permissão (um
//! comando, uma edição), uma pergunta de múltipla escolha (o AskUserQuestion) ou a aprovação do plano (o
//! ExitPlanMode). Ele chama o próprio vAgents, `vagents.exe --responder`, em exec form (sem shell), que
//! leva o pedido ao app aberto e devolve a sua resposta (veja ponte.rs). O terminal mostra a mesma pergunta
//! ao mesmo tempo, e vale a primeira resposta: com o app fechado, o --responder sai quieto e fica só o
//! terminal.
//!
//! O resto do arquivo fica como estava, na mesma ordem (o serde_json com o preserve_order). Antes da
//! primeira mudança, o arquivo original fica copiado ao lado, em settings.json.antes-do-vagents.

use serde::Serialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use vagents_sessoes::model::Account;

/// O evento do hook.
pub const EVENTO: &str = "PermissionRequest";
/// O argumento que põe o vagents.exe no modo de responder ao hook (main.rs).
pub const ARGUMENTO: &str = "--responder";
/// Quanto tempo o hook espera a sua resposta pelo popup (o Claude Code o cancela depois disso; o terminal
/// continua perguntando).
const ESPERA_S: u64 = 3600;
/// A cópia do arquivo antes da primeira mudança.
const COPIA: &str = "settings.json.antes-do-vagents";

/// O hook do vAgents como ele fica no settings.json.
pub fn nosso_grupo(exe: &Path) -> Value {
    json!({
        "matcher": "*",
        "hooks": [{
            "type": "command",
            "command": exe.to_string_lossy(),
            "args": [ARGUMENTO],
            "timeout": ESPERA_S,
            "onFailure": "continue"
        }]
    })
}

/// É um hook do vAgents (de qualquer pasta em que ele estivesse instalado)?
fn e_nosso(hook: &Value) -> bool {
    let comando = hook.get("command").and_then(Value::as_str).unwrap_or_default();
    let programa = comando.rsplit(['\\', '/']).next().unwrap_or_default();
    let responder = hook
        .get("args")
        .and_then(Value::as_array)
        .is_some_and(|args| args.iter().any(|a| a.as_str() == Some(ARGUMENTO)));
    programa.eq_ignore_ascii_case("vagents.exe") && responder
}

/// O settings.json sem os hooks do vAgents: tira os nossos de cada grupo, os grupos que ficaram vazios, a
/// lista do evento se ela ficou vazia e o "hooks" se ele ficou vazio. O resto não muda.
pub fn sem_o_hook(mut config: Value) -> Value {
    let Some(raiz) = config.as_object_mut() else {
        return config;
    };
    let Some(hooks) = raiz.get_mut("hooks").and_then(Value::as_object_mut) else {
        return config;
    };
    if let Some(grupos) = hooks.get_mut(EVENTO).and_then(Value::as_array_mut) {
        for grupo in grupos.iter_mut() {
            if let Some(lista) = grupo.get_mut("hooks").and_then(Value::as_array_mut) {
                lista.retain(|hook| !e_nosso(hook));
            }
        }
        grupos.retain(|grupo| grupo.get("hooks").and_then(Value::as_array).is_none_or(|lista| !lista.is_empty()));
        if grupos.is_empty() {
            hooks.shift_remove(EVENTO);
        }
    }
    if hooks.is_empty() {
        raiz.shift_remove("hooks");
    }
    config
}

/// O settings.json com o hook do vAgents (um só, apontando para este vagents.exe), no fim da lista do evento.
pub fn com_o_hook(config: Value, exe: &Path) -> Result<Value, String> {
    let mut config = sem_o_hook(config);
    let raiz = config.as_object_mut().ok_or("o settings.json não é um objeto JSON")?;
    let hooks = raiz.entry("hooks").or_insert_with(|| Value::Object(Map::new()));
    let hooks = hooks.as_object_mut().ok_or("o \"hooks\" do settings.json não é um objeto")?;
    let grupos = hooks.entry(EVENTO).or_insert_with(|| Value::Array(Vec::new()));
    let grupos = grupos.as_array_mut().ok_or("o \"PermissionRequest\" do settings.json não é uma lista")?;
    grupos.push(nosso_grupo(exe));
    Ok(config)
}

/// O hook do vAgents está no settings.json, apontando para este vagents.exe?
pub fn instalado(config: &Value, exe: &Path) -> bool {
    config
        .get("hooks")
        .and_then(|h| h.get(EVENTO))
        .and_then(Value::as_array)
        .is_some_and(|grupos| grupos.iter().any(|g| *g == nosso_grupo(exe)))
}

/// O settings.json de uma pasta de configuração do Claude Code.
pub fn arquivo(pasta: &Path) -> PathBuf {
    pasta.join("settings.json")
}

/// Lê o settings.json (sem arquivo, um objeto vazio). Um arquivo que não é JSON fica como está: o erro.
fn ler(arquivo: &Path) -> Result<Option<Value>, String> {
    match fs::read_to_string(arquivo) {
        Ok(texto) if texto.trim().is_empty() => Ok(None),
        Ok(texto) => {
            // O Claude Code grava sem BOM, mas um editor pode ter posto.
            let texto = texto.trim_start_matches('\u{feff}');
            serde_json::from_str(texto).map(Some).map_err(|_| "o settings.json não é um JSON válido; não mexi nele".into())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("não deu para ler o settings.json: {e}")),
    }
}

/// Grava o settings.json novo, com a cópia do original antes da primeira mudança.
fn gravar(arquivo: &Path, config: &Value) -> Result<(), String> {
    if arquivo.is_file() {
        let copia = arquivo.with_file_name(COPIA);
        if !copia.exists() {
            fs::copy(arquivo, &copia).map_err(|e| format!("não deu para guardar a cópia do settings.json: {e}"))?;
        }
    }
    crate::preferencias::gravar(arquivo, config)
}

/// Põe o hook no settings.json da pasta (ou o atualiza para este vagents.exe). Devolve se mudou algo.
pub fn instalar(pasta: &Path, exe: &Path) -> Result<bool, String> {
    let arquivo = arquivo(pasta);
    let atual = ler(&arquivo)?;
    let config = atual.clone().unwrap_or_else(|| json!({}));
    let novo = com_o_hook(config, exe)?;
    if atual.as_ref() == Some(&novo) {
        return Ok(false);
    }
    gravar(&arquivo, &novo)?;
    Ok(true)
}

/// Tira o hook do settings.json da pasta. Devolve se mudou algo.
pub fn remover(pasta: &Path) -> Result<bool, String> {
    let arquivo = arquivo(pasta);
    let Some(atual) = ler(&arquivo)? else {
        return Ok(false);
    };
    let novo = sem_o_hook(atual.clone());
    if novo == atual {
        return Ok(false);
    }
    gravar(&arquivo, &novo)?;
    Ok(true)
}

/// Como está o hook numa conta, para os Ajustes.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NaConta {
    pub conta: String,
    pub pasta: String,
    pub instalado: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub erro: Option<String>,
}

/// Põe (ou tira) o hook em cada conta e diz como ficou.
pub fn aplicar(contas: &[Account], ligar: bool, exe: &Path) -> Vec<NaConta> {
    contas
        .iter()
        .map(|conta| {
            let pasta = Path::new(&conta.dir);
            let feito = if ligar { instalar(pasta, exe) } else { remover(pasta) };
            NaConta {
                conta: conta.name.clone(),
                pasta: conta.dir.clone(),
                instalado: ligar && feito.is_ok(),
                erro: feito.err(),
            }
        })
        .collect()
}

/// Como está o hook em cada conta, sem mexer em nada.
pub fn conferir(contas: &[Account], exe: &Path) -> Vec<NaConta> {
    contas
        .iter()
        .map(|conta| {
            let lido = ler(&arquivo(Path::new(&conta.dir)));
            NaConta {
                conta: conta.name.clone(),
                pasta: conta.dir.clone(),
                instalado: matches!(&lido, Ok(Some(config)) if instalado(config, exe)),
                erro: lido.err(),
            }
        })
        .collect()
}

#[cfg(test)]
mod testes {
    use super::*;

    fn exe() -> PathBuf {
        PathBuf::from(r"C:\Users\u\AppData\Local\vAgents\vagents.exe")
    }

    fn outro_hook() -> Value {
        json!({ "matcher": "Bash", "hooks": [{ "type": "command", "command": "node", "args": ["guarda.js"] }] })
    }

    #[test]
    fn poe_o_hook_e_mantem_o_resto_na_ordem() {
        let config: Value = serde_json::from_str(
            r#"{ "permissions": { "allow": [] }, "model": "opus", "hooks": { "Stop": [], "PermissionRequest": [] }, "theme": "dark" }"#,
        )
        .unwrap();
        let novo = com_o_hook(config, &exe()).unwrap();
        let chaves: Vec<&String> = novo.as_object().unwrap().keys().collect();
        assert_eq!(chaves, ["permissions", "model", "hooks", "theme"]);
        assert_eq!(novo["hooks"]["PermissionRequest"], json!([nosso_grupo(&exe())]));
        assert_eq!(novo["hooks"]["Stop"], json!([]));
        assert!(instalado(&novo, &exe()));
    }

    #[test]
    fn o_hook_e_exec_form_e_nao_bloqueia_se_falhar() {
        let grupo = nosso_grupo(&exe());
        let hook = &grupo["hooks"][0];
        assert_eq!(hook["command"], json!(r"C:\Users\u\AppData\Local\vAgents\vagents.exe"));
        assert_eq!(hook["args"], json!(["--responder"]));
        assert_eq!(hook["onFailure"], json!("continue"));
        assert!(e_nosso(hook));
    }

    #[test]
    fn instalar_de_novo_nao_duplica_e_troca_o_caminho_antigo() {
        let antigo = PathBuf::from(r"D:\dev\vagents\src-tauri\target\debug\vagents.exe");
        let config = com_o_hook(json!({ "hooks": { "PermissionRequest": [outro_hook()] } }), &antigo).unwrap();
        let novo = com_o_hook(config, &exe()).unwrap();
        assert_eq!(novo["hooks"]["PermissionRequest"], json!([outro_hook(), nosso_grupo(&exe())]));
        assert!(!instalado(&novo, &antigo));
    }

    #[test]
    fn tirar_deixa_os_outros_hooks_e_limpa_o_que_ficou_vazio() {
        let com = com_o_hook(json!({ "model": "opus", "hooks": { "PermissionRequest": [outro_hook()] } }), &exe()).unwrap();
        assert_eq!(sem_o_hook(com), json!({ "model": "opus", "hooks": { "PermissionRequest": [outro_hook()] } }));

        let so_o_nosso = com_o_hook(json!({ "model": "opus" }), &exe()).unwrap();
        assert_eq!(sem_o_hook(so_o_nosso), json!({ "model": "opus" }));
    }

    #[test]
    fn um_grupo_com_o_nosso_e_outro_hook_fica_so_com_o_outro() {
        let misturado = json!({ "hooks": { "PermissionRequest": [{
            "matcher": "*",
            "hooks": [nosso_grupo(&exe())["hooks"][0].clone(), { "type": "http", "url": "http://localhost:9/x" }]
        }] } });
        let limpo = sem_o_hook(misturado);
        assert_eq!(limpo["hooks"]["PermissionRequest"][0]["hooks"], json!([{ "type": "http", "url": "http://localhost:9/x" }]));
    }

    #[test]
    fn so_reconhece_o_vagents_com_o_responder() {
        assert!(e_nosso(&json!({ "command": "C:/x/VAGENTS.EXE", "args": ["--responder"] })));
        assert!(!e_nosso(&json!({ "command": "C:/x/vagents.exe", "args": [] })));
        assert!(!e_nosso(&json!({ "command": "C:/x/outro.exe", "args": ["--responder"] })));
        assert!(!e_nosso(&json!({ "command": "vagents.exe --responder" })));
    }

    #[test]
    fn instala_grava_a_copia_e_remove_no_disco() {
        let pasta = std::env::temp_dir().join(format!("vagents-hook-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        let original = "{\n  \"model\": \"opus\"\n}";
        fs::write(arquivo(&pasta), original).unwrap();

        assert_eq!(instalar(&pasta, &exe()), Ok(true));
        assert_eq!(instalar(&pasta, &exe()), Ok(false), "de novo, nada muda");
        assert_eq!(fs::read_to_string(pasta.join(COPIA)).unwrap(), original);
        let gravado: Value = serde_json::from_str(&fs::read_to_string(arquivo(&pasta)).unwrap()).unwrap();
        assert!(instalado(&gravado, &exe()));

        assert_eq!(remover(&pasta), Ok(true));
        assert_eq!(remover(&pasta), Ok(false));
        let limpo: Value = serde_json::from_str(&fs::read_to_string(arquivo(&pasta)).unwrap()).unwrap();
        assert_eq!(limpo, json!({ "model": "opus" }));
        let _ = fs::remove_dir_all(pasta);
    }

    #[test]
    fn sem_arquivo_cria_e_arquivo_quebrado_fica_como_esta() {
        let pasta = std::env::temp_dir().join(format!("vagents-hook-novo-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        assert_eq!(remover(&pasta), Ok(false));
        assert_eq!(instalar(&pasta, &exe()), Ok(true));
        assert!(!pasta.join(COPIA).exists(), "sem original, sem cópia");

        fs::write(arquivo(&pasta), "{ isto não é json").unwrap();
        assert!(instalar(&pasta, &exe()).is_err());
        assert_eq!(fs::read_to_string(arquivo(&pasta)).unwrap(), "{ isto não é json");
        let _ = fs::remove_dir_all(pasta);
    }
}
