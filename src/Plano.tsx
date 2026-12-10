import { useContext, type Ref } from 'react'
import type { PlanView, SessionView } from '../shared/model.ts'
import { NowContext } from './hooks.ts'
import { agoraDoPlano, resumirPlano, textoDasFeitas } from './lib/plano.ts'
import { BarraDoPlano, EtapasDoPlano, cls } from './nodes.tsx'
import { relTime } from './text.ts'

/**
 * O plano da sessão no painel (e no documento do "Salvar como"): a barra, o que está em andamento e cada
 * etapa com as tarefas, com os horários. A ref é para o painel rolar até aqui quando você clica na barra do
 * card; `agora` é a hora do documento (sem ele, a do relógio da tela).
 */
export function PlanoDoPainel({
  sessao: s,
  plano,
  agora: agoraFixo,
  ref,
}: {
  sessao: SessionView
  plano: PlanView
  agora?: number
  ref?: Ref<HTMLElement>
}) {
  const relogio = useContext(NowContext)
  const now = agoraFixo ?? relogio
  const r = resumirPlano(plano)
  const agora = agoraDoPlano(r, s)
  return (
    <section ref={ref} className={cls('detalhes-secao plano-painel', `is-${s.status}`)} aria-label="Plano">
      <div className="plano-painel-cabeca">
        <h6>Plano</h6>
        <span>
          {textoDasFeitas(r)} {r.total === 1 ? 'tarefa' : 'tarefas'} · {relTime(plano.updatedAt, now)}
        </span>
      </div>
      <BarraDoPlano resumo={r} className="plano-barra-grande" />
      <p className={cls('plano-painel-agora', `is-${agora.tipo}`)}>{agora.texto}</p>
      <EtapasDoPlano resumo={r} agora={now} />
    </section>
  )
}
