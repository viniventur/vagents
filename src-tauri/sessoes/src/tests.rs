//! Os testes do test/claude.test.ts do servidor em Node, mais os do horário ISO e do formato do JSON.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;

use serde_json::{json, Value};

use crate::json::Json;

/// Uma linha JSONL.
fn line(value: Value) -> String {
    format!("{value}\n")
}

fn append(path: &Path, bytes: &[u8]) {
    let mut file = OpenOptions::new().append(true).open(path).unwrap();
    file.write_all(bytes).unwrap();
}

fn object(value: Value) -> Json {
    match value {
        Value::Object(map) => map,
        other => panic!("não é um objeto: {other}"),
    }
}

mod jsonl_tail {
    use super::*;
    use crate::jsonl::JsonlTail;

    #[test]
    fn entrega_so_linhas_completas_e_guarda_o_pedaco_que_ainda_esta_sendo_escrito() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("a.jsonl");
        fs::write(&file, "{\"n\":1}\n{\"n\":").unwrap();
        let mut tail = JsonlTail::new(file.clone(), 0);
        assert_eq!(tail.read_new(), vec![r#"{"n":1}"#]);
        append(&file, b"2}\n");
        assert_eq!(tail.read_new(), vec![r#"{"n":2}"#]);
        assert!(tail.read_new().is_empty());
    }

    #[test]
    fn nao_quebra_um_caractere_acentuado_dividido_entre_duas_leituras() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("b.jsonl");
        let bytes = "{\"t\":\"ação\"}\n".as_bytes();
        let cut = bytes.windows(2).position(|w| w == "ç".as_bytes()).unwrap() + 1; // no meio dos 2 bytes do "ç"
        fs::write(&file, &bytes[..cut]).unwrap();
        let mut tail = JsonlTail::new(file.clone(), 0);
        assert!(tail.read_new().is_empty());
        append(&file, &bytes[cut..]);
        assert_eq!(tail.read_new(), vec![r#"{"t":"ação"}"#]);
    }

    #[test]
    fn recomeca_do_zero_se_o_arquivo_encolher() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("c.jsonl");
        fs::write(&file, "{\"n\":1}\n{\"n\":2}\n").unwrap();
        let mut tail = JsonlTail::new(file.clone(), 0);
        tail.read_new();
        fs::write(&file, "{\"n\":3}\n").unwrap();
        assert_eq!(tail.read_new(), vec![r#"{"n":3}"#]);
    }

    #[test]
    fn arquivo_que_sumiu_ou_esta_vazio_nao_da_linhas() {
        let dir = tempfile::tempdir().unwrap();
        let mut sumiu = JsonlTail::new(dir.path().join("nao-existe.jsonl"), 0);
        assert!(sumiu.read_new().is_empty());
        let vazio = dir.path().join("vazio.jsonl");
        fs::write(&vazio, "").unwrap();
        assert!(JsonlTail::new(vazio, 0).read_new().is_empty());
    }

    #[test]
    fn bytes_que_nao_sao_utf8_viram_o_caractere_de_troca() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("d.jsonl");
        fs::write(&file, b"{\"t\":\"a\xffb\"}\n").unwrap();
        assert_eq!(
            JsonlTail::new(file, 0).read_new(),
            vec!["{\"t\":\"a\u{fffd}b\"}"]
        );
    }
}

mod scan_backward {
    use super::*;
    use crate::jsonl::scan_backward;

    #[test]
    fn le_do_fim_para_o_comeco_alargando_a_janela_e_diz_onde_continuar() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("d.jsonl");
        let body: String = (0..50).map(|i| line(json!({ "i": i }))).collect();
        fs::write(&file, format!("{body}{{\"incompleta\":")).unwrap();
        let mut seen: Vec<i64> = Vec::new();
        let resume = scan_backward(
            &file,
            body.len() as u64 + 14,
            |l| {
                let i = serde_json::from_str::<Value>(l).unwrap()["i"]
                    .as_i64()
                    .unwrap();
                if !seen.contains(&i) {
                    seen.push(i);
                }
                i == 3
            },
            64,
        )
        .unwrap();
        assert_eq!(seen.first(), Some(&49));
        assert_eq!(seen.last(), Some(&3));
        assert_eq!(resume, body.len() as u64);
    }

    #[test]
    fn arquivo_vazio_ou_sem_linha_completa_continua_do_zero() {
        let dir = tempfile::tempdir().unwrap();
        let vazio = dir.path().join("vazio.jsonl");
        fs::write(&vazio, "").unwrap();
        assert_eq!(scan_backward(&vazio, 0, |_| false, 64).unwrap(), 0);
        let cortada = dir.path().join("cortada.jsonl");
        fs::write(&cortada, "{\"sem\":\"fim").unwrap();
        assert_eq!(
            scan_backward(&cortada, 11, |_| panic!("não há linha completa"), 4).unwrap(),
            0
        );
        assert!(scan_backward(&dir.path().join("nao-existe.jsonl"), 10, |_| false, 64).is_err());
    }
}

mod registro {
    use super::*;
    use crate::model::SessionStatus;
    use crate::registry::{parse_record, pid_alive, session_status, LiveRecord};

    fn rec(extra: Value, alive: bool) -> Option<LiveRecord> {
        let mut o = object(json!({ "pid": 10, "sessionId": "s1" }));
        o.extend(object(extra));
        parse_record(&Value::Object(o).to_string(), "cfg", &|_| alive)
    }

    #[test]
    fn traduz_busy_waiting_e_idle() {
        assert_eq!(
            session_status(rec(json!({ "status": "busy" }), true).as_ref()),
            (SessionStatus::Running, None)
        );
        assert_eq!(
            session_status(
                rec(
                    json!({ "status": "waiting", "waitingFor": "input needed" }),
                    true
                )
                .as_ref()
            ),
            (SessionStatus::Waiting, Some("input needed".to_string()))
        );
        assert_eq!(
            session_status(rec(json!({ "status": "idle" }), true).as_ref()),
            (SessionStatus::Idle, None)
        );
    }

    #[test]
    fn shell_e_a_sessao_parada_esperando_um_shell_em_segundo_plano() {
        // O Claude Code grava "shell" quando o turno acabou mas um shell em segundo plano ainda roda
        // (o "1 shell still running" do terminal): não é a sessão parada de verdade.
        assert_eq!(
            session_status(rec(json!({ "status": "shell" }), true).as_ref()),
            (SessionStatus::Shell, None)
        );
        assert_eq!(
            session_status(rec(json!({ "status": "shell" }), false).as_ref()),
            (SessionStatus::Ended, None)
        );
    }

    #[test]
    fn processo_morto_ou_sem_registro_e_sessao_encerrada() {
        assert_eq!(
            session_status(rec(json!({ "status": "busy" }), false).as_ref()),
            (SessionStatus::Ended, None)
        );
        assert_eq!(session_status(None), (SessionStatus::Ended, None));
    }

    #[test]
    fn ignora_arquivo_pela_metade() {
        assert_eq!(
            parse_record(r#"{"pid":10,"sessio"#, "cfg", &pid_alive),
            None
        );
        assert_eq!(parse_record("", "cfg", &pid_alive), None);
        assert_eq!(
            parse_record(r#"{"pid":"10","sessionId":"s1"}"#, "cfg", &pid_alive),
            None
        );
    }

    #[test]
    fn o_proprio_processo_esta_vivo() {
        assert!(pid_alive(std::process::id()));
        assert!(!pid_alive(u32::MAX - 1));
    }
}

mod historico {
    use super::*;
    use crate::clock::parse_iso_ms;
    use crate::transcript::{apply_entry, describe_tool, parse_line, Mode, TranscriptInfo};

    fn entries() -> Vec<Json> {
        [
            json!({ "type": "ai-title", "aiTitle": "Título velho" }),
            json!({ "type": "user", "cwd": "D:\\x", "gitBranch": "main", "timestamp": "2026-11-09T10:00:00Z", "message": { "content": "faz isso" } }),
            json!({
                "type": "assistant",
                "timestamp": "2026-11-09T10:00:05Z",
                "message": { "model": "claude-opus-5-5", "content": [{ "type": "tool_use", "name": "Bash", "input": { "command": "npm test", "description": "Roda os testes" } }] }
            }),
            json!({ "type": "assistant", "isSidechain": true, "timestamp": "2026-11-09T10:00:06Z", "message": { "content": [{ "type": "text", "text": "de um subagente" }] } }),
            json!({ "type": "ai-title", "aiTitle": "Título novo" }),
            json!({ "type": "last-prompt", "lastPrompt": "faz isso" }),
        ]
        .into_iter()
        .map(object)
        .collect()
    }

    #[test]
    fn em_ordem_a_linha_mais_nova_vence_linhas_de_subagente_nao_contam() {
        let mut info = TranscriptInfo::default();
        for e in entries() {
            apply_entry(&mut info, &e, Mode::Overwrite, false);
        }
        assert_eq!(info.ai_title.as_deref(), Some("Título novo"));
        assert_eq!(info.activity.as_deref(), Some("Bash: Roda os testes"));
        assert_eq!(info.model.as_deref(), Some("claude-opus-5-5"));
        assert_eq!(info.cwd.as_deref(), Some("D:\\x"));
        assert_eq!(info.last_prompt.as_deref(), Some("faz isso"));
    }

    #[test]
    fn de_tras_para_frente_chega_ao_mesmo_resultado() {
        let mut info = TranscriptInfo::default();
        for e in entries().iter().rev() {
            apply_entry(&mut info, e, Mode::Fill, false);
        }
        assert_eq!(info.ai_title.as_deref(), Some("Título novo"));
        assert_eq!(info.activity.as_deref(), Some("Bash: Roda os testes"));
        assert_eq!(info.activity_at, parse_iso_ms("2026-11-09T10:00:05Z"));
        assert_eq!(info.activity_at, Some(1_794_218_405_000));
    }

    #[test]
    fn no_historico_de_um_subagente_as_linhas_sidechain_contam() {
        let mut info = TranscriptInfo::default();
        for e in entries() {
            apply_entry(&mut info, &e, Mode::Overwrite, true);
        }
        assert_eq!(info.activity.as_deref(), Some("de um subagente"));
    }

    #[test]
    fn pula_sem_ler_as_linhas_enormes_de_api_request() {
        assert_eq!(parse_line(r#"{"type":"api-request-blob","x":1}"#), None);
        assert_eq!(
            parse_line(r#"{"type":"file-history-snapshot","x":1}"#),
            None
        );
        assert_eq!(
            parse_line(r#"{"type":"ai-title","aiTitle":"x"}"#),
            Some(object(json!({ "type": "ai-title", "aiTitle": "x" })))
        );
        assert_eq!(parse_line(r#"{"type":"ai-title","aiTi"#), None);
        assert_eq!(parse_line("[1,2]"), None);
    }

    #[test]
    fn descreve_as_ferramentas_em_uma_linha() {
        let tool = |name: &str, input: Value| describe_tool(name, &object(input));
        assert_eq!(
            tool(
                "Read",
                json!({ "file_path": "D:\\projetos\\app\\src\\main.ts" })
            ),
            "Read: main.ts"
        );
        assert_eq!(
            tool("Agent", json!({ "description": "Revisar o PR" })),
            "Subagente: Revisar o PR"
        );
        assert_eq!(
            tool("mcp__vagas__buscar_vagas", json!({})),
            "buscar_vagas (vagas)"
        );
        assert_eq!(
            tool("Bash", json!({ "command": "git status\ngit log" })),
            "Bash: git status"
        );
        assert_eq!(
            tool(
                "WebFetch",
                json!({ "url": "https://Docs.Example.com:443/x?y" })
            ),
            "Lendo: docs.example.com"
        );
        assert_eq!(
            tool("WebFetch", json!({ "url": "não é url" })),
            "Lendo: não é url"
        );
        assert_eq!(tool("Grep", json!({})), "Grep");
        assert_eq!(tool("StructuredOutput", json!({ "status": "ok" })), "Entregando o resultado");
        assert_eq!(tool("SubagentHandback", json!({})), "Entregando o resultado");
        assert_eq!(tool("Desconhecida", json!({})), "Desconhecida");
    }

    #[test]
    fn corta_como_o_javascript_sem_partir_emoji() {
        use crate::transcript::clip;
        assert_eq!(clip("abcdef", 6), "abcdef");
        assert_eq!(clip("abcdefg", 6), "abcde…");
        // "😀" vale 2 no JavaScript: não cabe inteiro, então fica de fora.
        assert_eq!(clip("abcd😀fg", 6), "abcd…");
        assert_eq!(clip("ação", 3), "aç…");
    }
}

mod subagentes {
    use crate::model::{AgentStatus, SessionStatus};
    use crate::subagents::{agent_status, parse_meta, AgentMeta};

    #[test]
    fn le_o_meta_e_decide_o_estado() {
        let meta = parse_meta(Some(
            r#"{"agentType":"Explore","description":"Mapear","toolUseId":"toolu_1","spawnDepth":1}"#,
        ))
        .unwrap();
        assert!(!meta.finished);
        assert_eq!(meta.spawn_depth, Some(1));
        let finished = AgentMeta {
            finished: true,
            ..meta.clone()
        };
        assert_eq!(
            agent_status(Some(&finished), false, SessionStatus::Running, 0, 0),
            AgentStatus::Done
        );
        assert_eq!(
            agent_status(Some(&meta), false, SessionStatus::Running, 0, 1_000_000_000),
            AgentStatus::Running
        );
        assert_eq!(
            agent_status(Some(&meta), false, SessionStatus::Idle, 0, 1_000_000_000),
            AgentStatus::Interrupted
        );
        assert_eq!(
            agent_status(
                Some(&meta),
                false,
                SessionStatus::Ended,
                1_000_000_000 - 5000,
                1_000_000_000
            ),
            AgentStatus::Running
        );
    }

    #[test]
    fn parado_no_meio_e_interrompido_mesmo_com_a_sessao_trabalhando() {
        let meta = parse_meta(Some(r#"{"agentType":"general-purpose","spawnDepth":1}"#)).unwrap();
        for session in [SessionStatus::Running, SessionStatus::Waiting] {
            assert_eq!(
                agent_status(Some(&meta), true, session, 0, 1_000_000_000),
                AgentStatus::Interrupted
            );
        }
        // Mesmo parado depois de escrever, ele não volta: o que vale é a mensagem do corte.
        assert_eq!(
            agent_status(Some(&meta), true, SessionStatus::Running, 1000, 1000),
            AgentStatus::Interrupted
        );
        let finished = AgentMeta {
            finished: true,
            ..meta
        };
        assert_eq!(
            agent_status(Some(&finished), true, SessionStatus::Running, 0, 0),
            AgentStatus::Done
        );
    }

    #[test]
    fn le_a_fase_do_workflow_no_meta() {
        let meta = parse_meta(Some(
            r#"{"agentType":"workflow-subagent","description":"tarefa 1","workflowPhase":"Implementar","spawnDepth":1,"inWorkflowRun":true}"#,
        ))
        .unwrap();
        assert_eq!(meta.workflow_phase.as_deref(), Some("Implementar"));
        assert!(!meta.finished);
    }

    #[test]
    fn meta_pela_metade_ou_vazio_nao_conta() {
        assert_eq!(parse_meta(Some(r#"{"agentType":"Exp"#)), None);
        assert_eq!(parse_meta(Some("")), None);
        assert_eq!(parse_meta(None), None);
    }
}

mod corte {
    use super::*;
    use crate::transcript::{apply_entry, Mode, TranscriptInfo};

    fn historico(ultima: Value) -> Vec<Json> {
        [
            json!({ "type": "user", "isSidechain": true, "message": { "content": "mapeie o código" } }),
            json!({ "type": "assistant", "isSidechain": true, "message": { "model": "claude-opus-5-5", "content": [{ "type": "thinking", "thinking": "..." }] } }),
            ultima,
        ]
        .into_iter()
        .map(object)
        .collect()
    }

    fn corte() -> Value {
        json!({ "type": "user", "isSidechain": true, "message": { "role": "user", "content": [{ "type": "text", "text": "[Request interrupted by user]" }] } })
    }

    #[test]
    fn o_historico_que_termina_no_corte_e_de_um_subagente_parado() {
        for mode in [Mode::Overwrite, Mode::Fill] {
            let mut info = TranscriptInfo::default();
            let linhas = historico(corte());
            let ordem: Vec<&Json> = match mode {
                Mode::Overwrite => linhas.iter().collect(),
                Mode::Fill => linhas.iter().rev().collect(),
            };
            for e in ordem {
                apply_entry(&mut info, e, mode, true);
            }
            assert_eq!(info.interrupted, Some(true), "{mode:?}");
            assert_eq!(info.activity.as_deref(), Some("Pensando…"), "{mode:?}");
        }
    }

    #[test]
    fn o_corte_pelo_uso_de_ferramenta_tambem_conta() {
        let mut info = TranscriptInfo::default();
        let ultima = json!({ "type": "user", "isSidechain": true, "message": { "content": "[Request interrupted by user for tool use]" } });
        for e in historico(ultima) {
            apply_entry(&mut info, &e, Mode::Overwrite, true);
        }
        assert_eq!(info.interrupted, Some(true));
    }

    #[test]
    fn depois_do_corte_uma_resposta_nova_volta_a_valer() {
        let mut info = TranscriptInfo::default();
        for e in historico(corte()) {
            apply_entry(&mut info, &e, Mode::Overwrite, true);
        }
        let resposta = object(json!({ "type": "assistant", "isSidechain": true, "message": { "content": [{ "type": "text", "text": "Retomando." }] } }));
        apply_entry(&mut info, &resposta, Mode::Overwrite, true);
        assert_eq!(info.interrupted, Some(false));
        // O resultado de uma ferramenta também é uma linha "user", e não é corte.
        let resultado = object(json!({ "type": "user", "isSidechain": true, "message": { "content": [{ "type": "tool_result", "tool_use_id": "t1", "content": "ok" }] } }));
        apply_entry(&mut info, &resultado, Mode::Overwrite, true);
        assert_eq!(info.interrupted, Some(false));
    }
}

mod workflows {
    use super::*;
    use crate::model::{AgentStatus, SessionStatus};
    use crate::workflows::{
        find_title, title_from_launch, workflow_agent_status, WorkflowRun, WORKFLOW_SILENCE_MS,
    };

    const LANCADO: &str = "Workflow launched in background. Task ID: w67\nSummary: Uma fase do app: planeja, implementa, testa e mescla cada plano (v4: com a retomada)\nTranscript dir: C:\\x\\subagents\\workflows\\wf_abc-123\nScript file: D:\\app\\workflows\\fase-v4.js\n(Edit this file)";

    #[test]
    fn o_estado_de_um_agente_de_workflow() {
        let now = 10 * WORKFLOW_SILENCE_MS;
        let run = SessionStatus::Running;
        assert_eq!(workflow_agent_status(true, false, run, 0, now), AgentStatus::Done);
        assert_eq!(workflow_agent_status(true, true, SessionStatus::Ended, 0, now), AgentStatus::Done);
        assert_eq!(workflow_agent_status(false, true, run, now, now), AgentStatus::Interrupted);
        assert_eq!(
            workflow_agent_status(false, false, SessionStatus::Ended, now, now),
            AgentStatus::Interrupted
        );
        // Com a sessão parada (o Workflow roda em segundo plano), o que vale é ele escrever.
        for session in [SessionStatus::Idle, SessionStatus::Running] {
            assert_eq!(
                workflow_agent_status(false, false, session, now - 60_000, now),
                AgentStatus::Running
            );
            assert_eq!(
                workflow_agent_status(false, false, session, now - WORKFLOW_SILENCE_MS, now),
                AgentStatus::Interrupted
            );
        }
    }

    #[test]
    fn o_titulo_e_o_summary_sem_o_detalhe_ou_o_nome_do_script() {
        assert_eq!(
            title_from_launch(LANCADO).as_deref(),
            Some("Uma fase do app: planeja, implementa, testa e mescla cada plano")
        );
        let sem_summary = "Workflow launched in background.\nScript file: D:\\app\\workflows\\fase-v4.js\n";
        assert_eq!(title_from_launch(sem_summary).as_deref(), Some("fase-v4"));
        assert_eq!(title_from_launch("Workflow launched in background."), None);
    }

    #[test]
    fn acha_o_titulo_do_run_no_historico_da_sessao() {
        let dir = tempfile::tempdir().unwrap();
        let historico = dir.path().join("sessao.jsonl");
        let outro = LANCADO.replace("wf_abc-123", "wf_outro-1").replace("Uma fase", "Outra fase");
        let linhas: String = [
            json!({ "type": "user", "message": { "content": "faça a fase" } }),
            json!({ "type": "user", "message": { "role": "user", "content": [{ "type": "tool_result", "tool_use_id": "t0", "content": outro }] } }),
            json!({ "type": "user", "message": { "role": "user", "content": [{ "type": "tool_result", "tool_use_id": "t1", "content": [{ "type": "text", "text": LANCADO }] }] } }),
        ]
        .into_iter()
        .map(line)
        .collect();
        fs::write(&historico, linhas).unwrap();
        assert_eq!(
            find_title(&historico, "wf_abc-123").as_deref(),
            Some("Uma fase do app: planeja, implementa, testa e mescla cada plano")
        );
        assert_eq!(
            find_title(&historico, "wf_outro-1").as_deref(),
            Some("Outra fase do app: planeja, implementa, testa e mescla cada plano")
        );
        assert_eq!(find_title(&historico, "wf_nenhum"), None);
        assert_eq!(find_title(&dir.path().join("nao-existe.jsonl"), "wf_abc-123"), None);
    }

    fn agente(pasta: &Path, id: &str, fase: &str, descricao: &str, ultima: Value) {
        fs::write(
            pasta.join(format!("agent-{id}.meta.json")),
            json!({ "agentType": "workflow-subagent", "description": descricao, "workflowPhase": fase, "spawnDepth": 1, "inWorkflowRun": true }).to_string(),
        )
        .unwrap();
        fs::write(
            pasta.join(format!("agent-{id}.jsonl")),
            [
                json!({ "type": "user", "isSidechain": true, "message": { "content": descricao } }),
                ultima,
            ]
            .into_iter()
            .map(line)
            .collect::<String>(),
        )
        .unwrap();
    }

    fn texto(t: &str) -> Value {
        json!({ "type": "assistant", "isSidechain": true, "message": { "model": "claude-opus-5-5", "content": [{ "type": "text", "text": t }] } })
    }

    #[test]
    fn o_run_vira_um_cartao_com_os_agentes_dele() {
        let dir = tempfile::tempdir().unwrap();
        let historico = dir.path().join("sessao.jsonl");
        fs::write(
            &historico,
            line(json!({ "type": "user", "message": { "content": [{ "type": "tool_result", "tool_use_id": "t1", "content": LANCADO }] } })),
        )
        .unwrap();
        let pasta = dir.path().join("sessao").join("subagents").join("workflows").join("wf_abc-123");
        fs::create_dir_all(&pasta).unwrap();
        agente(&pasta, "a1", "Planejar", "planejar 1", texto("Plano pronto."));
        agente(&pasta, "a2", "Implementar", "tarefa 1", texto("Rodando os testes"));
        agente(
            &pasta,
            "a3",
            "Implementar",
            "tarefa velha",
            json!({ "type": "user", "isSidechain": true, "message": { "content": [{ "type": "text", "text": "[Request interrupted by user]" }] } }),
        );
        fs::write(
            pasta.join("journal.jsonl"),
            [
                json!({ "type": "launched" }),
                json!({ "type": "started", "key": "k1", "agentId": "a1", "label": "planejar 1", "phase": "Planejar" }),
                json!({ "type": "result", "key": "k1", "agentId": "a1", "result": { "status": "pronto" } }),
                json!({ "type": "started", "key": "k3", "agentId": "a3", "label": "tarefa velha", "phase": "Implementar" }),
                json!({ "type": "started", "key": "k2", "agentId": "a2", "label": "tarefa 1", "phase": "Implementar" }),
            ]
            .into_iter()
            .map(line)
            .collect::<String>(),
        )
        .unwrap();

        let mut run = WorkflowRun::new("wf_abc-123".into(), pasta.clone());
        run.refresh(&historico);
        let now = crate::clock::now_ms();
        let views = run.views(SessionStatus::Idle, now);
        let get = |id: &str| views.iter().find(|v| v.id == id).unwrap_or_else(|| panic!("sem {id}"));

        let cartao = get("wf_abc-123");
        assert_eq!(views[0].id, "wf_abc-123", "o cartão do run vem primeiro");
        assert_eq!(cartao.parent_id, None);
        assert_eq!(cartao.agent_type, "workflow");
        assert_eq!(cartao.description, "Uma fase do app: planeja, implementa, testa e mescla cada plano");
        assert_eq!(cartao.status, AgentStatus::Running);
        assert_eq!(cartao.activity.as_deref(), Some("Implementar: tarefa 1"));
        assert_eq!(cartao.depth, 1);

        for id in ["a1", "a2", "a3"] {
            assert_eq!(get(id).parent_id.as_deref(), Some("wf_abc-123"), "{id}");
            assert_eq!(get(id).depth, 2, "{id}");
        }
        assert_eq!(get("a1").status, AgentStatus::Done);
        assert_eq!(get("a1").agent_type, "Planejar");
        assert_eq!(get("a2").status, AgentStatus::Running);
        assert_eq!(get("a2").agent_type, "Implementar");
        assert_eq!(get("a3").status, AgentStatus::Interrupted);

        // Bem depois, sem ninguém escrevendo: o a2 parou sem terminar, e o run também.
        let depois = run.views(SessionStatus::Idle, now + 2 * WORKFLOW_SILENCE_MS);
        assert_eq!(depois[0].status, AgentStatus::Interrupted);
        assert_eq!(depois[0].activity.as_deref(), Some("3 agentes"));

        // O a2 e o a3 terminam (o resultado no journal): o run inteiro terminou.
        append(
            &pasta.join("journal.jsonl"),
            [
                json!({ "type": "result", "key": "k2", "agentId": "a2", "result": {} }),
                json!({ "type": "result", "key": "k3", "agentId": "a3", "result": {} }),
            ]
            .into_iter()
            .map(line)
            .collect::<String>()
            .as_bytes(),
        );
        run.refresh(&historico);
        let fim = run.views(SessionStatus::Idle, now + 2 * WORKFLOW_SILENCE_MS);
        assert!(fim.iter().all(|v| v.status == AgentStatus::Done));
    }

    #[test]
    fn run_sem_agente_ainda_nao_aparece() {
        let dir = tempfile::tempdir().unwrap();
        let pasta = dir.path().join("wf_vazio");
        fs::create_dir_all(&pasta).unwrap();
        fs::write(pasta.join("journal.jsonl"), line(json!({ "type": "launched" }))).unwrap();
        let mut run = WorkflowRun::new("wf_vazio".into(), pasta);
        run.refresh(&dir.path().join("sessao.jsonl"));
        assert!(run.views(SessionStatus::Idle, crate::clock::now_ms()).is_empty());
    }
}

mod pastas {
    use super::*;
    use crate::load_settings;
    use crate::model::Account;

    #[test]
    fn acha_claude_e_claude_traco_que_tenham_projects_ou_sessions() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path();
        fs::create_dir_all(dir.join(".claude").join("projects")).unwrap();
        fs::create_dir_all(dir.join(".claude-pessoal").join("sessions")).unwrap();
        fs::create_dir_all(dir.join(".claude-vazia")).unwrap();
        fs::write(dir.join(".claude.json"), "{}").unwrap();
        let nenhum = dir.join("nao-existe.json");
        assert_eq!(
            load_settings(&nenhum, None, dir).config_dirs,
            vec![dir.join(".claude"), dir.join(".claude-pessoal")]
        );

        // "pastas" no arquivo manda, como a VAGENTES_DIRS do servidor em Node.
        let file = dir.join("vagents.config.json");
        fs::write(&file, json!({ "pastas": [dir.join("x")] }).to_string()).unwrap();
        assert_eq!(
            load_settings(&file, None, dir).config_dirs,
            vec![dir.join("x")]
        );
    }

    #[test]
    fn claude_config_dir_entra_primeiro_e_sem_repetir() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path();
        fs::create_dir_all(dir.join(".claude").join("projects")).unwrap();
        let outra = dir.join("outra");
        let settings = load_settings(
            &dir.join("nao-existe.json"),
            Some(&outra.to_string_lossy()),
            dir,
        );
        assert_eq!(settings.config_dirs, vec![outra, dir.join(".claude")]);
        let mesma = dir.join(".CLAUDE").to_string_lossy().into_owned();
        let settings = load_settings(&dir.join("nao-existe.json"), Some(&mesma), dir);
        assert_eq!(settings.config_dirs.len(), 1);
    }

    #[test]
    fn da_nome_e_comando_as_contas_pelo_vagents_config_json_as_outras_ficam_com_o_nome_da_pasta() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path();
        let dirs = [
            dir.join(".claude-pessoal"),
            dir.join(".claude"),
            dir.join(".claude-teste"),
        ];
        let file = dir.join("vagents.config.json");
        fs::write(
            &file,
            json!({
                "contas": [{ "pasta": "~/.claude-pessoal", "nome": "Pessoal", "comando": "claude" }],
                "pastas": dirs,
            })
            .to_string(),
        )
        .unwrap();
        let shown = |i: usize| dirs[i].to_string_lossy().into_owned();
        assert_eq!(
            load_settings(&file, None, dir).accounts,
            vec![
                Account {
                    dir: shown(0),
                    name: "Pessoal".into(),
                    command: Some("claude".into())
                },
                Account {
                    dir: shown(1),
                    name: "padrão".into(),
                    command: None
                },
                Account {
                    dir: shown(2),
                    name: "teste".into(),
                    command: None
                },
            ]
        );

        fs::create_dir_all(dir.join(".claude-pessoal").join("sessions")).unwrap();
        assert_eq!(
            load_settings(&dir.join("nao-existe.json"), None, dir).accounts[0].name,
            "pessoal"
        );
    }

    #[test]
    fn retencao_em_horas_com_padrao_de_24() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path();
        let file = dir.join("vagents.config.json");
        assert_eq!(load_settings(&file, None, dir).retention_ms, 24 * 3_600_000);
        for (valor, esperado) in [
            (json!(2), 2 * 3_600_000),
            (json!(0.5), 1_800_000),
            (json!("3"), 3 * 3_600_000),
            (json!(-1), 24 * 3_600_000),
            (json!("abc"), 24 * 3_600_000),
        ] {
            fs::write(&file, json!({ "retencaoHoras": valor }).to_string()).unwrap();
            assert_eq!(
                load_settings(&file, None, dir).retention_ms,
                esperado,
                "retencaoHoras = {valor}"
            );
        }
    }

    #[test]
    fn arquivo_invalido_ou_com_bom_nao_atrapalha() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path();
        fs::create_dir_all(dir.join(".claude").join("sessions")).unwrap();
        let file = dir.join("vagents.config.json");
        fs::write(&file, "{ \"contas\": [").unwrap();
        let settings = load_settings(&file, None, dir);
        assert_eq!(settings.config_dirs, vec![dir.join(".claude")]);
        assert_eq!(settings.accounts[0].name, "padrão");

        let conta = json!({ "contas": [{ "pasta": "~/.claude", "nome": "Trabalho" }] }).to_string();
        fs::write(
            &file,
            [b"\xef\xbb\xbf".as_slice(), conta.as_bytes()].concat(),
        )
        .unwrap();
        assert_eq!(load_settings(&file, None, dir).accounts[0].name, "Trabalho");
    }
}

mod monitor {
    use super::*;
    use std::sync::atomic::{AtomicI64, Ordering};
    use std::sync::Arc;
    use std::time::{Duration, SystemTime};

    use crate::clock::{format_iso_ms, now_ms};
    use crate::model::{Account, SessionStatus};
    use crate::{Monitor, Settings};

    const HOUR: i64 = 3_600_000;

    fn settings(cfg: &Path) -> Settings {
        Settings {
            config_dirs: vec![cfg.to_path_buf()],
            accounts: vec![Account {
                dir: cfg.to_string_lossy().into_owned(),
                name: "Trabalho".into(),
                command: Some("claude-trabalho".into()),
            }],
            retention_ms: 24 * HOUR,
        }
    }

    #[test]
    fn e_send_para_rodar_numa_thread() {
        fn send<T: Send>() {}
        send::<Monitor>();
    }

    #[test]
    fn monta_as_sessoes_abertas_e_as_encerradas_ha_pouco_com_os_subagentes() {
        let now = now_ms();
        let home = tempfile::tempdir().unwrap();
        let cfg = home.path().join(".claude");
        let project = cfg.join("projects").join("D--app");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::create_dir_all(project.join("aberta").join("subagents")).unwrap();

        fs::write(
            cfg.join("sessions").join("111.json"),
            json!({ "pid": 111, "sessionId": "aberta", "cwd": "D:\\app", "name": "app-1", "nameSource": "derived", "status": "waiting", "waitingFor": "input needed", "startedAt": now - 60_000 }).to_string(),
        )
        .unwrap();
        let transcript: String = [
            json!({ "type": "user", "cwd": "D:\\app", "timestamp": format_iso_ms(now - 50_000), "message": { "content": "arruma o login" } }),
            json!({ "type": "assistant", "timestamp": format_iso_ms(now - 40_000), "message": { "model": "claude-opus-5-5", "content": [{ "type": "tool_use", "name": "AskUserQuestion", "input": {} }] } }),
            json!({ "type": "ai-title", "aiTitle": "Login quebrado" }),
            json!({ "type": "last-prompt", "lastPrompt": "arruma o login" }),
        ]
        .into_iter()
        .map(line)
        .collect();
        fs::write(project.join("aberta.jsonl"), transcript).unwrap();
        let sub = project.join("aberta").join("subagents");
        fs::write(
            sub.join("agent-a1.meta.json"),
            json!({ "agentType": "Explore", "description": "Achar o bug", "spawnDepth": 1, "toolUseId": "t1", "finished": true }).to_string(),
        )
        .unwrap();
        fs::write(
            sub.join("agent-a1.jsonl"),
            line(json!({ "type": "assistant", "isSidechain": true, "message": { "content": [{ "type": "text", "text": "Achei." }] } })),
        )
        .unwrap();
        fs::write(
            sub.join("agent-a2.meta.json"),
            json!({ "agentType": "general-purpose", "description": "Corrigir", "spawnDepth": 1, "toolUseId": "t2" }).to_string(),
        )
        .unwrap();
        fs::write(
            sub.join("agent-a2.jsonl"),
            line(json!({ "type": "assistant", "isSidechain": true, "message": { "content": [{ "type": "tool_use", "id": "t3", "name": "Agent", "input": { "description": "Testar" } }] } })),
        )
        .unwrap();
        // Um neto: criado pela chamada t3, que está no histórico do a2.
        fs::write(
            sub.join("agent-a3.meta.json"),
            json!({ "agentType": "general-purpose", "description": "Testar", "spawnDepth": 2, "toolUseId": "t3" }).to_string(),
        )
        .unwrap();
        fs::write(
            sub.join("agent-a3.jsonl"),
            line(json!({ "type": "assistant", "isSidechain": true, "message": { "content": [{ "type": "text", "text": "rodando" }] } })),
        )
        .unwrap();
        // Um Workflow: a pasta do run, com o journal e um agente que já terminou.
        let run = sub.join("workflows").join("wf_t-1");
        fs::create_dir_all(&run).unwrap();
        fs::write(
            run.join("journal.jsonl"),
            [
                json!({ "type": "started", "key": "k", "agentId": "w1", "label": "revisar", "phase": "Revisar" }),
                json!({ "type": "result", "key": "k", "agentId": "w1", "result": {} }),
            ]
            .into_iter()
            .map(line)
            .collect::<String>(),
        )
        .unwrap();
        fs::write(
            run.join("agent-w1.meta.json"),
            json!({ "agentType": "workflow-subagent", "description": "revisar", "workflowPhase": "Revisar", "spawnDepth": 1 }).to_string(),
        )
        .unwrap();
        fs::write(
            run.join("agent-w1.jsonl"),
            line(json!({ "type": "assistant", "isSidechain": true, "message": { "content": [{ "type": "text", "text": "Nada a corrigir." }] } })),
        )
        .unwrap();

        fs::write(
            project.join("antiga.jsonl"),
            line(json!({ "type": "ai-title", "aiTitle": "Antiga" })),
        )
        .unwrap();
        fs::write(
            project.join("velha.jsonl"),
            line(json!({ "type": "ai-title", "aiTitle": "Velha" })),
        )
        .unwrap();
        let two_days_ago = SystemTime::now() - Duration::from_secs(48 * 3600);
        OpenOptions::new()
            .write(true)
            .open(project.join("velha.jsonl"))
            .unwrap()
            .set_modified(two_days_ago)
            .unwrap();

        let mut monitor = Monitor::with_clock(
            settings(&cfg),
            Box::new(move || now),
            Box::new(|pid| pid == 111),
        );
        let snap = monitor
            .tick()
            .expect("o primeiro tick sempre traz um retrato");

        let resumo: Vec<(&str, SessionStatus)> = snap
            .sessions
            .iter()
            .map(|s| (s.title.as_str(), s.status))
            .collect();
        assert_eq!(
            resumo,
            vec![
                ("Login quebrado", SessionStatus::Waiting),
                ("Antiga", SessionStatus::Ended)
            ]
        );
        let open = &snap.sessions[0];
        assert_eq!(open.waiting_for.as_deref(), Some("input needed"));
        assert_eq!(open.last_prompt.as_deref(), Some("arruma o login"));
        assert_eq!(
            open.activity.as_deref(),
            Some("Fazendo uma pergunta para você")
        );
        assert_eq!(open.project, "app");
        assert_eq!(open.account, "Trabalho");
        assert_eq!(open.account_command.as_deref(), Some("claude-trabalho"));
        assert_eq!(open.pid, Some(111));
        assert_eq!(open.started_at, Some(now - 60_000));
        assert_eq!(open.activity_at, Some(now - 40_000));
        assert_eq!(open.key, format!("{}|aberta", cfg.to_string_lossy()));
        let agent = |id: &str| {
            open.agents
                .iter()
                .find(|a| a.id == id)
                .unwrap_or_else(|| panic!("sem o subagente {id}"))
        };
        assert_eq!(agent("a1").status, crate::model::AgentStatus::Done);
        assert_eq!(agent("a1").activity.as_deref(), Some("Achei."));
        assert_eq!(agent("a2").status, crate::model::AgentStatus::Running);
        assert_eq!(agent("a2").parent_id, None);
        assert_eq!(agent("a3").parent_id.as_deref(), Some("a2"));
        assert_eq!(agent("a3").depth, 2);
        assert_eq!(agent("wf_t-1").agent_type, "workflow");
        assert_eq!(agent("wf_t-1").description, "Workflow");
        assert_eq!(agent("wf_t-1").parent_id, None);
        assert_eq!(agent("w1").parent_id.as_deref(), Some("wf_t-1"));
        assert_eq!(agent("w1").agent_type, "Revisar");
        assert_eq!(agent("w1").status, crate::model::AgentStatus::Done);

        let antiga = &snap.sessions[1];
        assert_eq!(antiga.pid, None);
        assert_eq!(antiga.project, "(sem pasta)");
        assert!(antiga.agents.is_empty());
        assert_eq!(monitor.snapshot(), &snap);
    }

    #[test]
    fn so_devolve_retrato_quando_algo_muda() {
        let clock = Arc::new(AtomicI64::new(now_ms()));
        let home = tempfile::tempdir().unwrap();
        let cfg = home.path().join(".claude");
        let project = cfg.join("projects").join("D--app");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::create_dir_all(&project).unwrap();
        fs::write(
            cfg.join("sessions").join("7.json"),
            json!({ "pid": 7, "sessionId": "s", "cwd": "D:\\app", "status": "busy" }).to_string(),
        )
        .unwrap();
        let transcript = project.join("s.jsonl");
        fs::write(
            &transcript,
            line(json!({ "type": "ai-title", "aiTitle": "Tema" })),
        )
        .unwrap();

        let now = Arc::clone(&clock);
        let mut monitor = Monitor::with_clock(
            settings(&cfg),
            Box::new(move || now.load(Ordering::SeqCst)),
            Box::new(|_| true),
        );
        let first = monitor
            .tick()
            .expect("o primeiro tick sempre traz um retrato");
        assert_eq!(first.sessions[0].status, SessionStatus::Running);
        assert_eq!(first.sessions[0].activity, None);

        clock.fetch_add(1000, Ordering::SeqCst);
        assert_eq!(monitor.tick(), None, "nada mudou");

        append(
            &transcript,
            line(json!({ "type": "assistant", "message": { "content": [{ "type": "tool_use", "name": "Read", "input": { "file_path": "D:\\app\\x.rs" } }] } }))
                .as_bytes(),
        );
        clock.fetch_add(1000, Ordering::SeqCst);
        let next = monitor.tick().expect("o histórico cresceu");
        assert_eq!(next.sessions[0].activity.as_deref(), Some("Read: x.rs"));
        assert_eq!(next.generated_at, clock.load(Ordering::SeqCst));
    }

    #[test]
    fn sessao_aberta_sem_historico_apressa_a_varredura() {
        let t0 = now_ms();
        let clock = Arc::new(AtomicI64::new(t0));
        let home = tempfile::tempdir().unwrap();
        let cfg = home.path().join(".claude");
        let project = cfg.join("projects").join("D--app");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::create_dir_all(&project).unwrap();
        fs::write(
            cfg.join("sessions").join("7.json"),
            json!({ "pid": 7, "sessionId": "nova", "cwd": "D:\\app", "name": "app-7", "status": "idle" }).to_string(),
        )
        .unwrap();

        let now = Arc::clone(&clock);
        let mut monitor = Monitor::with_clock(
            settings(&cfg),
            Box::new(move || now.load(Ordering::SeqCst)),
            Box::new(|_| true),
        );
        let first = monitor.tick().unwrap();
        assert_eq!(first.sessions[0].title, "app-7");

        fs::write(
            project.join("nova.jsonl"),
            line(json!({ "type": "ai-title", "aiTitle": "Tema novo" })),
        )
        .unwrap();
        clock.store(t0 + 500, Ordering::SeqCst);
        assert_eq!(monitor.tick(), None, "antes de 1 s não varre de novo");
        clock.store(t0 + 1000, Ordering::SeqCst);
        assert_eq!(monitor.tick().unwrap().sessions[0].title, "Tema novo");
    }

    #[test]
    fn registro_de_processo_morto_so_fica_se_o_historico_estiver_na_retencao() {
        let t0 = now_ms();
        let clock = Arc::new(AtomicI64::new(t0));
        let home = tempfile::tempdir().unwrap();
        let cfg = home.path().join(".claude");
        let project = cfg.join("projects").join("D--app");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::create_dir_all(&project).unwrap();
        fs::write(
            cfg.join("sessions").join("8.json"),
            json!({ "pid": 8, "sessionId": "morta", "cwd": "D:\\app", "status": "busy" }).to_string(),
        )
        .unwrap();

        let now = Arc::clone(&clock);
        let mut monitor = Monitor::with_clock(
            settings(&cfg),
            Box::new(move || now.load(Ordering::SeqCst)),
            Box::new(|_| false),
        );
        monitor.tick();
        assert!(monitor.snapshot().sessions.is_empty(), "sem histórico, o registro órfão não aparece");

        fs::write(project.join("morta.jsonl"), line(json!({ "type": "ai-title", "aiTitle": "Travou" }))).unwrap();
        clock.store(t0 + 3_000, Ordering::SeqCst);
        monitor.tick();
        let sessoes = &monitor.snapshot().sessions;
        assert_eq!(sessoes.len(), 1);
        assert_eq!(sessoes[0].status, SessionStatus::Ended);
        assert_eq!(sessoes[0].title, "Travou");
    }
}

mod pais {
    use crate::subagents::{parse_meta, resolve_parents, AgentTracker};

    #[test]
    fn neto_sem_pai_achado_desiste_depois_de_3_tentativas() {
        let dir = tempfile::tempdir().unwrap();
        let mut agentes = vec![AgentTracker::new(dir.path().to_path_buf(), "neto".into())];
        agentes[0].meta = parse_meta(Some(r#"{"spawnDepth":2,"toolUseId":"toolu_x"}"#));
        for tentativa in 0..3 {
            resolve_parents(&mut agentes, tentativa * 10_000);
            assert_eq!(agentes[0].parent_id, None, "tentativa {}", tentativa + 1);
        }
        resolve_parents(&mut agentes, 30_000);
        assert_eq!(agentes[0].parent_id, Some(None), "depois de 3, fica ligado ao principal");
    }
}

mod horario {
    use crate::clock::{format_iso_ms, parse_iso_ms};

    #[test]
    fn le_os_horarios_dos_historicos_como_o_date_parse() {
        // Os valores esperados vieram do Date.parse do Node.
        assert_eq!(
            parse_iso_ms("2026-11-09T14:44:24.748Z"),
            Some(1_794_235_464_748)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T10:00:00Z"),
            Some(1_794_218_400_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T10:00:00+00:00"),
            Some(1_794_218_400_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T10:00:00+0000"),
            Some(1_794_218_400_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T07:00:00-03:00"),
            Some(1_794_218_400_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T10:00:00.5Z"),
            Some(1_794_218_400_500)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T10:00:00.123456Z"),
            Some(1_794_218_400_123)
        );
        assert_eq!(parse_iso_ms("2026-11-09T10:00Z"), Some(1_794_218_400_000));
        assert_eq!(
            parse_iso_ms("2026-11-09t10:00:00z"),
            Some(1_794_218_400_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09 10:00:00Z"),
            Some(1_794_218_400_000)
        );
        assert_eq!(parse_iso_ms("2026-11-09"), Some(1_794_182_400_000));
        assert_eq!(
            parse_iso_ms("2024-02-29T00:00:00Z"),
            Some(1_709_164_800_000)
        );
        assert_eq!(
            parse_iso_ms("2026-02-30T00:00:00Z"),
            Some(1_772_409_600_000)
        );
        assert_eq!(
            parse_iso_ms("2026-11-09T24:00:00Z"),
            Some(1_794_268_800_000)
        );
        assert_eq!(parse_iso_ms("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_iso_ms("1969-12-31T23:59:59.999Z"), Some(-1));
    }

    #[test]
    fn recusa_o_que_nao_e_horario() {
        for invalido in [
            "",
            "ontem",
            "2026-13-01T00:00:00Z",
            "2026-11-32T00:00:00Z",
            "2026-11-09T23:59:60Z",
            "2026-11-09T24:00:01Z",
            "2026-11-09T10:00:00,5Z",
            "2026-11-09T10:00:00.Z",
            "2026-11-09T10:00:00+05",
            " 2026-11-09T10:00:00Z",
            "2026-11-09T10:00:00Z ",
            "2026-11-09T10:00:00",
            "2026-1-09T10:00:00Z",
            "2026-11-09T10:00:00Zx",
            "2026-11-09T1ç:00:00Z",
        ] {
            assert_eq!(parse_iso_ms(invalido), None, "{invalido:?}");
        }
    }

    #[test]
    fn escreve_e_le_de_volta() {
        for ms in [
            0,
            -1,
            1_794_235_464_748,
            951_782_400_000,
            4_102_444_799_999,
            -62_135_596_800_000,
        ] {
            assert_eq!(
                parse_iso_ms(&format_iso_ms(ms)),
                Some(ms),
                "{}",
                format_iso_ms(ms)
            );
        }
        assert_eq!(format_iso_ms(1_794_235_464_748), "2026-11-09T14:44:24.748Z");
    }
}

mod formato_json {
    use serde_json::{json, Value};

    use crate::model::{AgentStatus, AgentView, SessionStatus, SessionView, Snapshot};

    fn keys(value: &Value) -> Vec<&str> {
        let mut keys: Vec<&str> = value
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        keys
    }

    fn snapshot() -> Snapshot {
        Snapshot {
            generated_at: 1_794_235_464_748,
            config_dirs: vec!["C:\\Users\\voce\\.claude".into()],
            retention_ms: 86_400_000,
            sessions: vec![SessionView {
                key: "C:\\Users\\voce\\.claude|s1".into(),
                session_id: "s1".into(),
                config_dir: "C:\\Users\\voce\\.claude".into(),
                account: "Trabalho".into(),
                account_command: Some("claude-trabalho".into()),
                pid: Some(111),
                kind: None,
                cwd: "D:\\app".into(),
                project: "app".into(),
                title: "Login quebrado".into(),
                last_prompt: None,
                activity: Some("Bash: Roda os testes".into()),
                activity_at: None,
                model: None,
                git_branch: None,
                permission_mode: None,
                status: SessionStatus::Waiting,
                waiting_for: Some("input needed".into()),
                status_since: None,
                started_at: Some(5),
                updated_at: 9,
                agents: vec![AgentView {
                    id: "a1".into(),
                    parent_id: None,
                    description: "Achar o bug".into(),
                    agent_type: "Explore".into(),
                    name: None,
                    model: None,
                    status: AgentStatus::Interrupted,
                    started_at: None,
                    updated_at: 3,
                    activity: None,
                    depth: 1,
                }],
                plan: None,
            }],
        }
    }

    #[test]
    fn o_retrato_sai_no_formato_do_model_ts() {
        let snap = snapshot();
        let value = serde_json::to_value(&snap).unwrap();
        assert_eq!(
            keys(&value),
            ["configDirs", "generatedAt", "retentionMs", "sessions"]
        );
        let session = &value["sessions"][0];
        assert_eq!(
            keys(session),
            [
                "account",
                "accountCommand",
                "activity",
                "agents",
                "configDir",
                "cwd",
                "key",
                "pid",
                "project",
                "sessionId",
                "startedAt",
                "status",
                "title",
                "updatedAt",
                "waitingFor"
            ]
        );
        assert_eq!(session["status"], json!("waiting"));
        assert_eq!(session["pid"], json!(111));
        let agent = &session["agents"][0];
        assert_eq!(
            keys(agent),
            [
                "agentType",
                "depth",
                "description",
                "id",
                "parentId",
                "status",
                "updatedAt"
            ]
        );
        assert_eq!(agent["parentId"], Value::Null);
        assert_eq!(agent["status"], json!("interrupted"));

        // E volta igual.
        assert_eq!(serde_json::from_value::<Snapshot>(value).unwrap(), snap);
    }

    #[test]
    fn os_estados_saem_em_minusculas() {
        let session = [
            SessionStatus::Running,
            SessionStatus::Waiting,
            SessionStatus::Shell,
            SessionStatus::Idle,
            SessionStatus::Ended,
        ];
        assert_eq!(
            serde_json::to_value(session).unwrap(),
            json!(["running", "waiting", "shell", "idle", "ended"])
        );
        let agent = [
            AgentStatus::Running,
            AgentStatus::Done,
            AgentStatus::Interrupted,
        ];
        assert_eq!(
            serde_json::to_value(agent).unwrap(),
            json!(["running", "done", "interrupted"])
        );
    }

    #[test]
    fn o_pai_aparece_quando_existe() {
        let mut snap = snapshot();
        snap.sessions[0].agents[0].parent_id = Some("a0".into());
        let value = serde_json::to_value(&snap).unwrap();
        assert_eq!(value["sessions"][0]["agents"][0]["parentId"], json!("a0"));
    }
}

mod tarefas {
    use super::*;
    use std::path::PathBuf;

    use crate::clock::parse_iso_ms;
    use crate::model::{Account, PlanView, SessionStatus, StageView, TaskStatus, TaskView};
    use crate::tarefas::{parse_task, split_stage, TaskList};
    use crate::transcript::describe_tool;
    use crate::{Monitor, Settings};

    /// O arquivo de uma tarefa, como o Claude Code grava em `tasks/<sessão>/<id>.json`.
    fn tarefa(id: &str, titulo: &str, estado: &str, etapa: Option<&str>) -> String {
        let mut t = json!({
            "id": id, "subject": titulo, "description": format!("Fazer: {titulo}"),
            "activeForm": format!("Fazendo {id}"), "status": estado, "blocks": [], "blockedBy": []
        });
        if let Some(etapa) = etapa {
            t["metadata"] = json!({ "etapa": etapa });
        }
        serde_json::to_string_pretty(&t).unwrap()
    }

    /// A linha do histórico com o resultado de um TaskCreate, no formato do Claude Code 2.1.341.
    fn criada(id: &str, titulo: &str, quando: &str) -> String {
        line(json!({
            "parentUuid": "p", "isSidechain": false, "type": "user",
            "message": { "role": "user", "content": [{ "tool_use_id": "toolu_1", "type": "tool_result", "content": format!("Task #{id} created successfully: {titulo}") }] },
            "uuid": "u", "timestamp": quando,
            "toolUseResult": { "task": { "id": id, "subject": titulo, "description": "..." } },
            "sessionId": "s", "version": "2.1.341"
        }))
    }

    /// A linha do histórico com o resultado de um TaskUpdate que mudou o estado.
    fn mudou(id: &str, de: &str, para: &str, quando: &str) -> String {
        line(json!({
            "parentUuid": "p", "isSidechain": false, "type": "user",
            "message": { "role": "user", "content": [{ "tool_use_id": "toolu_2", "type": "tool_result", "content": format!("Updated task #{id} status") }] },
            "uuid": "u", "timestamp": quando,
            "toolUseResult": { "success": true, "taskId": id, "updatedFields": ["status"], "statusChange": { "from": de, "to": para } },
            "sessionId": "s", "version": "2.1.341"
        }))
    }

    fn ms(iso: &str) -> i64 {
        parse_iso_ms(iso).unwrap()
    }

    const TESTE_REAL: [(&str, &str, &str); 4] = [
        (
            "1",
            "Etapa 1 · Implementar o módulo conversor.py",
            "Implementar",
        ),
        (
            "2",
            "Etapa 2 · Escrever os testes em test_conversor.py",
            "Testar",
        ),
        (
            "3",
            "Etapa 3 · Rodar os testes e corrigir falhas",
            "Verificar",
        ),
        ("4", "Etapa 4 · Escrever o README.md", "Documentar"),
    ];

    /// A pasta das tarefas e o histórico como o teste de 10/12/2026 deixou: quatro tarefas, uma por
    /// etapa, todas concluídas. Devolve o caminho do histórico.
    fn teste_real(cfg: &Path, sessao: &str) -> PathBuf {
        let pasta = cfg.join("tasks").join(sessao);
        fs::create_dir_all(&pasta).unwrap();
        fs::write(pasta.join(".lock"), "").unwrap();
        for (id, titulo, etapa) in TESTE_REAL {
            fs::write(
                pasta.join(format!("{id}.json")),
                tarefa(id, titulo, "completed", Some(etapa)),
            )
            .unwrap();
        }
        let [t1, t2, t3, t4] = TESTE_REAL;
        let historico: String = [
            line(json!({ "type": "ai-title", "aiTitle": "Conversor de temperaturas" })),
            criada("1", t1.1, "2026-12-10T17:54:58.045Z"),
            criada("2", t2.1, "2026-12-10T17:54:59.100Z"),
            criada("3", t3.1, "2026-12-10T17:55:00.200Z"),
            criada("4", t4.1, "2026-12-10T17:55:01.300Z"),
            mudou("1", "pending", "in_progress", "2026-12-10T17:55:24.259Z"),
            mudou("1", "in_progress", "completed", "2026-12-10T17:55:31.000Z"),
            mudou("2", "pending", "in_progress", "2026-12-10T17:55:31.500Z"),
            mudou("2", "in_progress", "completed", "2026-12-10T17:55:50.000Z"),
            mudou("3", "pending", "in_progress", "2026-12-10T17:55:51.000Z"),
            mudou("3", "in_progress", "completed", "2026-12-10T17:56:16.000Z"),
            mudou("4", "pending", "in_progress", "2026-12-10T17:56:16.500Z"),
            mudou("4", "in_progress", "completed", "2026-12-10T17:56:25.000Z"),
        ]
        .concat();
        let caminho = cfg
            .join("projects")
            .join("D--app")
            .join(format!("{sessao}.jsonl"));
        fs::create_dir_all(caminho.parent().unwrap()).unwrap();
        fs::write(&caminho, historico).unwrap();
        caminho
    }

    #[test]
    fn tira_o_numero_da_etapa_do_titulo() {
        assert_eq!(
            split_stage("Etapa 2 · Escrever os testes"),
            (Some(2), "Escrever os testes")
        );
        assert_eq!(
            split_stage("  fase 3: Revisar o código "),
            (Some(3), "Revisar o código")
        );
        assert_eq!(split_stage("Stage 10 — Deploy"), (Some(10), "Deploy"));
        assert_eq!(split_stage("ETAPA 1 - Ler"), (Some(1), "Ler"));
        assert_eq!(split_stage("Etapa 4"), (Some(4), "Etapa 4"));
        assert_eq!(split_stage("Etapas 2 e 3"), (None, "Etapas 2 e 3"));
        assert_eq!(split_stage("Fase de testes"), (None, "Fase de testes"));
        assert_eq!(split_stage("Ação 1 · revisar"), (None, "Ação 1 · revisar"));
        assert_eq!(split_stage("Corrigir o login"), (None, "Corrigir o login"));
    }

    #[test]
    fn le_o_arquivo_da_tarefa() {
        let t = parse_task(
            &tarefa("2", TESTE_REAL[1].1, "completed", Some("Testar")),
            "2",
        )
        .unwrap();
        assert_eq!(t.id, "2");
        assert_eq!(
            t.subject,
            "Etapa 2 · Escrever os testes em test_conversor.py"
        );
        assert_eq!(t.status, TaskStatus::Done);
        assert_eq!(t.stage_name.as_deref(), Some("Testar"));
        assert_eq!(t.stage_number, None);
        assert_eq!(t.active_form.as_deref(), Some("Fazendo 2"));
        assert_eq!(
            parse_task(&tarefa("1", "x", "in_progress", None), "1")
                .unwrap()
                .status,
            TaskStatus::Running
        );
        assert_eq!(
            parse_task(&tarefa("1", "x", "pending", None), "1")
                .unwrap()
                .status,
            TaskStatus::Pending
        );
        // O nome da etapa com o número na frente, ou só o número.
        let t = parse_task(
            &tarefa("3", "Integrar", "pending", Some("Etapa 2 · Implementar")),
            "3",
        )
        .unwrap();
        assert_eq!(
            (t.stage_number, t.stage_name.as_deref()),
            (Some(2), Some("Implementar"))
        );
        let t = parse_task(&tarefa("3", "Integrar", "pending", Some("3. Validar")), "3").unwrap();
        assert_eq!(
            (t.stage_number, t.stage_name.as_deref()),
            (Some(3), Some("Validar"))
        );
        let t = parse_task(
            r#"{"id":"5","subject":"x","status":"pending","metadata":{"etapa":4}}"#,
            "5",
        )
        .unwrap();
        assert_eq!((t.stage_number, t.stage_name), (Some(4), None));
        // Uma palavra e o número, sem nome: guardado inteiro, à parte.
        let t = parse_task(&tarefa("6", "Etapa 13 · x", "pending", Some("Fase 14")), "6").unwrap();
        assert_eq!(
            (t.stage_number, t.stage_name, t.stage_label.as_deref()),
            (Some(14), None, Some("Fase 14"))
        );
        let t = parse_task(&tarefa("6", "x", "pending", Some("3")), "6").unwrap();
        assert_eq!(t.stage_label, None);
        // Sem id no arquivo, vale o nome dele.
        assert_eq!(
            parse_task(r#"{"subject":"x","status":"pending"}"#, "7")
                .unwrap()
                .id,
            "7"
        );
    }

    #[test]
    fn nao_e_tarefa_sem_titulo_apagada_ou_pela_metade() {
        assert_eq!(parse_task(r#"{"id":"1","status":"pending"}"#, "1"), None);
        assert_eq!(
            parse_task(r#"{"id":"1","subject":"x","status":"deleted"}"#, "1"),
            None
        );
        assert_eq!(parse_task(r#"{"id":"1","subject":"x","sta"#, "1"), None);
        assert_eq!(parse_task("", "1"), None);
    }

    #[test]
    fn monta_o_plano_do_teste_real_com_as_etapas_e_os_horarios() {
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let historico = teste_real(&cfg, "s1");
        let mut lista = TaskList::new(&cfg.to_string_lossy(), "s1");
        assert!(!lista.has_tasks());
        lista.refresh(0, false);
        assert!(
            lista.has_tasks(),
            "o .lock não conta, as quatro tarefas sim"
        );
        lista.read_history(&historico, fs::metadata(&historico).unwrap().len());

        let plano = lista.view().unwrap();
        let etapas: Vec<(Option<u32>, Option<&str>, Vec<&str>)> = plano
            .stages
            .iter()
            .map(|e| {
                (
                    e.number,
                    e.name.as_deref(),
                    e.tasks.iter().map(|t| t.title.as_str()).collect(),
                )
            })
            .collect();
        assert_eq!(
            etapas,
            vec![
                (
                    Some(1),
                    Some("Implementar"),
                    vec!["Implementar o módulo conversor.py"]
                ),
                (
                    Some(2),
                    Some("Testar"),
                    vec!["Escrever os testes em test_conversor.py"]
                ),
                (
                    Some(3),
                    Some("Verificar"),
                    vec!["Rodar os testes e corrigir falhas"]
                ),
                (Some(4), Some("Documentar"), vec!["Escrever o README.md"]),
            ]
        );
        let t1 = &plano.stages[0].tasks[0];
        assert_eq!(t1.status, TaskStatus::Done);
        assert_eq!(t1.active_form.as_deref(), Some("Fazendo 1"));
        assert_eq!(t1.created_at, Some(ms("2026-12-10T17:54:58.045Z")));
        assert_eq!(t1.started_at, Some(ms("2026-12-10T17:55:24.259Z")));
        assert_eq!(t1.finished_at, Some(ms("2026-12-10T17:55:31.000Z")));
        let t4 = &plano.stages[3].tasks[0];
        assert_eq!(t4.finished_at, Some(ms("2026-12-10T17:56:25.000Z")));
    }

    #[test]
    fn junta_varias_tarefas_por_etapa_e_deixa_as_sem_etapa_no_fim() {
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let pasta = cfg.join("tasks").join("s");
        fs::create_dir_all(&pasta).unwrap();
        let tarefas = [
            ("1", "Etapa 1 · Ler o código", "completed", Some("Entender")),
            (
                "2",
                "Etapa 2 · Criar a tabela",
                "completed",
                Some("Implementar"),
            ),
            (
                "3",
                "Etapa 1 · Mapear as rotas",
                "completed",
                Some("Entender"),
            ),
            // Sem o prefixo, mas com o nome de uma etapa que já tem número: entra nela.
            (
                "4",
                "Integrar o gateway",
                "in_progress",
                Some("implementar"),
            ),
            // Sem etapa nenhuma: numa etapa à parte, no fim.
            ("5", "Corrigir o teste que falhou", "pending", None),
            // "10" vem depois de "5", e a etapa 3 depois da 2, mesmo criada por último.
            ("10", "Etapa 3 · Revisar", "pending", Some("Validar")),
        ];
        for (id, titulo, estado, etapa) in tarefas {
            fs::write(
                pasta.join(format!("{id}.json")),
                tarefa(id, titulo, estado, etapa),
            )
            .unwrap();
        }
        let mut lista = TaskList::new(&cfg.to_string_lossy(), "s");
        lista.refresh(0, false);
        let plano = lista.view().unwrap();
        let etapas: Vec<(Option<u32>, Option<&str>, Vec<&str>)> = plano
            .stages
            .iter()
            .map(|e| {
                (
                    e.number,
                    e.name.as_deref(),
                    e.tasks.iter().map(|t| t.id.as_str()).collect(),
                )
            })
            .collect();
        assert_eq!(
            etapas,
            vec![
                (Some(1), Some("Entender"), vec!["1", "3"]),
                (Some(2), Some("Implementar"), vec!["2", "4"]),
                (Some(3), Some("Validar"), vec!["10"]),
                (None, None, vec!["5"]),
            ]
        );
        // Sem o histórico, a última escrita do arquivo serve de horário para a em andamento e as concluídas.
        let andamento = &plano.stages[1].tasks[1];
        assert_eq!(andamento.status, TaskStatus::Running);
        assert!(andamento.started_at.is_some());
        assert_eq!(andamento.finished_at, None);
        let pendente = &plano.stages[3].tasks[0];
        assert_eq!((pendente.started_at, pendente.finished_at), (None, None));
    }

    #[test]
    fn a_etapa_que_o_metadata_numera_de_outro_jeito_ganha_esse_nome() {
        // Como num plano real: o título conta as etapas ("Etapa 13 · …") e o metadata, as fases do
        // documento ("Fase 14"). A fase vira o nome da etapa; repetir o número do título não.
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let pasta = cfg.join("tasks").join("s");
        fs::create_dir_all(&pasta).unwrap();
        let tarefas = [
            ("1", "Etapa 1 · Criar as worktrees", "completed", Some("Etapa 1")),
            (
                "2",
                "Etapa 2 · Fase 14: travas e avaliação da IA",
                "in_progress",
                Some("Fase 14"),
            ),
            ("3", "Etapa 3 · Bloco 2: Stripe", "pending", Some("3")),
            ("4", "Fase 4 · Lançar", "pending", Some("Fase 4")),
        ];
        for (id, titulo, estado, etapa) in tarefas {
            fs::write(
                pasta.join(format!("{id}.json")),
                tarefa(id, titulo, estado, etapa),
            )
            .unwrap();
        }
        let mut lista = TaskList::new(&cfg.to_string_lossy(), "s");
        lista.refresh(0, false);
        let plano = lista.view().unwrap();
        let etapas: Vec<(Option<u32>, Option<&str>, &str)> = plano
            .stages
            .iter()
            .map(|e| (e.number, e.name.as_deref(), e.tasks[0].title.as_str()))
            .collect();
        assert_eq!(
            etapas,
            vec![
                (Some(1), None, "Criar as worktrees"),
                (Some(2), Some("Fase 14"), "Fase 14: travas e avaliação da IA"),
                (Some(3), None, "Bloco 2: Stripe"),
                (Some(4), None, "Lançar"),
            ]
        );
    }

    #[test]
    fn as_linhas_novas_do_historico_mudam_os_horarios() {
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let pasta = cfg.join("tasks").join("s");
        fs::create_dir_all(&pasta).unwrap();
        fs::write(
            pasta.join("1.json"),
            tarefa("1", "Etapa 1 · Ler", "in_progress", Some("Entender")),
        )
        .unwrap();
        let historico = dir.path().join("s.jsonl");
        fs::write(
            &historico,
            criada("1", "Etapa 1 · Ler", "2026-12-10T10:00:00Z"),
        )
        .unwrap();

        let mut lista = TaskList::new(&cfg.to_string_lossy(), "s");
        lista.refresh(0, false);
        lista.read_history(&historico, fs::metadata(&historico).unwrap().len());
        lista.apply_history_line(&mudou(
            "1",
            "pending",
            "in_progress",
            "2026-12-10T10:01:00Z",
        ));
        // A linha de um subagente não mexe na lista da sessão.
        let mut de_subagente: Value = serde_json::from_str(&mudou(
            "1",
            "in_progress",
            "completed",
            "2026-12-10T10:09:00Z",
        ))
        .unwrap();
        de_subagente["isSidechain"] = json!(true);
        lista.apply_history_line(&de_subagente.to_string());
        let t = lista.view().unwrap().stages[0].tasks[0].clone();
        assert_eq!(t.created_at, Some(ms("2026-12-10T10:00:00Z")));
        assert_eq!(t.started_at, Some(ms("2026-12-10T10:01:00Z")));

        // Concluída e reaberta: o começo continua o da primeira vez, e o fim some.
        fs::write(
            pasta.join("1.json"),
            tarefa("1", "Etapa 1 · Ler", "completed", Some("Entender")),
        )
        .unwrap();
        lista.apply_history_line(&mudou(
            "1",
            "in_progress",
            "completed",
            "2026-12-10T10:05:00Z",
        ));
        lista.refresh(1000, false);
        let t = lista.view().unwrap().stages[0].tasks[0].clone();
        assert_eq!(
            (t.status, t.finished_at),
            (TaskStatus::Done, Some(ms("2026-12-10T10:05:00Z")))
        );
        fs::write(
            pasta.join("1.json"),
            tarefa("1", "Etapa 1 · Ler", "in_progress", Some("Entender")),
        )
        .unwrap();
        lista.apply_history_line(&mudou(
            "1",
            "completed",
            "in_progress",
            "2026-12-10T10:07:00Z",
        ));
        lista.refresh(2000, false);
        let t = lista.view().unwrap().stages[0].tasks[0].clone();
        assert_eq!(t.status, TaskStatus::Running);
        assert_eq!(
            (t.started_at, t.finished_at),
            (Some(ms("2026-12-10T10:01:00Z")), None)
        );

        // A tarefa apagada some da pasta, e do plano; sem tarefa nenhuma, não há plano.
        fs::remove_file(pasta.join("1.json")).unwrap();
        lista.refresh(3000, false);
        assert_eq!(lista.view(), None);
    }

    #[test]
    fn arquivo_pela_metade_mantem_o_que_se_leu_antes() {
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let pasta = cfg.join("tasks").join("s");
        fs::create_dir_all(&pasta).unwrap();
        fs::write(pasta.join("1.json"), tarefa("1", "Ler", "pending", None)).unwrap();
        let mut lista = TaskList::new(&cfg.to_string_lossy(), "s");
        lista.refresh(0, false);
        fs::write(pasta.join("1.json"), r#"{"id":"1","subj"#).unwrap();
        lista.refresh(1000, false);
        let plano = lista.view().unwrap();
        assert_eq!(plano.stages[0].tasks[0].title, "Ler");
    }

    fn settings(cfg: &Path) -> Settings {
        Settings {
            config_dirs: vec![cfg.to_path_buf()],
            accounts: vec![Account {
                dir: cfg.to_string_lossy().into_owned(),
                name: "Trabalho".into(),
                command: None,
            }],
            retention_ms: 24 * 3_600_000,
        }
    }

    #[test]
    fn a_sessao_traz_o_plano_e_acompanha_as_mudancas() {
        let now = ms("2026-12-10T18:00:00Z");
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let historico = teste_real(&cfg, "s1");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::write(
            cfg.join("sessions").join("7.json"),
            json!({ "pid": 7, "sessionId": "s1", "cwd": "D:\\app", "status": "busy" }).to_string(),
        )
        .unwrap();
        let mut monitor =
            Monitor::with_clock(settings(&cfg), Box::new(move || now), Box::new(|_| true));
        let snap = monitor
            .tick()
            .expect("o primeiro tick sempre traz um retrato");
        let plano = snap.sessions[0].plan.as_ref().expect("a sessão tem plano");
        assert_eq!(plano.stages.len(), 4);
        assert_eq!(
            plano.stages[2].tasks[0].started_at,
            Some(ms("2026-12-10T17:55:51.000Z"))
        );

        // Uma tarefa nova, em andamento: o arquivo muda e a linha chega pelo fim do histórico.
        let pasta = cfg.join("tasks").join("s1");
        fs::write(
            pasta.join("5.json"),
            tarefa(
                "5",
                "Etapa 4 · Revisar o README",
                "in_progress",
                Some("Documentar"),
            ),
        )
        .unwrap();
        append(
            &historico,
            [
                criada("5", "Etapa 4 · Revisar o README", "2026-12-10T17:58:00Z"),
                mudou("5", "pending", "in_progress", "2026-12-10T17:58:30Z"),
            ]
            .concat()
            .as_bytes(),
        );
        let snap = monitor.tick().expect("a lista mudou");
        let etapa = &snap.sessions[0].plan.as_ref().unwrap().stages[3];
        let ids: Vec<&str> = etapa.tasks.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["4", "5"]);
        assert_eq!(etapa.tasks[1].status, TaskStatus::Running);
        assert_eq!(etapa.tasks[1].created_at, Some(ms("2026-12-10T17:58:00Z")));
        assert_eq!(etapa.tasks[1].started_at, Some(ms("2026-12-10T17:58:30Z")));
        assert_eq!(snap.sessions[0].status, SessionStatus::Running);
    }

    #[test]
    fn a_lista_que_aparece_depois_pega_os_horarios_das_linhas_ja_lidas() {
        let now = ms("2026-12-10T18:00:00Z");
        let dir = tempfile::tempdir().unwrap();
        let cfg = dir.path().join(".claude");
        let project = cfg.join("projects").join("D--app");
        fs::create_dir_all(cfg.join("sessions")).unwrap();
        fs::create_dir_all(&project).unwrap();
        fs::write(
            cfg.join("sessions").join("7.json"),
            json!({ "pid": 7, "sessionId": "s", "cwd": "D:\\app", "status": "busy" }).to_string(),
        )
        .unwrap();
        let historico = project.join("s.jsonl");
        fs::write(
            &historico,
            line(json!({ "type": "ai-title", "aiTitle": "Tema" })),
        )
        .unwrap();
        let mut monitor =
            Monitor::with_clock(settings(&cfg), Box::new(move || now), Box::new(|_| true));
        let snap = monitor.tick().unwrap();
        assert_eq!(snap.sessions[0].plan, None);

        // O Claude cria a lista: as linhas chegam pelo fim do histórico antes de a pasta ser vista.
        append(
            &historico,
            criada("1", "Etapa 1 · Ler", "2026-12-10T17:59:00Z").as_bytes(),
        );
        monitor.tick();
        let pasta = cfg.join("tasks").join("s");
        fs::create_dir_all(&pasta).unwrap();
        fs::write(
            pasta.join("1.json"),
            tarefa("1", "Etapa 1 · Ler", "pending", Some("Entender")),
        )
        .unwrap();
        let snap = monitor.tick().expect("a lista apareceu");
        let t = &snap.sessions[0].plan.as_ref().unwrap().stages[0].tasks[0];
        assert_eq!(t.created_at, Some(ms("2026-12-10T17:59:00Z")));
    }

    #[test]
    fn descreve_as_ferramentas_de_tarefa() {
        assert_eq!(
            describe_tool(
                "TaskCreate",
                &object(json!({ "subject": "Etapa 1 · Ler", "description": "x" }))
            ),
            "Tarefa nova: Etapa 1 · Ler"
        );
        assert_eq!(
            describe_tool(
                "TaskUpdate",
                &object(json!({ "taskId": "1", "status": "completed" }))
            ),
            "Atualizando a lista de tarefas"
        );
        assert_eq!(
            describe_tool("TaskList", &object(json!({}))),
            "Lendo a lista de tarefas"
        );
    }

    #[test]
    fn o_plano_sai_no_formato_do_model_ts() {
        let plano = PlanView {
            stages: vec![StageView {
                number: Some(1),
                name: Some("Entender".into()),
                tasks: vec![TaskView {
                    id: "1".into(),
                    title: "Ler".into(),
                    description: None,
                    active_form: Some("Lendo".into()),
                    status: TaskStatus::Running,
                    created_at: Some(1),
                    started_at: Some(2),
                    finished_at: None,
                }],
            }],
            updated_at: 3,
        };
        let valor = serde_json::to_value(&plano).unwrap();
        assert_eq!(
            valor,
            json!({ "stages": [{ "number": 1, "name": "Entender", "tasks": [{ "id": "1", "title": "Ler", "activeForm": "Lendo", "status": "running", "createdAt": 1, "startedAt": 2 }] }], "updatedAt": 3 })
        );
        assert_eq!(serde_json::from_value::<PlanView>(valor).unwrap(), plano);
        assert_eq!(
            serde_json::to_value([TaskStatus::Pending, TaskStatus::Running, TaskStatus::Done])
                .unwrap(),
            json!(["pending", "running", "done"])
        );
    }
}
