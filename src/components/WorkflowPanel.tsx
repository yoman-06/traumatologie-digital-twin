import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUpRight, CheckCircle2, Circle, Dices, ExternalLink, Play, Save, Square, Workflow } from 'lucide-react'
import type { OrthoSessionInfo } from '../hooks/useOrthoBridge'
import type { OrthoMode, SimulationPlan } from '../types/simulation'
import type { JsonRecord } from '../types/workflow'
import WorkflowDetailModal from './WorkflowDetailModal'

type WorkflowDefinition = {
  id: string
  name: string
  description: string
  pageUrl: string
  webhooks: string[]
}

const workflows: WorkflowDefinition[] = [
  { id: 'WF-01', name: 'Perception Validation', description: 'Configure the webhook used for perception validation events.', pageUrl: 'https://stg-orch.abafusion.ai/automation/6b0ebbe11731f3332814ce81', webhooks: ['Webhook URL'] },
  { id: 'WF-02', name: 'Human Approval', description: 'Configure the two webhook endpoints used in the human approval workflow.', pageUrl: 'https://stg-orch.abafusion.ai/automation/6b10aad31731f3332814dc4e', webhooks: ['Webhook 1', 'Webhook 2'] },
  { id: 'WF-03', name: 'Correction Monitoring', description: 'Configure the webhook used to receive correction monitoring events.', pageUrl: 'https://stg-orch.abafusion.ai/automation/6b12be8c1731f3332814e096', webhooks: ['Webhook URL'] },
  { id: 'WF-04', name: 'Verification & Reporting', description: 'Configure the webhook used for verification and reporting.', pageUrl: 'https://stg-orch.abafusion.ai/automation/6b12ff2e1731f3332814e28b', webhooks: ['Webhook URL'] },
]

const storageKey = (workflowId: string, webhookIndex: number) => `orthoalign.fusionWebhook.${workflowId}.${webhookIndex + 1}`
function readSavedUrl(key: string) { try { return window.localStorage.getItem(key) ?? '' } catch { return '' } }
function readAllSavedUrls() {
  return Object.fromEntries(workflows.flatMap((workflow) => workflow.webhooks.map((_, index) => {
    const key = storageKey(workflow.id, index)
    return [key, readSavedUrl(key)]
  })))
}

type Props = {
  session: OrthoSessionInfo
  onStart: () => void
  onRandomFracture: () => void
  onStop: () => void
  mode: OrthoMode
  running: boolean
  plan: SimulationPlan | null
}

type RealMeasurementApi = {
  ok: boolean
  error?: string
  measurement?: {
    source?: string
    run_dir?: string
    pair_id?: string
    calibration_id?: string
    class_name?: string
    status?: string
    result_status?: string
    action?: string
    admissible?: boolean
    plan_ready?: boolean
    plan_status?: string
    reason?: string
    physical_emission_allowed?: boolean
    plan?: {
      source_label?: string
      current_position?: JsonRecord
      target_position?: JsonRecord
      proposed_movement?: JsonRecord
      servo_deltas?: JsonRecord
      servo_horn_delta_deg?: number[]
      poses_available?: boolean
      [key: string]: unknown
    }
  }
}

const fmt = (value: number | undefined | null, digits = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
)
const signed = (value: number | undefined | null, digits = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(digits)}` : '—'
)

export default function WorkflowPanel({ session, onStart, onRandomFracture, onStop, mode, running, plan }: Props) {
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null)
  const [popupBlockedWorkflowId, setPopupBlockedWorkflowId] = useState<string | null>(null)
  const [savedUrls, setSavedUrls] = useState<Record<string, string>>(readAllSavedUrls)
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>(readAllSavedUrls)
  const [feedback, setFeedback] = useState<Record<string, { message: string; error: boolean }>>({})
  const [realPreview, setRealPreview] = useState<JsonRecord | null>(null)
  const [realPreviewError, setRealPreviewError] = useState('')
  const [realPreviewLoading, setRealPreviewLoading] = useState(false)
  const selectedWorkflow = workflows.find(({ id }) => id === selectedWorkflowId)
  const blockedWorkflow = workflows.find(({ id }) => id === popupBlockedWorkflowId)

  const loadRealPreview = async () => {
    setRealPreviewLoading(true)
    setRealPreviewError('')
    try {
      const response = await fetch('http://localhost:8000/api/real/measurement')
      const body = await response.json() as RealMeasurementApi
      if (!body.ok || !body.measurement) throw new Error(body.error || 'Aucune mesure réelle disponible')
      const measurement = body.measurement
      const plan = measurement.plan ?? {}
      setRealPreview({
        source: measurement.source,
        source_label: plan.source_label,
        run: measurement.run_dir,
        pair_id: measurement.pair_id,
        calibration_id: measurement.calibration_id,
        class_name: measurement.class_name,
        status: measurement.status,
        result_status: measurement.result_status,
        action: measurement.action,
        admissible: measurement.admissible,
        plan_ready: measurement.plan_ready,
        plan_status: measurement.plan_status,
        reason: measurement.reason,
        physical_emission_allowed: measurement.physical_emission_allowed,
        poses_available: plan.poses_available,
        current_position: plan.current_position,
        target_position: plan.target_position,
        proposed_movement: plan.proposed_movement,
        servo_deltas: plan.servo_deltas,
        servo_horn_delta_deg: plan.servo_horn_delta_deg,
      })
    } catch (error) {
      setRealPreviewError(error instanceof Error ? error.message : 'Lecture de la mesure réelle impossible')
    } finally {
      setRealPreviewLoading(false)
    }
  }

  const openWorkflowPopup = (workflow: WorkflowDefinition) => {
    // Keep window.open synchronous with the user's click so popup blockers can
    // apply their normal user-gesture rules. No frame policy is altered.
    const popup = window.open(
      workflow.pageUrl,
      '_blank',
      'popup=yes,width=1200,height=800,resizable=yes,scrollbars=yes',
    )
    if (!popup) {
      setPopupBlockedWorkflowId(workflow.id)
      return
    }
    popup.opener = null
    setPopupBlockedWorkflowId(null)
  }

  const saveUrl = (event: FormEvent<HTMLFormElement>, key: string) => {
    event.preventDefault()
    const candidate = (urlInputs[key] ?? '').trim()
    try {
      const parsed = new URL(candidate)
      if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) throw new Error('invalid URL')
    } catch {
      setFeedback((current) => ({ ...current, [key]: { message: 'Enter a valid URL beginning with http:// or https://.', error: true } }))
      return
    }
    try {
      window.localStorage.setItem(key, candidate)
      setSavedUrls((current) => ({ ...current, [key]: candidate }))
      setFeedback((current) => ({ ...current, [key]: { message: 'Saved in this browser. No external connection was made.', error: false } }))
    } catch {
      setFeedback((current) => ({ ...current, [key]: { message: 'Could not save this URL in local storage.', error: true } }))
    }
  }

  return <div className="workflow-panel">
    <div className="panel-heading"><Workflow size={19} /><h3>Fusion AI Workflows</h3></div>
    <p className="workflow-intro">Open the original Fusion AI editor in a browser popup or configure its webhook URLs. Webhook settings are stored locally; no requests are made.</p>

    <div className="real-preview-row">
      <button type="button" className="action-button" onClick={loadRealPreview} disabled={realPreviewLoading}>
        {realPreviewLoading ? 'Lecture de la mesure…' : 'Aperçu mesure réelle'}
      </button>
      <span className="real-preview-note">Lecture seule du dernier run · aucune session démarrée</span>
      {realPreviewError && <span className="real-preview-error" role="alert">{realPreviewError}</span>}
    </div>

    <section className="live-session-card" aria-label="Session ROS en cours">
      <div className="live-session-top">
        <span className={`live-session-dot ${session.connected ? 'is-online' : ''}`} />
        <strong>{session.connected ? 'ROS connecté' : 'ROS déconnecté'}</strong>
        <em>{session.state}</em>
      </div>
      <div className="live-session-grid">
        <div><span>Session</span><strong>{session.sessionId || '—'}</strong></div>
        <div><span>{mode === 'simulation' ? 'Étapes' : 'Frames'}</span><strong>{mode === 'simulation' ? (plan?.steps.length ?? '—') : session.frames}</strong></div>
        <div><span>Statut</span><strong>{session.status || '—'}</strong></div>
      </div>
      {mode === 'simulation' && plan && <div className="live-session-plan">
        <span>{plan.random_fracture ? `PLAN M4 · FRACTURE ALÉATOIRE · SEED ${plan.fracture_seed ?? '—'}` : 'PLAN M4 · SIMULATION'}</span>
        <strong>Gap {fmt(plan.initial_gap_mm)} → {fmt(plan.final_gap_mm)} mm · Chariot {signed(plan.carriage_x_mm)} mm · Plateforme {signed(plan.platform_target_offset_mm.x_mm)} mm</strong>
      </div>}
      {session.lastEvent && <p className="live-session-event">Dernier événement : <strong>{session.lastEvent}</strong></p>}
      <div className="live-session-actions">
        <button className="action-button action-primary" onClick={onStart} disabled={running}><Play size={13} />{mode === 'demo' ? 'Démarrer la démo' : 'Démarrer la session'}</button>
        <button className="action-button" onClick={onStop} disabled={!running}><Square size={12} />Arrêter</button>
        {mode === 'simulation' && <button className="action-button" onClick={onRandomFracture} disabled={running} title="Créer une fracture aléatoire et calculer le plan M4"><Dices size={13} />Fracture aléatoire</button>}
      </div>
      {mode === 'simulation' && <p className="live-session-hint">La décision humaine se prend dans le popup du <strong>plan de réalignement</strong>, dans le pied de page.</p>}
    </section>

    {!selectedWorkflow ? <section className="automation-workflow-grid" aria-label="Fusion AI workflows">
      {workflows.map((workflow) => {
        const configuredCount = workflow.webhooks.filter((_, index) => Boolean(savedUrls[storageKey(workflow.id, index)])).length
        const allConfigured = configuredCount === workflow.webhooks.length
        return <article className="automation-workflow-card" key={workflow.id}>
          <button className="automation-card-open-area" type="button" aria-label={`Open ${workflow.id} ${workflow.name} in a popup`} onClick={() => openWorkflowPopup(workflow)}>
          <div className="automation-workflow-card-top">
            <span className="automation-workflow-icon"><Workflow size={18} /></span>
            <span className="automation-workflow-id">{workflow.id}</span>
          </div>
          <strong>{workflow.name}</strong>
          <div className="automation-workflow-card-footer">
            <span className={`automation-status ${allConfigured ? 'is-configured' : ''}`}>
              {allConfigured ? <CheckCircle2 size={13} /> : <Circle size={13} />}
              {allConfigured ? 'Configured' : 'Not configured'}
            </span>
            <span className="automation-webhook-count">{configuredCount}/{workflow.webhooks.length} webhooks</span>
          </div>
          </button>
          <div className="automation-card-actions">
            <button className="automation-open-button" type="button" onClick={(event) => { event.stopPropagation(); openWorkflowPopup(workflow) }}>
              Open Fusion AI <ArrowUpRight size={13} />
            </button>
            <button className="automation-config-button" type="button" onClick={(event) => { event.stopPropagation(); setSelectedWorkflowId(workflow.id) }} aria-label={`Configure webhooks for ${workflow.id}`}>
              Webhooks
            </button>
          </div>
        </article>
      })}
    </section> : <section className="automation-workflow-config" aria-labelledby="automation-config-title">
      <button className="automation-back-button" type="button" onClick={() => setSelectedWorkflowId(null)}><ArrowLeft size={15} /> All workflows</button>
      <div className="automation-config-heading"><span className="automation-workflow-id">{selectedWorkflow.id}</span><h4 id="automation-config-title">{selectedWorkflow.name}</h4><p>{selectedWorkflow.description}</p></div>
      {selectedWorkflow.webhooks.map((label, index) => {
        const key = storageKey(selectedWorkflow.id, index)
        const configured = Boolean(savedUrls[key])
        const fieldFeedback = feedback[key]
        return <form className="automation-webhook-field" key={key} onSubmit={(event) => saveUrl(event, key)}>
          <div className="automation-webhook-heading"><label htmlFor={key}>{label}</label><span className={`automation-status ${configured ? 'is-configured' : ''}`}>{configured ? <CheckCircle2 size={13} /> : <Circle size={13} />}{configured ? 'Configured' : 'Not configured'}</span></div>
          <input id={key} type="url" required value={urlInputs[key] ?? ''} onChange={(event) => {
            const value = event.target.value
            setUrlInputs((current) => ({ ...current, [key]: value }))
            setFeedback((current) => { const next = { ...current }; delete next[key]; return next })
          }} placeholder="https://…" autoComplete="url" inputMode="url" />
          <button className="action-button action-primary automation-save-button" type="submit"><Save size={14} />Connect / Save</button>
          <p className="automation-field-note">Saved locally only. This does not establish a live connection.</p>
          {fieldFeedback && <p className={`automation-field-feedback ${fieldFeedback.error ? 'feedback-error' : ''}`} role="status">{fieldFeedback.message}</p>}
        </form>
      })}
    </section>}

    {realPreview && <WorkflowDetailModal
      title="Mesure réelle · aperçu"
      subtitle="Champs du pont mesure → twin · lecture seule"
      data={realPreview}
      onClose={() => setRealPreview(null)}
    />}

    {blockedWorkflow && <div className="automation-popup-fallback" role="alert">
        <p>Your browser blocked the popup for <strong>{blockedWorkflow.id} — {blockedWorkflow.name}</strong>.</p>
        <a href={blockedWorkflow.pageUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open workflow in a new tab</a>
        <span> If needed, allow pop-ups for this Digital Twin site and try again.</span>
      </div>}
  </div>
}
