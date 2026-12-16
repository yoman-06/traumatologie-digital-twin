import { useEffect, useState } from 'react'
import type { SimulationPlan } from '../types/simulation'

const gatewayBase = `http://${window.location.hostname || 'localhost'}:8000`

/** Charge le plan virtuel calculé par Mounir (scénario de simulation). */
export function useSimulationPlan() {
  const [plan, setPlan] = useState<SimulationPlan | null>(null)
  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    const load = async () => {
      try {
        const response = await fetch(`${gatewayBase}/api/simulation_plan`, { cache: 'no-store' })
        if (!response.ok) return false
        const data = await response.json()
        if (!cancelled && data?.kind === 'orthoalign_simulation_plan') {
          setPlan(data as SimulationPlan)
          return true
        }
      } catch { /* gateway momentanément indisponible */ }
      return false
    }
    const run = async () => {
      const ok = await load()
      if (!ok && !cancelled) timer = window.setTimeout(run, 3000)
    }
    run()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [])
  return plan
}
