import { integrated, completeness, processingResults } from './model'
import type { Database } from './model'

// Resolve all three identifiers together to prevent handing off a different version.
export function resolveVersionContext(db: Database, taskId: unknown, datasetId: unknown, versionId: unknown) {
  if (typeof taskId !== 'string' || typeof datasetId !== 'string' || typeof versionId !== 'string') return undefined
  const task = db.tasks.find(item => item.id === taskId && item.datasetId === datasetId)
  const version = task?.versions.find(item => item.id === versionId)
  return task && version ? { task, version } : undefined
}

export function resolveProcessingContext(db: Database, taskId: unknown, datasetId: unknown, versionId: unknown, runId: unknown) {
  // Exactly one source: a confirmed version or the integrated candidate from a batch.
  if (versionId !== undefined && runId !== undefined) return undefined
  if (versionId !== undefined) {
    const value = resolveVersionContext(db, taskId, datasetId, versionId)
    if (!value) return undefined
    const run = value.task.runs.find(item => item.id === value.version.runId)
    return run ? { ...value, run, plan: value.version.plan, label: `V${value.version.number}`, ...processingResults(run, value.version) } : undefined
  }
  if (typeof taskId !== 'string' || typeof datasetId !== 'string' || typeof runId !== 'string') return undefined
  const task = db.tasks.find(item => item.id === taskId && item.datasetId === datasetId)
  const run = task?.runs.find(item => item.id === runId)
  if (!task || !run || task.archived || task.currentRunId !== run.id || run.disposition !== 'open' || run.status !== '执行成功' || !integrated(run) || completeness(run).length) return undefined
  return { task, run, version: undefined, plan: run.snapshot, label: `候选成果 R${String(run.number).padStart(3, '0')}`, ...processingResults(run) }
}
