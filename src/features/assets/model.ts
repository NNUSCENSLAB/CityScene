import { effectiveOutputs } from '../tasks/domain/model'
import type { Database, Element, Task, Version } from '../tasks/domain/model'

export interface DatasetAsset { id: string; task: Task; versions: Version[]; latest: Version; name: string }
export function datasetAssets(db: Database): DatasetAsset[] {
  return db.tasks.filter(task => task.versions.length).map(task => {
    const versions = [...task.versions].sort((a, b) => b.number - a.number)
    return { id: task.datasetId, task, versions, latest: versions[0]!, name: versions[0]!.plan.taskInfo.name }
  }).sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt) || a.id.localeCompare(b.id))
}
export function filterAssets(assets: DatasetAsset[], search = '', element = '', region = '') {
  return assets.filter(asset => asset.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && (!element || Boolean(asset.latest.components[element as Element])) && (!region || asset.latest.plan.region === region))
}
export function selectedAssetVersion(asset: DatasetAsset | undefined, versionId: unknown) {
  if (!asset) return undefined
  return versionId === undefined ? asset.latest : typeof versionId === 'string' ? asset.versions.find(version => version.id === versionId) : undefined
}
export function productionRun(asset: DatasetAsset, version: Version) {
  if (!asset.versions.some(item => item.id === version.id && item.runId === version.runId)) return undefined
  return asset.task.runs.find(run => run.id === version.runId && run.versionId === version.id && run.disposition === 'confirmed' && Object.entries({ ...version.intermediates, ...version.components }).every(([key, reference]) => effectiveOutputs(run)[key as Element] === reference))
}
export function sampleSignature(version: Version) {
  const p = version.plan
  try {
    return JSON.stringify({ name: p.taskInfo.name, region: p.region, boundary: p.boundary, crs: p.crs, period: p.period, resolution: p.resolution,
      targets: [...p.targets].sort(), components: Object.keys(version.components).sort(), dependencyVersion: p.dependencyVersion,
      configs: Object.keys(p.configs).sort().map(key => { const c = p.configs[key as Element]!; return [key, c.serviceId, c.source, c.precision, JSON.parse(c.raw)] }),
      conflict: version.conflict, quality: version.quality, reports: version.reports ?? {} })
  } catch { return '' }
}
export const formatAssetDate = (value: string) => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
export const formatBytes = (value?: number) => value === undefined ? '—' : value < 1024 ? `${value} B` : `${(value / 1024).toFixed(1)} KB`
