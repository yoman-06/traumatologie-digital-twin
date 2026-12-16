import { useCallback, useEffect, useRef, useState } from 'react'
import * as ROSLIB from 'roslib'
import type { JsonRecord, WorkflowDetails } from '../types/workflow'
import type { OrthoMode, SimulationExecution, SimulationMessage, SimulationPlan } from '../types/simulation'

export type Decision = 'VALIDER' | 'REJETER' | 'ANNULER'

export type OrthoSessionInfo = {
  connected: boolean
  state: string
  sessionId: string
  status: string
  frames: number
  lastEvent: string
}

export type AcquisitionStats = {
  frames_received: number
  fps: number
  last_frame_timestamp: string
}

type StringTopic = ROSLIB.Topic<{ data: string }>

const ROS_WS_URL = 'ws://localhost:9090'
const ROS_STRING = 'std_msgs/msg/String'

const isRecord = (value: unknown): value is JsonRecord => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

const eventNameOf = (data: JsonRecord) => {
  const raw = data.event_type ?? data.event
  return typeof raw === 'string' ? raw : ''
}

const PLAN_DETAIL_KEYS = [
  'event', 'session_id', 'plan_id', 'plan_status',
  'current_position', 'target_position', 'proposed_movement',
  'mode', 'carriage_x_mm', 'gap_initial_mm', 'gap_target_mm',
  'class_name', 'servo_horn_delta_deg',
] as const

const simulationPlanDetail = (message: SimulationMessage): JsonRecord | null => {
  const plan = message.plan
  if (!plan) return null
  const move = plan.proposed_movement
  const offset = plan.platform_target_offset_mm
  return {
    event: 'CORRECTION_PLAN_PENDING',
    session_id: message.session_id ?? '',
    plan_id: message.plan_id ?? '',
    plan_status: 'PENDING',
    current_position: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
    target_position: {
      x: offset?.x_mm ?? 0,
      y: offset?.y_mm ?? 0,
      z: offset?.z_mm ?? 0,
      yaw: move?.delta_yaw ?? 0,
      pitch: move?.delta_pitch ?? 0,
      roll: move?.delta_roll ?? 0,
    },
    proposed_movement: move,
    mode: 'simulation',
    carriage_x_mm: plan.carriage_x_mm,
    gap_initial_mm: plan.initial_gap_mm,
    gap_target_mm: plan.final_gap_mm,
    class_name: plan.class_name,
    servo_horn_delta_deg: plan.servo_horn_delta_deg,
  }
}

type PlanLifecycle = '' | 'PENDING' | 'VALIDATED' | 'EXECUTING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'

export function useOrthoBridge() {
  const [connected, setConnected] = useState(false)
  const [state, setState] = useState('IDLE')
  const [sessionId, setSessionId] = useState('')
  const [status, setStatus] = useState('')
  const [frames, setFrames] = useState(0)
  const [lastEvent, setLastEvent] = useState('')
  const [simulationPlan, setSimulationPlan] = useState<SimulationPlan | null>(null)
  const [simulationExecution, setSimulationExecution] = useState<SimulationExecution | null>(null)
  const [simulationPhase, setSimulationPhase] = useState<'idle' | 'plan' | 'execute' | 'done' | 'error'>('idle')
  const [sessionDetails, setSessionDetails] = useState<JsonRecord | null>(null)
  const [acquisitionDetails, setAcquisitionDetails] = useState<JsonRecord | null>(null)
  const [planDetails, setPlanDetails] = useState<JsonRecord | null>(null)
  const [finalValidation, setFinalValidation] = useState<JsonRecord | null>(null)
  const [planLifecycle, setPlanLifecycle] = useState<PlanLifecycle>('')
  const executionSeq = useRef(0)

  const startPub = useRef<StringTopic | null>(null)
  const buttonPub = useRef<StringTopic | null>(null)
  const decisionPub = useRef<StringTopic | null>(null)
  const acquisitionStartPub = useRef<StringTopic | null>(null)
  const acquisitionFramesPub = useRef<StringTopic | null>(null)

  const applyWorkflowData = useCallback((input: unknown) => {
    if (!isRecord(input)) return
    const data = input
    const event = eventNameOf(data)
    if (event) setLastEvent(event)
    const incomingSessionId = typeof data.session_id === 'string' && data.session_id ? data.session_id : null
    if (incomingSessionId) {
      setSessionId(incomingSessionId)
      setSessionDetails((previous) => (previous ? { ...previous, session_id: incomingSessionId } : previous))
      setAcquisitionDetails((previous) => (previous ? { ...previous, session_id: incomingSessionId } : previous))
      setPlanDetails((previous) => (previous ? { ...previous, session_id: incomingSessionId } : previous))
    }
    if (typeof data.session_status === 'string' && data.session_status) setStatus(data.session_status)
    if (typeof data.acquisition_status === 'string' && data.acquisition_status) setStatus(data.acquisition_status)
    if (typeof data.frames_received === 'number') setFrames(data.frames_received)

    const sessionStatusValue = typeof data.session_status === 'string' ? data.session_status : ''
    const localStart = data.local_fallback === true
    const sessionCompleted = event === 'SESSION_COMPLETED' || sessionStatusValue === 'COMPLETED' || typeof data.completion_status === 'string'
    const sessionStarted = event === 'SESSION_STARTED' || localStart
      || (sessionStatusValue === 'INITIALIZED' && (data.start_timestamp !== undefined || data.local_fallback === true))
    const sessionRelated = sessionStarted || sessionCompleted
      || 'session_status' in data || 'start_timestamp' in data || 'end_timestamp' in data || 'completion_status' in data

    if (sessionCompleted) {
      if (!event) setLastEvent('SESSION_COMPLETED')
      setSessionDetails((previous) => ({
        ...(previous ?? {}),
        ...data,
        event_type: event || 'SESSION_COMPLETED',
        session_status: data.session_status ?? 'COMPLETED',
        acquisition_status: data.acquisition_status ?? 'COMPLETED',
        end_timestamp: data.end_timestamp ?? previous?.end_timestamp ?? data.timestamp,
        completion_status: data.completion_status ?? previous?.completion_status,
      }))
      setAcquisitionDetails((previous) => ({
        ...(previous ?? {}),
        ...data,
        event_type: event || 'SESSION_COMPLETED',
        acquisition_status: data.acquisition_status ?? 'COMPLETED',
        stream_status: data.stream_status ?? previous?.stream_status ?? 'STOPPED',
      }))
    } else if (sessionRelated) {
      if (localStart) {
        if (!event) setLastEvent('SESSION_STARTED')
        setSessionDetails({
          ...data,
          event_type: event || 'SESSION_STARTED',
          session_status: data.session_status ?? 'INITIALIZED',
          acquisition_status: data.acquisition_status ?? 'NOT_STARTED',
          start_timestamp: data.start_timestamp ?? data.timestamp,
        })
        setAcquisitionDetails({
          session_id: data.session_id ?? '',
          event_type: event || 'SESSION_STARTED',
          acquisition_status: data.acquisition_status ?? 'NOT_STARTED',
          stream_status: data.stream_status ?? 'NOT_STARTED',
          start_timestamp: data.start_timestamp ?? data.timestamp,
        })
        setFinalValidation(null)
      } else {
        if (!event) setLastEvent('SESSION_STARTED')
        setSessionDetails((previous) => ({
          ...(previous ?? {}),
          ...data,
          event_type: event || 'SESSION_STARTED',
          session_status: data.session_status ?? previous?.session_status ?? 'INITIALIZED',
          acquisition_status: data.acquisition_status ?? previous?.acquisition_status ?? 'NOT_STARTED',
          start_timestamp: data.start_timestamp ?? previous?.start_timestamp ?? data.timestamp,
        }))
        setAcquisitionDetails((previous) => previous ?? {
          session_id: data.session_id ?? '',
          event_type: event || 'SESSION_STARTED',
          acquisition_status: data.acquisition_status ?? 'NOT_STARTED',
          stream_status: data.stream_status ?? 'NOT_STARTED',
          start_timestamp: data.start_timestamp ?? data.timestamp,
        })
      }
    }

    const acquisitionEvent = event.startsWith('ACQUISITION_')
    const acquisitionFields = 'stream_status' in data || 'acquisition_status' in data || 'stream_id' in data
      || 'frames_received' in data || 'fps' in data || 'quality_status' in data
      || 'error_type' in data || 'error_message' in data || 'error_status' in data || 'resumed_at' in data
    if (!sessionRelated && (acquisitionEvent || acquisitionFields)) {
      let acquisitionType = acquisitionEvent ? event : ''
      if (!acquisitionType) {
        if ('error_type' in data || 'error_message' in data) acquisitionType = 'ACQUISITION_ERROR'
        else if (data.error_status === 'RESOLVED' || 'resumed_at' in data) acquisitionType = 'ACQUISITION_RESUMED'
        else if (data.acquisition_status === 'STARTED') acquisitionType = 'ACQUISITION_STARTED'
        else if (data.acquisition_status === 'RESUMED') acquisitionType = 'ACQUISITION_RESUMED'
        else if (data.acquisition_status === 'ERROR') acquisitionType = 'ACQUISITION_ERROR'
        else if ('frames_received' in data || 'fps' in data || 'quality_status' in data) acquisitionType = 'ACQUISITION_UPDATED'
        else if (data.stream_status === 'ACTIVE') acquisitionType = 'ACQUISITION_UPDATED'
      }
      if (acquisitionType) {
        if (!event) setLastEvent(acquisitionType)
        setAcquisitionDetails((previous) => {
          const merged: JsonRecord = { ...(previous ?? {}), ...data }
          if (acquisitionType === 'ACQUISITION_STARTED') {
            merged.acquisition_status = data.acquisition_status ?? 'STARTED'
            merged.stream_status = data.stream_status ?? 'ACTIVE'
            merged.started_at = merged.started_at ?? data.started_at ?? data.timestamp
          } else if (acquisitionType === 'ACQUISITION_UPDATED') {
            merged.acquisition_status = data.acquisition_status ?? merged.acquisition_status ?? 'STARTED'
            merged.stream_status = data.stream_status ?? merged.stream_status
          } else if (acquisitionType === 'ACQUISITION_ERROR') {
            merged.acquisition_status = data.acquisition_status ?? 'ERROR'
            merged.stream_status = data.stream_status ?? 'ERROR'
            merged.error_timestamp = merged.error_timestamp ?? data.error_timestamp ?? data.timestamp
          } else if (acquisitionType === 'ACQUISITION_RESUMED') {
            merged.acquisition_status = data.acquisition_status ?? 'RESUMED'
            merged.stream_status = data.stream_status ?? 'ACTIVE'
            merged.resumed_at = merged.resumed_at ?? data.resumed_at ?? data.timestamp
          }
          return merged
        })
      }
    }

    const planRelated = event === 'CORRECTION_PLAN_PENDING'
      || 'plan_status' in data
      || 'current_position' in data
      || 'target_position' in data
      || 'proposed_movement' in data
    if (planRelated) {
      setPlanDetails((previous) => {
        const merged: JsonRecord = { ...(previous ?? {}) }
        if (isRecord(data.plan)) {
          for (const key of PLAN_DETAIL_KEYS) if (data.plan[key] !== undefined) merged[key] = data.plan[key]
        }
        for (const key of PLAN_DETAIL_KEYS) if (data[key] !== undefined) merged[key] = data[key]
        return merged
      })
      if (event === 'CORRECTION_PLAN_PENDING') {
        setPlanLifecycle((previous) => previous || (typeof data.plan_status === 'string' ? data.plan_status as PlanLifecycle : 'PENDING'))
      }
    }
    if (event === 'FINAL_VALIDATION' || (typeof data.final_status === 'string' && Array.isArray(data.results))) {
      setFinalValidation({ ...data, event: event || 'FINAL_VALIDATION' })
      if (!event) setLastEvent('FINAL_VALIDATION')
    }
    if (event === 'FINAL_CORRECTION_COMPLETED') {
      setPlanLifecycle((previous) => previous || 'COMPLETED')
      setPlanDetails((previous) => (previous ? { ...previous, plan_status: 'COMPLETED' } : previous))
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let reconnectTimer: number | undefined
    const ros = new ROSLIB.Ros({ url: ROS_WS_URL })

    const attemptReconnect = () => {
      if (disposed) return
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
      reconnectTimer = window.setTimeout(() => {
        if (disposed) return
        try { ros.connect(ROS_WS_URL) } catch { /* retry on next close */ }
      }, 2000)
    }

    ros.on('connection', () => {
      setConnected(true)
      if (reconnectTimer !== undefined) { window.clearTimeout(reconnectTimer); reconnectTimer = undefined }
    })
    ros.on('close', () => {
      setConnected(false)
      attemptReconnect()
    })
    ros.on('error', () => setConnected(false))

    const makeStringTopic = (name: string) => new ROSLIB.Topic<{ data: string }>({
      ros, name, messageType: ROS_STRING,
    })

    startPub.current = makeStringTopic('/ortho/start_request')
    buttonPub.current = makeStringTopic('/ortho/button')
    decisionPub.current = makeStringTopic('/ortho/decision_request')
    acquisitionStartPub.current = makeStringTopic('/ortho/acquisition_start')
    acquisitionFramesPub.current = makeStringTopic('/ortho/acquisition_frames')

    const stateTopic = makeStringTopic('/ortho/state')
    const sessionTopic = makeStringTopic('/ortho/workflow_session')
    const framesTopic = makeStringTopic('/ortho/workflow_frames')
    const workflowResponseTopic = makeStringTopic('/ortho/workflow_response')
    const simulationTopic = makeStringTopic('/ortho/simulation')

    stateTopic.subscribe((message) => setState(String(message.data ?? '')))

    sessionTopic.subscribe((message) => {
      try { applyWorkflowData(JSON.parse(message.data)) } catch { /* ignore malformed messages */ }
    })

    framesTopic.subscribe((message) => {
      const parsed = Number(message.data)
      if (Number.isFinite(parsed)) {
        setFrames(parsed)
        setAcquisitionDetails((previous) => (previous ? { ...previous, frames_received: parsed } : previous))
      }
    })

    workflowResponseTopic.subscribe((message) => {
      try {
        const outer = JSON.parse(message.data)
        const body = isRecord(outer) && isRecord(outer.payload) ? outer.payload : outer
        const data = isRecord(body) && isRecord(body.payload) ? body.payload : body
        applyWorkflowData(data)
      } catch { /* ignore acks and malformed payloads */ }
    })

    simulationTopic.subscribe((message) => {
      try {
        const data = JSON.parse(message.data) as SimulationMessage
        if (data.type === 'plan') {
          if (data.plan) {
            setSimulationPlan(data.plan)
            setPlanDetails(simulationPlanDetail(data))
            setPlanLifecycle('PENDING')
          }
          setSimulationExecution(null)
          setSimulationPhase('plan')
          setState('WAIT_DECISION')
          setStatus(String(data.status ?? 'PLAN_PENDING'))
          setLastEvent('PLAN_PENDING')
        } else if (data.type === 'execute') {
          const steps = Array.isArray(data.steps) ? data.steps : []
          executionSeq.current += 1
          setSimulationExecution({
            id: executionSeq.current,
            sessionId: String(data.session_id ?? ''),
            planId: String(data.plan_id ?? ''),
            steps,
          })
          if (data.session_id) setSessionId(String(data.session_id))
          setPlanLifecycle('VALIDATED')
          setPlanDetails((previous) => (previous ? { ...previous, plan_status: 'VALIDATED', session_id: data.session_id ?? previous.session_id } : previous))
          setSimulationPhase('execute')
          setState('EXECUTING')
          setStatus(String(data.status ?? 'EXECUTING'))
          setLastEvent('EXECUTION_STARTED')
        } else if (data.type === 'done') {
          setSimulationPhase('done')
          setPlanLifecycle('COMPLETED')
          setPlanDetails((previous) => (previous ? { ...previous, plan_status: 'COMPLETED', session_id: data.session_id ?? previous.session_id } : previous))
          setState(String(data.state ?? 'ALIGNED'))
          setStatus(String(data.status ?? 'ALIGNED'))
          setLastEvent('FINAL_CORRECTION_COMPLETED')
        } else if (data.type === 'decision') {
          const raw = String(data.decision ?? '')
          const next: PlanLifecycle = raw === 'CANCEL' || raw === 'CANCELLED' ? 'CANCELLED' : raw === 'REJECT' || raw === 'REJECTED' ? 'REJECTED' : 'VALIDATED'
          setPlanLifecycle(next)
          setPlanDetails((previous) => (previous ? { ...previous, plan_status: next } : previous))
          setSimulationPhase('idle')
          setState('IDLE')
          setStatus(raw || 'REJECTED')
        } else if (data.type === 'stopped') {
          setPlanLifecycle((previous) => (['PENDING', 'VALIDATED', 'EXECUTING'].includes(previous) ? 'CANCELLED' : previous))
          setPlanDetails((previous) => {
            if (!previous) return previous
            const value = String(previous.plan_status ?? '')
            return ['PENDING', 'VALIDATED', 'EXECUTING'].includes(value) ? { ...previous, plan_status: 'CANCELLED' } : previous
          })
          setSimulationPhase('idle')
          setSimulationExecution(null)
          setState('IDLE')
          setStatus('')
        } else if (data.type === 'error') {
          setSimulationPhase('error')
          setSimulationExecution(null)
          setState('IDLE')
          setStatus(String(data.message ?? 'ERROR'))
        } else if (data.type === 'demo') {
          setSimulationPhase('idle')
          setSimulationExecution(null)
          setState('VISION')
          setStatus(String(data.status ?? 'DEMO_VISION'))
        } else if (data.type === 'demo_stopped') {
          setSimulationPhase('idle')
          setSimulationExecution(null)
          setState('IDLE')
          setStatus('')
        }
      } catch { /* ignore malformed simulation payloads */ }
    })

    return () => {
      disposed = true
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
      stateTopic.unsubscribe()
      sessionTopic.unsubscribe()
      framesTopic.unsubscribe()
      workflowResponseTopic.unsubscribe()
      simulationTopic.unsubscribe()
      startPub.current?.unadvertise()
      buttonPub.current?.unadvertise()
      decisionPub.current?.unadvertise()
      acquisitionStartPub.current?.unadvertise()
      acquisitionFramesPub.current?.unadvertise()
      startPub.current = null
      buttonPub.current = null
      decisionPub.current = null
      acquisitionStartPub.current = null
      acquisitionFramesPub.current = null
      ros.close()
    }
  }, [applyWorkflowData])

  const startSession = useCallback((mode: OrthoMode = 'simulation') => {
    const date = new Date()
    const stamp = date.toISOString().slice(0, 10).replace(/-/g, '')
    startPub.current?.publish({
      data: JSON.stringify({
        trial_id: `ORTHO-${stamp}-001`,
        max_iterations: 5,
        mode,
      }),
    })
  }, [])

  const stopSession = useCallback(() => {
    buttonPub.current?.publish({ data: 'STOP' })
  }, [])

  const sendDecision = useCallback((decision: Decision) => {
    decisionPub.current?.publish({ data: decision })
  }, [])

  const startAcquisition = useCallback(() => {
    acquisitionStartPub.current?.publish({ data: 'ACQUISITION_STARTED' })
  }, [])

  const publishAcquisitionFrames = useCallback((stats: AcquisitionStats) => {
    acquisitionFramesPub.current?.publish({ data: JSON.stringify(stats) })
  }, [])

  const session: OrthoSessionInfo = { connected, state, sessionId, status, frames, lastEvent }
  const workflow: WorkflowDetails = {
    session: sessionDetails,
    acquisition: acquisitionDetails,
    plan: planDetails,
    validation: finalValidation,
    sessionStatus: String(sessionDetails?.session_status ?? ''),
    acquisitionStatus: String(acquisitionDetails?.acquisition_status ?? ''),
    planStatus: planLifecycle || String(planDetails?.plan_status ?? ''),
  }

  return {
    session,
    workflow,
    simulationPlan,
    simulationExecution,
    simulationPhase,
    startSession,
    stopSession,
    sendDecision,
    startAcquisition,
    publishAcquisitionFrames,
  }
}
