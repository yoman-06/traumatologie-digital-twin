import { Boxes, BrainCircuit, ChevronRight, Dices, Monitor, SlidersHorizontal, Workflow, X } from 'lucide-react'
import ParameterControls from './ParameterControls'
import WorkflowPanel from './WorkflowPanel'
import AIModelPanel from './AIModelPanel'
import ResultsPanel from './ResultsPanel'
import type { OrthoSessionInfo } from '../hooks/useOrthoBridge'
import type { OrthoMode, SimulationPlan } from '../types/simulation'
import type { WorkflowDetails } from '../types/workflow'

export type PanelSection = 'Maquette' | 'Paramètres' | 'Modèle IA' | 'Workflows' | 'Résultats'
type Props = {
  isOpen: boolean
  onClose: () => void
  active: PanelSection
  onSelect: (section: PanelSection) => void
  mode: OrthoMode
  plan: SimulationPlan | null
  running: boolean
  onStart: () => void
  onRandomFracture: () => void
  onStop: () => void
  onReset: () => void
  onCameraReset: () => void
  onSimulationReset: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFocusScreen: () => void
  session: OrthoSessionInfo
  workflow: WorkflowDetails
}
const sections: { label: PanelSection; icon: typeof Boxes }[] = [
  { label: 'Maquette', icon: Boxes }, { label: 'Paramètres', icon: SlidersHorizontal }, { label: 'Modèle IA', icon: BrainCircuit }, { label: 'Workflows', icon: Workflow },
]

export default function BottomControlPanel({
  isOpen, onClose, active, onSelect, mode, plan, running, onStart, onRandomFracture, onStop, onReset,
  onCameraReset, onSimulationReset, onZoomIn, onZoomOut, onFocusScreen, session, workflow,
}: Props) {
  const simulation = mode === 'simulation'
  return (
    <aside className={`control-drawer ${isOpen ? 'drawer-open' : ''}`} aria-label="Panneau de contrôle" aria-hidden={!isOpen} inert={!isOpen}>
      <header className="drawer-header">
        <div><span className="drawer-kicker">ESPACE DE CONTRÔLE</span><h2>{active}</h2></div>
        <button className="drawer-close" onClick={onClose} aria-label="Fermer le panneau"><X size={19} /><span>Fermer</span></button>
      </header>
      <nav className="drawer-navigation" aria-label="Sections du panneau">
        {sections.map(({ label, icon: Icon }) => <button key={label} className={`drawer-nav-item ${active === label ? 'drawer-nav-active' : ''}`} onClick={() => onSelect(label)} aria-current={active === label ? 'page' : undefined}>
          <Icon size={17} /><span>{label}</span><ChevronRight className="drawer-nav-chevron" size={14} />
        </button>)}
      </nav>
      <div className="drawer-content">
        {active === 'Paramètres' && <>
          <div className="panel-heading"><SlidersHorizontal size={19} /><h3>{simulation ? 'Plan de correction' : 'Mode démo vision'}</h3><span className="demo-data-label">{simulation ? 'PLAN M4' : 'CAMÉRA'}</span></div>
          {simulation ? <>
            <ParameterControls plan={plan} />
            <p className="plan-note">Chiffres calculés par les fonctions M4 de Mounir à partir de la géométrie de la maquette. La validation humaine reste requise avant le mouvement.</p>
            <div className="fracture-action">
              <div>
                <strong>Fracture aléatoire</strong>
                <span>Déplace les deux porteurs dans leur domaine, puis calcule le plan de réalignement avec les algorithmes M4.</span>
              </div>
              <button
                type="button"
                className="action-button fracture-button"
                onClick={onRandomFracture}
                disabled={running}
                title="Créer une fracture aléatoire et calculer le plan M4"
              >
                <Dices size={15} />Nouvelle fracture
              </button>
            </div>
          </> : <>
            <div className="mode-intro-card">
              <Monitor size={20} />
              <div><strong>Caméra et segmentation</strong><span>Le mode démo ouvre la caméra et exécute la segmentation osseuse YOLO. Le plan M4 et l’alignement 3D sont disponibles en mode Simulation.</span></div>
            </div>
            <button className="action-button action-primary" onClick={onFocusScreen}><Monitor size={15} />Ouvrir la caméra et la segmentation</button>
          </>}
          <div className="action-buttons">
            <button className={`action-button action-primary ${running ? 'is-running' : ''}`} onClick={onStart} disabled={running}><span className="play-triangle" />{simulation ? 'Démarrer' : 'Démarrer la démo'}</button>
            <button className="action-button" onClick={onStop} disabled={!running}><span className="stop-square" />Arrêter</button>
            <button className="action-button" onClick={onReset}><span className="reset-symbol">↻</span>Réinitialiser</button>
          </div>
        </>}
        {active === 'Maquette' && <div className="panel-detail">
          <div className="panel-heading"><Boxes size={19} /><h3>{simulation ? 'Vue de la maquette' : 'Vue de la salle'}</h3><span className="demo-data-label">{simulation ? 'MAQUETTE 3D' : 'CAMÉRA 3D'}</span></div>
          <p className="scene-control-intro">{simulation ? 'La maquette hexapode est manipulable pendant l’ouverture de ce panneau. Les pièces mobiles suivent le plan M4.' : 'La scène reste manipulable pendant l’ouverture de ce panneau.'}</p>
          <div className="camera-shortcuts">
            <div className="camera-shortcut"><span className="shortcut-key">Glisser</span><span>Tourner librement à 360°</span></div>
            <div className="camera-shortcut"><span className="shortcut-key">Clic droit + glisser</span><span>Déplacer la caméra</span></div>
            <div className="camera-shortcut"><span className="shortcut-key">Molette</span><span>Zoom avant / arrière</span></div>
          </div>
          <div className="camera-actions">
            {simulation
              ? <button className="action-button action-primary" onClick={onSimulationReset}><span className="reset-symbol">↻</span>Recentrer la maquette</button>
              : <button className="action-button action-primary" onClick={onFocusScreen}><Monitor size={15} />Focus écran</button>}
            <button className="action-button" onClick={onZoomIn}><span>＋</span>Zoom avant</button>
            <button className="action-button" onClick={onZoomOut}><span>−</span>Zoom arrière</button>
            <button className="action-button action-primary" onClick={onCameraReset}><span className="reset-symbol">↻</span>Réinitialiser la caméra</button>
          </div>
          <p className="camera-view-note">{simulation ? 'Vue perspective · maquette hexapode, servos et fragments osseux.' : 'Vue perspective · vous pouvez regarder au-dessus et sous la salle.'}</p>
        </div>}
        {active === 'Workflows' && <WorkflowPanel session={session} onStart={onStart} onRandomFracture={onRandomFracture} onStop={onStop} mode={mode} running={running} plan={plan} />}
        {active === 'Modèle IA' && <AIModelPanel plan={plan} mode={mode} />}
        {active === 'Résultats' && <ResultsPanel plan={plan} mode={mode} session={session} workflow={workflow} />}
      </div>
    </aside>
  )
}
