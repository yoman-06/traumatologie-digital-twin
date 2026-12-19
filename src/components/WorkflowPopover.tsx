import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { JsonRecord } from '../types/workflow'
import WorkflowFields from './WorkflowFields'

type Props = {
  title: string
  subtitle?: string
  data: JsonRecord | null
  onClose: () => void
  actions?: ReactNode
  children?: ReactNode
  emptyMessage?: string
}

/**
 * Popover compact ancré au-dessus d'un élément du footer.
 * Contrairement à WorkflowDetailModal (aperçu pleine page), il ne crée pas
 * d'overlay et laisse la scène visible autour de lui.
 */
export default function WorkflowPopover({ title, subtitle, data, onClose, actions, children, emptyMessage }: Props) {
  const hasData = !!data && Object.keys(data).length > 0
  return <div className="workflow-popover" role="dialog" aria-label={title}>
    <header className="workflow-popover-header">
      <div>
        <span className="drawer-kicker">WORKFLOW OUTPUT</span>
        <h3>{title}</h3>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <button type="button" className="workflow-popover-close" onClick={onClose} aria-label="Fermer">
        <X size={16} />
      </button>
    </header>
    {actions ? <div className="workflow-popover-actions">{actions}</div> : null}
    <div className="workflow-popover-body">
      {hasData
        ? <WorkflowFields data={data} />
        : <p className="workflow-empty">{emptyMessage ?? 'Aucune donnée reçue pour le moment.'}</p>}
      {children}
    </div>
  </div>
}
