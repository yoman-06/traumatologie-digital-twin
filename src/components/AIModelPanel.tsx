import { BrainCircuit, Crosshair, ScanLine, Sparkles } from 'lucide-react'
import type { OrthoMode, SimulationPlan } from '../types/simulation'

type Props = { plan: SimulationPlan | null; mode: OrthoMode }

const fmt = (value: number | undefined | null, digits = 1) => (
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
)
const signed = (value: number | undefined | null, digits = 1) => (
  typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(digits)}` : '—'
)

export default function AIModelPanel({ plan, mode }: Props) {
  const simulation = mode === 'simulation'
  const modelName = simulation ? 'M3T / M4 · Mounir' : 'YOLO26s-seg'
  const tag = simulation ? (plan ? 'PLAN SIMULÉ' : 'IA PRÊTE') : 'VISION CAMÉRA'
  const segmentation = simulation
    ? (plan ? `Classe ${plan.class_name}` : 'Analyse prête')
    : 'Caméra et masques en direct'
  const detection = simulation
    ? (plan ? (plan.admissible ? 'Plan admissible' : 'Plan à vérifier') : 'En attente de la session')
    : 'Segmentation des 3 classes'
  const note = simulation
    ? (plan
      ? `Plan M4 : gap ${fmt(plan.initial_gap_mm, 2)} → ${fmt(plan.final_gap_mm, 2)} mm · chariot ${signed(plan.carriage_x_mm)} mm · plateforme ${signed(plan.platform_target_offset_mm.x_mm)} mm · servos 6 axes ${plan.servo_horn_delta_deg.map((v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`).join(' / ')}`
      : 'Le moteur M3T/M4 prépare le plan de la maquette.')
    : 'Le modèle YOLO segmente la caméra en temps réel. Les classes attendues sont transversale, oblique_30 et chevron. Le plan 3D est disponible en mode Simulation.'
  return <div className="panel-detail"><div className="panel-heading"><BrainCircuit size={19} /><h2>Modèle IA</h2><span className="demo-data-label">{tag}</span></div>
    <div className="ai-overview">
      <div className="ai-model-name"><span className="ai-icon"><Sparkles size={20} /></span><span><small>MODÈLE</small><strong>{modelName}</strong></span><em>{simulation ? (plan ? 'Plan prêt' : 'Prêt') : 'Actif'}</em></div>
      <div className="ai-placeholder"><ScanLine size={20} /><span><strong>Segmentation</strong><small>{segmentation}</small></span></div>
      <div className="ai-placeholder"><Crosshair size={20} /><span><strong>Détection osseuse</strong><small>{detection}</small></span></div>
      <div className="ai-note">{note}</div>
    </div>
  </div>
}
