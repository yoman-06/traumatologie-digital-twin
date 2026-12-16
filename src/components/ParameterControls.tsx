import { Activity, MoveHorizontal, RotateCcw, ScanLine } from 'lucide-react'
import type { SimulationPlan } from '../types/simulation'

type Props = { plan: SimulationPlan | null }

const fmt = (value: number | undefined | null, digits = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
)

export default function ParameterControls({ plan }: Props) {
  const cards = [
    { label: 'Gap osseux initial', caption: 'avant correction', value: plan?.initial_gap_mm, unit: 'mm', icon: ScanLine },
    { label: 'Gap osseux final', caption: 'objectif 0,30 mm', value: plan?.final_gap_mm, unit: 'mm', icon: Activity },
    { label: 'Chariot S7', caption: 'translation X', value: plan?.carriage_x_mm, unit: 'mm', icon: MoveHorizontal },
    { label: 'Plateforme P11', caption: 'translation X', value: plan?.platform_target_offset_mm.x_mm, unit: 'mm', icon: RotateCcw },
  ]
  return <div className="parameter-metrics">
    {cards.map(({ label, caption, value, unit, icon: Icon }) => (
      <div className="metric-control" key={label}>
        <div className="metric-title"><Icon size={20} /><span>{label}</span></div>
        <strong className="metric-value">{fmt(value)} <small>{unit}</small></strong>
        <span className="metric-caption">{plan ? caption : 'en attente du plan'}</span>
      </div>
    ))}
  </div>
}
