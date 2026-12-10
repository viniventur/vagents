O plano de cada sessão: as etapas, as tarefas feitas e as que faltam, no card, no painel e na lista.

**O que mudou desde a 0.4.0**

- **O plano de cada sessão:** quando o Claude divide o trabalho em tarefas, o card mostra a etapa em que a sessão está, quantas tarefas já foram feitas, uma barra com um quadradinho por tarefa, separada por etapa, e o que ela está fazendo agora. Parada ou encerrada, a sessão diz quantas tarefas ficaram por fazer. O clique na barra abre o painel já no plano, com cada etapa, as tarefas e os horários. A lista ganha a coluna **Progresso**, e o plano vai junto no "Salvar como" e na impressão.
- **Do seu jeito:** nos Ajustes, "Mostrar o plano" liga e desliga o plano, e "No mapa" escolhe entre o card **resumido**, com a barra, e o **completo**, com cada etapa, as tarefas e os horários dentro do card, como no painel.
- **Para ligar:** nos modelos novos, as ferramentas de tarefas do Claude Code vêm desligadas. Acrescente `"env": { "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1" }` ao `settings.json` de cada conta e, para as tarefas virem em etapas, o pedido das etapas ao `CLAUDE.md` global. Os dois passos estão no README, em "O plano de cada sessão".
- **O passo atual** diz "Tarefa nova: …" e "Atualizando a lista de tarefas", no lugar dos nomes internos das ferramentas.
- **Os Ajustes por cima do painel:** com o painel de uma sessão aberto, os Ajustes abriam embaixo dele.

**Instalar:** baixe o `vAgents_0.5.0_x64-setup.exe` abaixo e abra. Ele instala só para você, sem pedir administrador. Se uma versão anterior já estiver instalada, instale por cima: os seus grupos, nomes, cores e preferências ficam. O instalador ainda não tem assinatura de código: se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.

**Precisa de:** Windows 10 ou 11 (64 bits) e o Claude Code 2.1 ou mais novo (testado no 2.1.341).
