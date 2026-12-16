import { Activity, ArrowDownRight, Ruler, ScanLine } from 'lucide-react'
import type { OrthoMode, SimulationPlan } from '../types/simulation'
import type { WorkflowDetails } from '../types/workflow'
import type { OrthoSessionInfo } from '../hooks/useOrthoBridge'

type Props = { plan: SimulationPlan | null; mode: OrthoMode; session: OrthoSessionInfo; workflow: WorkflowDetails }

const fmt = (value: number | undefined | null, digits = 1) => (
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
)
const signed = (value: number | undefined | null, digits = 1) => (
  typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(digits)}` : '—'
)

export default function ResultsPanel({ plan, mode, session, workflow }: Props) {
  if (mode === 'demo') {
    return <div className="panel-detail"><div className="panel-heading"><Activity size={19} /><h2>Résultats</h2><span className="demo-data-label">VISION</span></div>
      <div className="results-grid"><div className="simulation-status"><span className="status-indicator" />Mode démo vision · les résultats d’alignement sont disponibles en mode Simulation.</div></div>
    </div>
  }
  const entries = [
    { label: 'Gap initial', value: plan ? `${fmt(plan.initial_gap_mm, 2)} mm` : '—', icon: ScanLine },
    { label: 'Gap final', value: plan ? `${fmt(plan.final_gap_mm, 2)} mm` : '—', icon: Activity },
    { label: 'Chariot S7', value: plan ? `${signed(plan.carriage_x_mm, 2)} mm` : '—', icon: ArrowDownRight },
    { label: 'Plateforme P11', value: plan ? `${signed(plan.platform_target_offset_mm.x_mm, 2)} mm` : '—', icon: Ruler },
  ]
  const status = !plan
    ? 'Plan M4 en attente'
    : workflow.planStatus === 'COMPLETED'
      ? `Alignement simulé terminé · M3T/M4 · gap cible ${fmt(plan.final_gap_mm, 2)} mm`
      : workflow.planStatus === 'REJECTED'
        ? 'Plan M4 rejeté'
        : workflow.planStatus === 'CANCELLED'
          ? 'Plan M4 annulé'
          : workflow.planStatus === 'VALIDATED' || workflow.planStatus === 'EXECUTING'
            ? 'Plan M4 validé · exécution en cours'
            : session.state === 'WAIT_DECISION' || workflow.planStatus === 'PENDING'
              ? 'Plan M4 en attente de validation humaine'
              : 'Plan M4 prêt · validation requise'
  return <div className="panel-detail"><div className="panel-heading"><Activity size={19} /><h2>Résultats</h2><span className="demo-data-label">RÉSULTATS M4</span></div>
    <div className="results-grid">{entries.map(({ label, value, icon: Icon }) => <div className="result-item" key={label}><Icon size={18} /><span>{label}</span><strong>{value}</strong></div>)}<div className="simulation-status"><span className="status-indicator" />{status}</div></div>
  </div>
}
