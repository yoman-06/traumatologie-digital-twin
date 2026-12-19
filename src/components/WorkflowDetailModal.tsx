import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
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

export default function WorkflowDetailModal({ title, subtitle, data, onClose, actions, children, emptyMessage }: Props) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    window.addEventListener('keydown', onKeyDown)
    closeRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previous?.focus()
    }
  }, [onClose])

  const hasData = !!data && Object.keys(data).length > 0
  const modal = (
    <div className="workflow-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="workflow-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="workflow-modal-header">
          <div>
            <span className="drawer-kicker">WORKFLOW OUTPUT</span>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button ref={closeRef} type="button" className="workflow-modal-close" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </header>
        {actions ? <div className="workflow-modal-actions">{actions}</div> : null}
        <div className="workflow-modal-body">
          {hasData
            ? <WorkflowFields data={data} />
            : <p className="workflow-empty">{emptyMessage ?? 'Aucune donnée reçue pour le moment.'}</p>}
          {children}
        </div>
      </section>
    </div>
  )
  return createPortal(modal, document.body)
}
