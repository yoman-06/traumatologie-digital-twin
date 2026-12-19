import type { JsonRecord } from '../types/workflow'

type Props = { data: JsonRecord }

const isRecord = (value: unknown): value is JsonRecord => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

const displayScalar = (value: unknown): string => {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value.length > 0 ? value : '—'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

const displayCompact = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(displayCompact).join(' · ')
  if (isRecord(value)) {
    return Object.entries(value).map(([key, item]) => `${key}: ${displayCompact(item)}`).join(' · ')
  }
  return displayScalar(value)
}

function FieldRow({ name, value }: { name: string; value: unknown }) {
  return <div className="workflow-field-row">
    <span className="workflow-field-name">{name}</span>
    <span className="workflow-field-value">{displayCompact(value)}</span>
  </div>
}

function FieldTable({ name, rows }: { name: string; rows: JsonRecord[] }) {
  const columns: string[] = []
  for (const row of rows) {
    for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key)
  }
  return <div className="workflow-field-group">
    <div className="workflow-field-group-name">{name}</div>
    <div className="workflow-table-wrap">
      <table className="workflow-table">
        <thead>
          <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => <tr key={rowIndex}>
            {columns.map((column) => <td key={column}>{displayCompact(row[column])}</td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>
}

function FieldGroup({ name, value }: { name: string; value: JsonRecord }) {
  return <div className="workflow-field-group">
    <div className="workflow-field-group-name">{name}</div>
    <WorkflowFields data={value} />
  </div>
}

function FieldEntry({ name, value }: { name: string; value: unknown }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <FieldRow name={name} value="—" />
    if (value.every(isRecord)) return <FieldTable name={name} rows={value} />
    return <FieldRow name={name} value={value.map(displayCompact).join(' · ')} />
  }
  if (isRecord(value)) return <FieldGroup name={name} value={value} />
  return <FieldRow name={name} value={value} />
}

export default function WorkflowFields({ data }: Props) {
  return <div className="workflow-fields">
    {Object.entries(data).map(([name, value]) => <FieldEntry key={name} name={name} value={value} />)}
  </div>
}
