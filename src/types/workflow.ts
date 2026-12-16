export type JsonRecord = Record<string, unknown>

export type WorkflowDetails = {
  session: JsonRecord | null
  acquisition: JsonRecord | null
  plan: JsonRecord | null
  validation: JsonRecord | null
  sessionStatus: string
  acquisitionStatus: string
  planStatus: string
}
