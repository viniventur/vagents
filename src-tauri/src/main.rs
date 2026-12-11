// Sem a janela de console no Windows na versão instalada (no desenvolvimento ela mostra os logs).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // O hook do Claude Code (src/hook.rs) roda `vagents.exe --responder`: leva o pedido ao app aberto e
    // devolve a sua resposta, sem abrir o Tauri.
    if std::env::args().nth(1).as_deref() == Some(vagents_lib::ARGUMENTO_DO_HOOK) {
        vagents_lib::responder_ao_hook();
        return;
    }
    vagents_lib::run()
}
