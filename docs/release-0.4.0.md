O subagente parado não fica mais "rodando", e os Workflows aparecem na árvore.

**O que mudou desde a 0.3.2**

- **O subagente parado não fica mais "rodando":** um subagente parado no meio (pelo Esc, ou pelo agente que o lançou) continuava como rodando, com o "Pensando…", enquanto a sessão trabalhava, por horas. Agora ele aparece como **Interrompido**.
- **Os Workflows aparecem:** os agentes de um Workflow (a ferramenta que orquestra vários subagentes por um script) ficavam de fora da árvore. Agora cada run é um cartão ligado ao agente principal, com o título do script e o agente que roda agora. Os agentes saem dele, cada um com a fase ("Planejar", "Implementar", "Revisar") no lugar do tipo, e contam como concluídos quando o Workflow registra o resultado deles.
- **O último passo de um subagente** diz "Entregando o resultado", no lugar do nome interno da ferramenta.

**Instalar:** baixe o `vAgents_0.4.0_x64-setup.exe` abaixo e abra. Ele instala só para você, sem pedir administrador. Se uma versão anterior já estiver instalada, instale por cima: os seus grupos, nomes, cores e preferências ficam. O instalador ainda não tem assinatura de código: se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.

**Precisa de:** Windows 10 ou 11 (64 bits) e o Claude Code 2.1 ou mais novo (testado no 2.1.334).
