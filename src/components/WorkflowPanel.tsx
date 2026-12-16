import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUpRight, CheckCircle2, Circle, ExternalLink, Play, Save, Square, Workflow } from 'lucide-react'
import type { OrthoSessionInfo } from '../hooks/useOrthoBridge'
import type { OrthoMode, SimulationPlan } from '../types/simulation'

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
  onStop: () => void
  mode: OrthoMode
  running: boolean
  plan: SimulationPlan | null
}

const fmt = (value: number | undefined | null, digits = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
)
const signed = (value: number | undefined | null, digits = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(digits)}` : '—'
)

export default function WorkflowPanel({ session, onStart, onStop, mode, running, plan }: Props) {
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null)
  const [popupBlockedWorkflowId, setPopupBlockedWorkflowId] = useState<string | null>(null)
  const [savedUrls, setSavedUrls] = useState<Record<string, string>>(readAllSavedUrls)
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>(readAllSavedUrls)
  const [feedback, setFeedback] = useState<Record<string, { message: string; error: boolean }>>({})
  const selectedWorkflow = workflows.find(({ id }) => id === selectedWorkflowId)
  const blockedWorkflow = workflows.find(({ id }) => id === popupBlockedWorkflowId)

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
        <span>PLAN M4 · SIMULATION</span>
        <strong>Gap {fmt(plan.initial_gap_mm)} → {fmt(plan.final_gap_mm)} mm · Chariot {signed(plan.carriage_x_mm)} mm · Plateforme {signed(plan.platform_target_offset_mm.x_mm)} mm</strong>
      </div>}
      {session.lastEvent && <p className="live-session-event">Dernier événement : <strong>{session.lastEvent}</strong></p>}
      <div className="live-session-actions">
        <button className="action-button action-primary" onClick={onStart} disabled={running}><Play size={13} />{mode === 'demo' ? 'Démarrer la démo' : 'Démarrer la session'}</button>
        <button className="action-button" onClick={onStop} disabled={!running}><Square size={12} />Arrêter</button>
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

    {blockedWorkflow && <div className="automation-popup-fallback" role="alert">
        <p>Your browser blocked the popup for <strong>{blockedWorkflow.id} — {blockedWorkflow.name}</strong>.</p>
        <a href={blockedWorkflow.pageUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open workflow in a new tab</a>
        <span> If needed, allow pop-ups for this Digital Twin site and try again.</span>
      </div>}
  </div>
}
