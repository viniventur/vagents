// A ponte com a casca (src-tauri/src/lib.rs): os comandos e os eventos do app.

import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { Snapshot } from '../../shared/model.ts'
import type { Organizacao } from './organizacao.ts'
import type { Decisao, Pergunta } from './pergunta.ts'

export type Tema = 'sistema' | 'claro' | 'escuro'

/** esperando: a sessão espera por você · terminou: ela terminou o que estava fazendo. */
export type TipoDeAviso = 'esperando' | 'terminou'

/** Onde fica o popup da pergunta: a ilha no topo ou o cartão no canto de baixo. */
export type PosicaoDaPergunta = 'topo' | 'canto'

/** Como está o hook do Claude Code numa conta (src-tauri/src/hook.rs). */
export interface HookNaConta {
  conta: string
  pasta: string
  instalado: boolean
  erro?: string
}

export interface Preferencias {
  tema: Tema
  /** O popup no canto da tela quando uma sessão começa a esperar por você. */
  avisar: boolean
  /** O toque curto junto com esse popup. */
  som: boolean
  /** Qual toque: um dos sintetizados (lib/toque.ts) ou "proprio", o arquivo que você enviou. */
  toque: string
  /** O nome do arquivo enviado para esse aviso. */
  arquivoDoToque?: string
  /** O mesmo popup quando uma sessão termina o que estava fazendo, e o toque dele. */
  avisarTerminou: boolean
  somTerminou: boolean
  toqueTerminou: string
  arquivoDoToqueTerminou?: string
  /** Consultar as versões no GitHub para avisar de uma nova (lib/versao.ts). */
  procurarVersao: boolean
  /** Responder às perguntas e permissões do Claude Code pelo popup (o hook no settings.json de cada conta). */
  responder: boolean
  posicaoDaPergunta: PosicaoDaPergunta
  iniciarComWindows: boolean
}

/** Uma conta do Claude Code: a pasta de configuração, o nome que a tela mostra e o comando que a abre. */
export interface Conta {
  dir: string
  name: string
  command?: string
}

/** A página está dentro do app (e não num navegador comum)? */
export function dentroDoApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export const api = {
  /** null enquanto o primeiro ciclo de leitura não termina. */
  retrato: () => invoke<Snapshot | null>('retrato'),
  aoMudarRetrato: (f: (s: Snapshot) => void): Promise<UnlistenFn> => listen<Snapshot>('retrato', (e) => f(e.payload)),
  lerOrganizacao: () => invoke<unknown>('ler_organizacao'),
  gravarOrganizacao: (organizacao: Organizacao) => invoke<void>('gravar_organizacao', { organizacao }),
  lerPreferencias: () => invoke<Preferencias>('ler_preferencias'),
  definirPreferencias: (preferencias: Preferencias) => invoke<Preferencias>('definir_preferencias', { preferencias }),
  aoMudarPreferencias: (f: (p: Preferencias) => void): Promise<UnlistenFn> =>
    listen<Preferencias>('preferencias', (e) => f(e.payload)),
  janelaPronta: () => invoke<void>('janela_pronta'),
  /** As contas que o app achou, com o nome e o comando de cada uma. */
  lerContas: () => invoke<Conta[]>('ler_contas'),
  /** Grava o nome e o comando de cada conta; a leitura recomeça com eles. */
  salvarContas: (contas: Conta[]) => invoke<void>('salvar_contas', { contas }),
  /** Um link externo, no navegador padrão (a janela do app nunca sai dele). */
  abrirLink: (url: string) => invoke<void>('abrir_link', { url }),
  /** O "Testar" de cada aviso nos Ajustes. */
  testarAviso: (tipo: TipoDeAviso) => invoke<void>('testar_aviso', { tipo }),
  /** A prévia de um toque ("proprio" é o arquivo enviado para esse aviso). */
  ouvirToque: (tipo: TipoDeAviso, toque: string) => invoke<void>('ouvir_toque', { tipo, toque }),
  /** Um arquivo de som (já em WAV, lib/toque.ts) vira o toque do aviso. */
  enviarToque: (tipo: TipoDeAviso, nome: string, wav: Uint8Array) =>
    invoke<Preferencias>('enviar_toque', { tipo, nome, wav: Array.from(wav) }),
  /** Do popup de aviso: fecha ele. */
  fecharAviso: () => invoke<void>('fechar_aviso'),
  /** Do popup de aviso: fecha ele e abre a janela principal na sessão. */
  abrirSessao: (chave: string) => invoke<void>('abrir_sessao', { chave }),
  /** A sessão que um aviso pediu para abrir (a janela pode ter nascido agora, depois do clique). */
  sessaoPendente: () => invoke<string | null>('sessao_pendente'),
  aoFocarSessao: (f: (chave: string) => void): Promise<UnlistenFn> => listen<string>('focar-sessao', (e) => f(e.payload)),
  /** Da janela da pergunta: abre a janela principal na sessão, sem fechar a pergunta. */
  mostrarSessao: (chave: string) => invoke<void>('mostrar_sessao', { chave }),
  /** Para o popup de aviso: a mesma sessão virou uma pergunta na janela de responder. */
  aoFecharAviso: (f: (chave: string) => void): Promise<UnlistenFn> => listen<string>('fechar-aviso', (e) => f(e.payload)),
  /** As perguntas do Claude Code esperando você (a janela da pergunta pede ao abrir). */
  perguntas: () => invoke<Pergunta[]>('perguntas'),
  aoMudarPerguntas: (f: (lista: Pergunta[]) => void): Promise<UnlistenFn> =>
    listen<Pergunta[]>('perguntas', (e) => f(e.payload)),
  /** A sua resposta (null: deixa a pergunta com o terminal). */
  responderPergunta: (id: number, decisao: Decisao | null) => invoke<void>('responder_pergunta', { id, decisao }),
  /** A janela da pergunta do tamanho do cartão. */
  ajustarPergunta: (largura: number, altura: number) => invoke<void>('ajustar_pergunta', { largura, altura }),
  /** O "Testar" do responder pelo popup, nos Ajustes. */
  testarPergunta: () => invoke<void>('testar_pergunta'),
  /** Como está o hook em cada conta do Claude Code. */
  estadoDoHook: () => invoke<HookNaConta[]>('estado_do_hook'),
  /** A janela de salvar do Windows. Devolve o nome do arquivo escolhido (null: você cancelou). */
  escolherDestino: (nome: string, formato: 'png' | 'pdf' | 'md' | 'json') => invoke<string | null>('escolher_destino', { nome, formato }),
  /** Grava no arquivo escolhido (vai como corpo cru, sem virar JSON). Devolve o caminho. */
  gravarDestino: (bytes: Uint8Array) => invoke<string>('gravar_destino', bytes),
  /** O PDF da página como ela sai na impressão, no arquivo escolhido. Devolve o caminho. */
  gravarPdf: () => invoke<string>('gravar_pdf'),
  /** O Explorador com o último arquivo salvo selecionado. */
  mostrarSalvo: () => invoke<void>('mostrar_salvo'),
}
