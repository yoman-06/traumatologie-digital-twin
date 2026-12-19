import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, Camera, CheckCircle2, ChevronUp, ClipboardList, RotateCcw, XCircle } from 'lucide-react'
import type { Decision, OrthoSessionInfo } from '../hooks/useOrthoBridge'
import type { JsonRecord, WorkflowDetails } from '../types/workflow'
import type { OrthoMode } from '../types/simulation'
import WorkflowPopover from './WorkflowPopover'
import WorkflowFields from './WorkflowFields'

type Props = {
  mode: OrthoMode
  session: OrthoSessionInfo
  workflow: WorkflowDetails
  onDecision: (decision: Decision) => void
}

type PopoverKey = 'session' | 'acquisition' | 'plan' | null

const SESSION_FIELDS = [
  'event_type', 'event', 'session_id', 'session_status', 'acquisition_status',
  'start_timestamp', 'stream_status', 'total_frames_received', 'completion_status', 'end_timestamp',
]
const ACQUISITION_FIELDS = [
  'event_type', 'event', 'session_id', 'stream_id', 'acquisition_status', 'stream_status',
  'started_at', 'frames_received', 'fps', 'quality_status',
  'error_type', 'error_message', 'error_timestamp', 'error_status', 'resumed_at',
]
const PLAN_FIELDS = [
  'event', 'session_id', 'plan_id', 'plan_status',
  'current_position', 'target_position', 'proposed_movement',
  'mode', 'source', 'source_label', 'pair_id', 'action', 'admissible', 'reason',
  'random_fracture', 'fracture_seed', 'carriage_x_mm', 'carriage_initial_x_mm',
  'carriage_delta_x_mm', 'gap_initial_mm', 'gap_target_mm',
  'platform_initial_pose_mm_deg', 'class_name', 'servo_horn_delta_deg',
  'servo_horn_initial_deg', 'servo_deltas',
]
const VALIDATION_FIELDS = ['event', 'session_id', 'final_status', 'results', 'failed_axes', 'timestamp']

const pickFields = (data: JsonRecord | null, keys: string[]): JsonRecord | null => {
  if (!data) return null
  const result: JsonRecord = {}
  for (const key of keys) {
    if (data[key] !== undefined) result[key] = data[key]
  }
  return Object.keys(result).length > 0 ? result : null
}

const toneOf = (value: string) => {
  const normalized = value.toUpperCase()
  if (['COMPLETED', 'SUCCESS', 'OK', 'ALIGNED', 'ACTIVE', 'RESUMED'].includes(normalized)) return 'is-ok'
  if (['ERROR', 'FAILED', 'REJECTED', 'CANCELLED'].includes(normalized)) return 'is-error'
  if (['PENDING', 'WAIT_DECISION', 'PLAN_PENDING', 'NOT_STARTED', 'INITIALIZED', 'VISION', 'DEMO_VISION'].includes(normalized)) return 'is-pending'
  if (['STARTED', 'VALIDATED', 'EXECUTING', 'RUNNING'].includes(normalized)) return 'is-active'
  return 'is-neutral'
}

const display = (value: string) => value || '—'

export default function WorkflowFooter({ mode, session, workflow, onDecision }: Props) {
  const [open, setOpen] = useState<PopoverKey>(null)
  const footerRef = useRef<HTMLElement | null>(null)
  const closePopover = useCallback(() => setOpen(null), [])
  const toggle = (key: Exclude<PopoverKey, null>) => setOpen((current) => (current === key ? null : key))

  // Fermeture au clic en dehors du footer et avec Échap, sans assombrir la scène.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && footerRef.current && !footerRef.current.contains(target)) setOpen(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const planSource: JsonRecord | null = workflow.plan
    ? { ...workflow.plan, ...(session.sessionId ? { session_id: session.sessionId } : {}) }
    : null
  const sessionData = pickFields(workflow.session, SESSION_FIELDS)
  const acquisitionData = pickFields(workflow.acquisition, ACQUISITION_FIELDS)
  const planData = pickFields(planSource, PLAN_FIELDS)
  const validationData = pickFields(workflow.validation, VALIDATION_FIELDS)
  const sessionValue = display(workflow.sessionStatus)
  const acquisitionValue = display(workflow.acquisitionStatus)
  const planValue = display(workflow.planStatus)
  const planIsReal = workflow.plan?.mode === 'real' || workflow.plan?.source === 'REAL'
  const planIsRandom = workflow.plan?.random_fracture === true
  const canDecide = mode === 'simulation' && session.state === 'WAIT_DECISION'

  const decide = (decision: Decision) => {
    onDecision(decision)
    setOpen(null)
  }

  return <footer className="workflow-footer" aria-label="Statuts des workflows" ref={footerRef}>
    <div className="workflow-footer-bar" role="group" aria-label="Statuts, plan et décision">
      <div className="workflow-footer-item-wrap">
        <button
          type="button"
          className={`workflow-footer-item ${toneOf(sessionValue)} ${open === 'session' ? 'is-open' : ''}`}
          onClick={() => toggle('session')}
          aria-haspopup="dialog"
          aria-expanded={open === 'session'}
          title="Voir les champs session_status reçus des workflows Hafsa"
        >
          <span className="workflow-footer-icon"><Activity size={18} /></span>
          <span className="workflow-footer-copy"><small>SESSION STATUS</small><strong>{sessionValue}</strong></span>
          <ChevronUp size={14} />
        </button>
        {open === 'session' && <WorkflowPopover
          title="Session status"
          subtitle="Champs WF1 · valeurs reçues des workflows Hafsa"
          data={sessionData}
          onClose={closePopover}
          emptyMessage="Aucune donnée de session reçue des workflows Hafsa pour le moment."
        />}
      </div>

      <div className="workflow-footer-item-wrap">
        <button
          type="button"
          className={`workflow-footer-item ${toneOf(acquisitionValue)} ${open === 'acquisition' ? 'is-open' : ''}`}
          onClick={() => toggle('acquisition')}
          aria-haspopup="dialog"
          aria-expanded={open === 'acquisition'}
          title="Voir les champs acquisition_status reçus des workflows Hafsa"
        >
          <span className="workflow-footer-icon"><Camera size={18} /></span>
          <span className="workflow-footer-copy"><small>ACQUISITION STATUS</small><strong>{acquisitionValue}</strong></span>
          <ChevronUp size={14} />
        </button>
        {open === 'acquisition' && <WorkflowPopover
          title="Acquisition status"
          subtitle="Champs WF1 · valeurs reçues des workflows Hafsa"
          data={acquisitionData}
          onClose={closePopover}
          emptyMessage="Aucune donnée d’acquisition reçue des workflows Hafsa pour le moment."
        />}
      </div>

      <div className="workflow-footer-item-wrap workflow-footer-item-wrap-plan">
        <button
          type="button"
          className={`workflow-footer-item workflow-footer-plan ${toneOf(planValue)} ${open === 'plan' ? 'is-open' : ''}`}
          onClick={() => toggle('plan')}
          aria-haspopup="dialog"
          aria-expanded={open === 'plan'}
          title="Voir le plan de réalignement"
        >
          <span className="workflow-footer-icon"><ClipboardList size={18} /></span>
          <span className="workflow-footer-copy"><small>PLAN DE RÉALIGNEMENT</small><strong>{planValue}</strong></span>
          <ChevronUp size={14} />
        </button>
        {open === 'plan' && <WorkflowPopover
          title="Plan de réalignement"
          subtitle={planIsReal
            ? 'Champs WF2 · plan_status · mesure réelle'
            : planIsRandom
              ? 'Champs WF2 · plan_status · fracture aléatoire'
              : 'Champs WF2 · plan_status'}
          data={planData}
          onClose={closePopover}
          actions={planData ? <div className="workflow-decision">
            <span className="workflow-decision-label">DÉCISION HUMAINE</span>
            <div className="workflow-decision-buttons">
              <button type="button" className="action-button action-primary" disabled={!canDecide} onClick={() => decide('VALIDER')}><CheckCircle2 size={14} />Valider</button>
              <button type="button" className="action-button" disabled={!canDecide} onClick={() => decide('REJETER')}><XCircle size={14} />Rejeter</button>
              <button type="button" className="action-button" disabled={!canDecide} onClick={() => decide('ANNULER')}><RotateCcw size={14} />Annuler</button>
            </div>
            {!canDecide && <span className="workflow-decision-note">Aucune validation n’est actuellement attendue.</span>}
          </div> : undefined}
        >
          {validationData && <div className="workflow-validation-block">
            <h3>Validation finale · WF3</h3>
            <WorkflowFields data={validationData} />
          </div>}
        </WorkflowPopover>}
      </div>
    </div>
  </footer>
}
