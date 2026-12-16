import { Bell, Box, Boxes, ChartNoAxesColumn, Cpu, Home, Network, Settings, UserRound, Video } from 'lucide-react'
import type { OrthoMode } from '../types/simulation'

export type TopSection = 'Accueil' | 'Digital Twin' | 'Automatisation' | 'Modèle IA' | 'Résultats'
const links: { label: TopSection; icon: typeof Home }[] = [
  { label: 'Accueil', icon: Home }, { label: 'Digital Twin', icon: Box }, { label: 'Automatisation', icon: Network }, { label: 'Modèle IA', icon: Cpu }, { label: 'Résultats', icon: ChartNoAxesColumn },
]
type Props = {
  active: TopSection
  onSelect: (section: TopSection) => void
  running: boolean
  mode: OrthoMode
  onModeChange: (mode: OrthoMode) => void
}

export default function TopNavigation({ active, onSelect, running, mode, onModeChange }: Props) {
  return (
    <header className="top-navigation">
      <a className="brand-lockup" href="#accueil" onClick={(event) => { event.preventDefault(); onSelect('Accueil') }}>
        <img className="brand-logo" src="/assets/orthoalign-logo-transparent.png" alt="Logo ORTHOALIGN AI" />
        <span className="brand-copy"><strong>ORTHO<span>ALIGN</span> AI</strong><small>Digital Twin for Orthopedic Realignment</small></span>
      </a>
      <nav className="primary-nav" aria-label="Navigation principale">
        {links.map(({ label, icon: Icon }) => <button key={label} className={`nav-link ${active === label ? 'is-active' : ''}`} onClick={() => onSelect(label)}><Icon size={20} strokeWidth={2} /><span>{label}</span></button>)}
      </nav>
      <div className="top-actions">
        <div className={`mode-switch ${running ? 'mode-switch-busy' : ''}`} role="group" aria-label="Mode du jumeau numérique">
          <button type="button" className={mode === 'simulation' ? 'is-active' : ''} aria-pressed={mode === 'simulation'} disabled={running} onClick={() => onModeChange('simulation')} title="Maquette 3D et alignement virtuel">
            <Boxes size={15} /><span>Simulation</span>
          </button>
          <button type="button" className={mode === 'demo' ? 'is-active' : ''} aria-pressed={mode === 'demo'} disabled={running} onClick={() => onModeChange('demo')} title="Caméra et segmentation osseuse">
            <Video size={15} /><span>Démo</span>
          </button>
        </div>
        <button className="icon-button notification-button" aria-label="Notifications"><Bell size={21} /><i /></button>
        <button className="icon-button settings-button" aria-label="Paramètres"><Settings size={21} /></button>
        <button className="profile-button" aria-label="Profil utilisateur"><UserRound size={21} fill="currentColor" /></button>
      </div>
    </header>
  )
}
