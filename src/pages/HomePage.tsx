import { useCallback, useRef, useState } from 'react'
import BottomControlPanel, { type PanelSection } from '../components/BottomControlPanel'
import ThreeViewport, { type ThreeViewportHandle } from '../components/ThreeViewport'
import TopNavigation, { type TopSection } from '../components/TopNavigation'
import ViewportToolbar from '../components/ViewportToolbar'
import WorkflowFooter from '../components/WorkflowFooter'
import type { OrthoMode } from '../types/simulation'
import { useOrthoBridge } from '../hooks/useOrthoBridge'
import { useSimulationPlan } from '../hooks/useSimulationPlan'

const topToPanel: Record<TopSection, PanelSection> = {
  Accueil: 'Paramètres', 'Digital Twin': 'Maquette', Automatisation: 'Workflows', 'Modèle IA': 'Modèle IA', Résultats: 'Résultats',
}

export default function HomePage() {
  const [topSection, setTopSection] = useState<TopSection>('Accueil')
  const [panelSection, setPanelSection] = useState<PanelSection>('Paramètres')
  const [panelOpen, setPanelOpen] = useState(false)
  const [mode, setMode] = useState<OrthoMode>('simulation')
  const [running, setRunning] = useState(false)
  const [modelReady, setModelReady] = useState(false)
  const bridge = useOrthoBridge()
  const planFromGateway = useSimulationPlan()
  const plan = bridge.simulationPlan ?? planFromGateway
  const viewportRef = useRef<ThreeViewportHandle>(null)
  const reportModelReady = useCallback((ready: boolean) => setModelReady(ready), [])
  const navigate = (section: TopSection) => { setTopSection(section); setPanelSection(topToPanel[section]); setPanelOpen(true) }
  const selectPanel = (section: PanelSection) => {
    setPanelSection(section)
    setPanelOpen(true)
    const matchingTop: Partial<Record<PanelSection, TopSection>> = {
      Maquette: 'Digital Twin', Workflows: 'Automatisation', 'Modèle IA': 'Modèle IA', Résultats: 'Résultats', Paramètres: 'Accueil',
    }
    setTopSection(matchingTop[section] ?? 'Accueil')
  }

  const changeMode = (next: OrthoMode) => {
    if (running || next === mode) return
    setMode(next)
  }
  const startSession = () => {
    if (running) return
    bridge.startSession(mode)
    setRunning(true)
  }
  const startRandomFracture = () => {
    if (running) return
    bridge.startRandomFracture()
    setRunning(true)
    // La fracture aléatoire est une démonstration visuelle : on bascule sur la
    // maquette pour que l'état fracturé soit immédiatement visible.
    viewportRef.current?.focusScreen()
  }
  const stopSession = () => { bridge.stopSession(); setRunning(false) }
  const reset = () => {
    if (mode === 'simulation') viewportRef.current?.resetSimulation()
    viewportRef.current?.reset()
  }

  return (
    <main className="app-shell">
      <ThreeViewport
        ref={viewportRef}
        mode={mode}
        plan={plan}
        execution={bridge.simulationExecution}
        onReadyChange={reportModelReady}
        onCameraStart={bridge.startAcquisition}
        onCameraStop={bridge.stopAcquisition}
        onCameraStats={bridge.publishAcquisitionFrames}
      />
      <div className="scene-vignette" aria-hidden="true" />
      <TopNavigation active={topSection} onSelect={navigate} running={running} mode={mode} onModeChange={changeMode} />
      <ViewportToolbar viewport={viewportRef} ready={modelReady} mode={mode} />
      <WorkflowFooter mode={mode} session={bridge.session} workflow={bridge.workflow} onDecision={bridge.sendDecision} />
      {!panelOpen && <button className="panel-open-toggle" onClick={() => setPanelOpen(true)} aria-label="Ouvrir le panneau de contrôle"><span className="toggle-grip" /><span>Panneau</span></button>}
      <BottomControlPanel
        isOpen={panelOpen}
        onClose={() => setPanelOpen(false)}
        active={panelSection}
        onSelect={selectPanel}
        mode={mode}
        plan={plan}
        running={running}
        onStart={startSession}
        onRandomFracture={startRandomFracture}
        onStop={stopSession}
        onReset={reset}
        onCameraReset={() => viewportRef.current?.reset()}
        onSimulationReset={() => viewportRef.current?.resetSimulation()}
        onZoomIn={() => viewportRef.current?.zoom(0.8)}
        onZoomOut={() => viewportRef.current?.zoom(1.25)}
        onFocusScreen={() => viewportRef.current?.focusScreen()}
        session={bridge.session}
        workflow={bridge.workflow}
      />
    </main>
  )
}
