Responda o Claude Code por um popup, sem ir ao terminal: as perguntas, as permissões e o plano.

**O que mudou desde a 0.6.0**

- **Responder pelo popup:** com a opção ligada nos Ajustes, o que o Claude Code pergunta abre num popup: as perguntas (uma opção ou várias, ou a resposta escrita), as permissões (o comando ou a edição; permitir, sempre permitir ou negar dizendo o que fazer) e o plano pronto (aprovar, aprovar aceitando as edições ou continuar planejando). As teclas 1 a 9 escolhem, como no terminal; Esc recolhe numa pílula.
- **Os desenhos das opções:** quando o Claude desenha as opções (um esboço de cada tela, um trecho de código), o popup mostra o desenho de cada uma ao lado, como o terminal.
- **Na ilha do topo ou no canto:** você escolhe nos Ajustes. Ele não rouba o foco, e o aviso de "esperando você" daquela sessão não vem junto.
- **O terminal continua valendo:** a pergunta aparece nos dois, e a primeira resposta conta. Respondida no terminal, ou com a sessão fechada, o popup some sozinho.
- **Como funciona:** ligar a opção põe um hook `PermissionRequest` no `settings.json` de cada conta do Claude Code, com uma cópia do arquivo de antes (`settings.json.antes-do-vagents`); desligar o tira, sem mexer no resto. O hook só fala com o vAgents desta máquina, em `127.0.0.1`. Vem desligado.
- **O card arrasta de qualquer lugar:** antes, só o cabeçalho arrastava, e o card com as etapas ou com muitos agentes parecia preso.

**Instalar:** baixe o `vAgents_0.7.0_x64-setup.exe` abaixo e abra. Ele instala só para você, sem pedir administrador. Se uma versão anterior já estiver instalada, instale por cima: os seus grupos, nomes, cores e preferências ficam. O instalador ainda não tem assinatura de código: se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.

**Precisa de:** Windows 10 ou 11 (64 bits) e o Claude Code 2.1 ou mais novo (testado no 2.1.345).
