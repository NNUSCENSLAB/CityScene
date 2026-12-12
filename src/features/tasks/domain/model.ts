import defaultWorkflow from './default-workflow.json'
import type { QualityStore } from '../../quality/types'
import type { ConflictStore } from '../../conflicts/types'
import type { FeatureCollection, Geometry } from 'geojson'
export const elements = ['terrain', 'river', 'lake', 'farmland', 'grass', 'trees', 'population', 'vehicles', 'bicycles'] as const
export type Element = typeof elements[number]
export const elementNames: Record<Element, string> = { terrain: '地形', river: '河流', lake: '湖泊', farmland: '田地', grass: '草地', trees: '树木', population: '人流', vehicles: '机动车流', bicycles: '非机动车流' }
export const elementDependencies: Record<Element, readonly Element[]> = {
  terrain: [], river: ['terrain'], lake: ['terrain'], farmland: ['terrain', 'river'], grass: ['terrain', 'river'], trees: ['terrain', 'river'], population: [], vehicles: [], bicycles: [],
}
export function requiredElements(targets: readonly Element[]): Element[] {
  const needed = new Set<Element>()
  const include = (element: Element) => { if (needed.has(element)) return; needed.add(element); for (const parent of elementDependencies[element]) include(parent) }
  targets.forEach(include); return elements.filter(e => needed.has(e))
}
export function generationElements(plan: Plan): Element[] { return plan.dependencyVersion === 2 ? requiredElements(plan.targets) : [...plan.targets] }
export function generationDependencies(plan: Plan, element: Element): readonly Element[] {
  if (plan.dependencyVersion === 2) return elementDependencies[element]
  const source = plan.configs[element]?.source
  return source?.startsWith('node:') && elements.includes(source.slice(5) as Element) ? [source.slice(5) as Element] : []
}
function newConfig(element: Element): Config {
  return { serviceId: services[element].id, raw: '', precision: 10, source: services[element].input === 'dem' ? 'node:terrain' : services[element].input ? `asset:${services[element].input}` : '', reuse: false }
}
export function synchronizePlan(plan: Plan): boolean {
  const before = JSON.stringify({ version: plan.dependencyVersion, configs: plan.configs })
  const legacy = plan.dependencyVersion !== 2; plan.dependencyVersion = 2
  const needed = requiredElements(plan.targets)
  for (const e of needed) { if (!plan.configs[e]) plan.configs[e] = newConfig(e); if (services[e].input === 'dem') plan.configs[e]!.source = 'node:terrain'; if (legacy) plan.configs[e]!.reuse = false }
  for (const e of elements) if (!needed.includes(e)) delete plan.configs[e]
  return before !== JSON.stringify({ version: plan.dependencyVersion, configs: plan.configs })
}
export const taskStatuses = ['待配置', '待生成', '生成中', '待交互', '已暂停', '执行失败', '待确认', '已完成', '已归档'] as const
export type TaskStatus = typeof taskStatuses[number]
export type NodeStatus = '等待上游' | '待执行' | '运行中' | '待交互' | '已暂停' | '成功' | '失败' | '已取消'
export type RunStatus = '待执行' | '运行中' | '等待交互' | '已暂停' | '执行成功' | '执行失败' | '已取消'
export interface Service { id: string; element: Element; name: string; input?: 'dem' | 'roads'; format: string }
export const services: Record<Element, Service> = Object.fromEntries(elements.map(element => [element, {
  id: `${element}-standard`, element, name: `${elementNames[element]}生成服务`,
  input: ['river', 'lake'].includes(element) ? 'dem' : ['vehicles', 'bicycles'].includes(element) ? 'roads' : undefined,
  format: element === 'terrain' ? 'GeoTIFF' : 'GeoJSON',
}])) as Record<Element, Service>
export const resources = [
  { id: 'asset:dem', name: '南京区域 DEM', type: 'dem', version: 'V1', crs: 'EPSG:4490' },
  { id: 'asset:shenzhen-roads', name: '深圳 OSM 路网', type: 'roads', version: '2026-12-12', crs: 'EPSG:4326' },
  { id: 'asset:nanjing-roads', name: '南京 OSM 路网', type: 'roads', version: '2026-12-11', crs: 'EPSG:4326' },
  { id: 'asset:roads', name: '南京基础路网', type: 'roads', version: 'V1', crs: 'EPSG:4490' },
] as const
export interface Config { serviceId: string; raw: string; source: string; precision: number; reuse: boolean }
export interface Issue { nodeId: string; message: string; severity: 'error' | 'warning' }
export interface Plan {
  sampleDataset?: 'nanjing-osm' | 'shenzhen-osm'; dependencyVersion?: 2; taskInfo: { name: string; description: string }; revision: number; checkedRevision: number; region: string; boundary: string; crs: string; period: string;
  resolution: number; targets: Element[]; references: string[]; configs: Partial<Record<Element, Config>>;
  baseVersionId?: string; baseComponents: Partial<Record<Element, string>>; issues: Issue[];
  positions: Record<string, { x: number; y: number }>; viewport?: { x: number; y: number; zoom: number };
}
export interface ExecutionNode { id: string; name: string; deps: string[]; status: NodeStatus; attempt: number; inputs?: Partial<Record<Element, string>>; dueAt?: number; output?: string; error?: string; logs: string[] }
export interface Interaction { id: string; nodeId: string; reason: string; options: string[]; choice?: string; handledAt?: string }
export interface Run {
  id: string; number: number; type: '初次生成' | '增量生成' | '冲突协调'; kind?: 'generation' | 'coordination'; createdAt: string; snapshot: Plan; nodes: ExecutionNode[];
  status: RunStatus; interactions: Interaction[]; outputs: Partial<Record<Element, string>>;
  scenario: 'success' | 'interaction' | 'failure'; disposition: 'open' | 'confirmed' | 'discarded';
  qualityEvaluationId?: string; adjustment?: Adjustment; versionId?: string; command?: 'pause' | 'cancel'; commandAt?: number; processing?: ProcessingResults;
}
export const conflictStatuses = ['未检测', '待消解', '消解中', '已消解', '无冲突'] as const
export const qualityStatuses = ['未评估', '评估中', '评估通过', '评估未通过'] as const
export interface ReportReference { id: string; name: string; createdAt: string }
export interface ProcessingResults { conflict: typeof conflictStatuses[number]; quality: typeof qualityStatuses[number]; reports: Partial<Record<'conflicts' | 'quality', ReportReference>> }
export interface Version { id: string; number: number; runId: string; createdAt: string; note: string; baseVersionId?: string; components: Partial<Record<Element, string>>; intermediates?: Partial<Record<Element, string>>; conflict: typeof conflictStatuses[number]; quality: typeof qualityStatuses[number]; reports?: ProcessingResults['reports']; plan: Plan }
export function processingResults(run?: Run, version?: Version): ProcessingResults {
  return version ? { conflict: version.conflict, quality: version.quality, reports: version.reports ?? {} } : run?.processing ?? { conflict: '未检测', quality: '未评估', reports: {} }
}
export function validProcessingResults(value: ProcessingResults): boolean {
  return Boolean(value && conflictStatuses.includes(value.conflict) && qualityStatuses.includes(value.quality) && value.reports && typeof value.reports === 'object' && !Array.isArray(value.reports)
    && Object.entries(value.reports).every(([kind, report]) => ['conflicts', 'quality'].includes(kind) && report && typeof report.id === 'string' && report.id.trim() && typeof report.name === 'string' && report.name.trim() && typeof report.createdAt === 'string' && Number.isFinite(Date.parse(report.createdAt))))
}
export interface Task { id: string; datasetId: string; name: string; description: string; createdAt: string; updatedAt: string; archived: boolean; draftDirty: boolean; plan: Plan; runs: Run[]; versions: Version[]; currentRunId?: string }
export interface Database { schemaVersion: 1; tasks: Task[]; conflicts?: ConflictStore; quality?: QualityStore }
export interface Adjustment { previous?: Adjustment; id: string; detectionId: string; status: 'processing' | 'failed' | 'complete'; before: ProcessingResults; lineage: { element: Element; parent: string; reference: string; objectId: string }[] }
export function effectiveOutputs(run: Run): Partial<Record<Element, string>> {
  const adjustment = run.adjustment
  const result = adjustment?.previous ? effectiveOutputs({ ...run, adjustment: adjustment.previous }) : { ...run.outputs }
  if (!adjustment || adjustment.status !== 'complete') return result
  for (const item of adjustment.lineage) {
    if (!elements.includes(item.element) || result[item.element] !== item.parent || item.reference !== `${adjustment.id}/${item.element}/${item.objectId}`) throw new Error('调整成果来源无效')
    result[item.element] = item.reference
  }
  return result
}
export function integrated(run?: Run) { return Boolean(run && (run.kind === 'coordination' || run.nodes.find(n => n.id === 'assemble')?.status === '成功')) }
export function canConfirmRun(run: Run) { return !run.qualityEvaluationId && run.status === '执行成功' && (!run.adjustment || run.adjustment.status === 'complete') }
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
export const iso = (now = Date.now()) => new Date(now).toISOString()
let sequence = 0
export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 7)}`
export function createPlan(targets: Element[]): Plan {
  return { dependencyVersion: 2, taskInfo: { name: '', description: '' }, revision: 1, checkedRevision: 0, region: '', boundary: '', crs: 'EPSG:4490', period: '2026', resolution: 10,
    targets: [...targets], references: [], configs: Object.fromEntries(requiredElements(targets).map(e => [e, newConfig(e)])), baseComponents: {}, issues: [], positions: {} }
}
export function createTask(name: string, targets: Element[], now = Date.now()): Task {
  if (!name.trim() || name.trim().length > 80 || !targets.length || targets.some(e => !elements.includes(e)) || new Set(targets).size !== targets.length) throw new Error('填写任务名称（最多 80 字）并选择目标要素')
  const plan = createPlan(targets); plan.taskInfo.name = name.trim()
  return { id: uid('task'), datasetId: uid('dataset'), name: name.trim(), description: '', createdAt: iso(now), updatedAt: iso(now), archived: false, draftDirty: true, plan, runs: [], versions: [] }
}
export function workingRun(task: Task) { return task.runs.find(run => run.id === task.currentRunId && run.disposition === 'open') }
export function assertEditable(task: Task) { if (task.archived || workingRun(task)) throw new Error('当前任务不可修改，请先结束当前批次') }
export function touchPlan(plan: Plan) { plan.revision++; plan.checkedRevision = 0; plan.issues = [] }
export function setTargets(plan: Plan, targets: Element[]) {
  if (!targets.length || targets.some(e => !elements.includes(e))) throw new Error('至少选择一个目标要素')
  plan.targets = [...new Set(targets)]
  synchronizePlan(plan)
  touchPlan(plan)
}
export function invalidateDependents(plan: Plan, element: Element) {
  const changed = new Set<string>([element]); let added = true
  while (added) { added = false; for (const e of generationElements(plan)) { if (generationDependencies(plan, e).some(parent => changed.has(parent)) && !changed.has(e)) { changed.add(e); added = true } } }
  for (const e of generationElements(plan)) if (changed.has(e) && plan.configs[e]) plan.configs[e]!.reuse = false
  touchPlan(plan)
}
export const processingStages = [
  { id: 'conflicts', name: '冲突消解', detail: '空间关系与要素冲突' },
  { id: 'quality', name: '质量评估', detail: '完整性与一致性评估' },
] as const
export function processingStagesFor(run?: Run): { id: string; name: string; detail: string }[] {
  // Historical batches retain the processing steps that actually ran.
  if (run && !run.nodes.some(n => n.id === 'conflicts') && run.nodes.some(n => n.id === 'check')) return [{ id: 'check', name: '基础检查', detail: '历史批次检查记录' }]
  // Manual stages stay on the canvas even though they are outside the automatic execution graph.
  return [...processingStages]
}
export function executionGraph(plan: Plan): { id: string; name: string; deps: string[] }[] {
  const nodes = generationElements(plan).filter(e => !plan.configs[e]?.reuse).map(e => ({
    id: e, name: `${elementNames[e]}生成`, deps: generationDependencies(plan, e).filter(parent => !plan.configs[parent]?.reuse),
  }))
  return [...nodes, { id: 'assemble', name: '成果集成', deps: nodes.map(n => n.id) }]
}
export function validatePlan(plan: Plan): Issue[] {
  const issues: Issue[] = []; const error = (nodeId: string, message: string) => issues.push({ nodeId, message, severity: 'error' })
  if (!plan.taskInfo?.name?.trim() || plan.taskInfo.name.length > 80 || typeof plan.taskInfo.description !== 'string' || plan.taskInfo.description.length > 1000) error('task', '填写有效任务名称和描述（名称最多 80 字，描述最多 1000 字）')
  if (!plan.region.trim()) error('scene', '填写目标区域')
  const bbox = plan.boundary.split(',').map(Number)
  if (bbox.length !== 4 || bbox.some(n => !Number.isFinite(n)) || bbox[0]! >= bbox[2]! || bbox[1]! >= bbox[3]!) error('scene', '边界格式为 xmin,ymin,xmax,ymax，且最小值须小于最大值')
  if (!/^EPSG:\d+$/.test(plan.crs)) error('scene', '坐标系格式为 EPSG:编号')
  if (!plan.period.trim() || !Number.isFinite(plan.resolution) || plan.resolution <= 0) error('scene', '填写时期与有效精度')
  if (resources.some(r => r.crs !== plan.crs && (plan.references.includes(r.id) || Object.values(plan.configs).some(c => c?.source === r.id)))) issues.push({ nodeId: 'scene', message: '参考资源坐标系与场景不一致，运行前需确认坐标兼容性', severity: 'warning' })
  if (!plan.targets.length || new Set(plan.targets).size !== plan.targets.length) error('scene', '选择不重复的目标要素')
  for (const ref of plan.references) if (!resources.some(r => r.id === ref)) error('scene', '参考资源已失效')
  for (const e of generationElements(plan)) {
    const c = plan.configs[e]
    if (!c) { error(e, '缺少生成配置'); continue }
    if (c.reuse) { if (!plan.baseVersionId || !plan.baseComponents[e]) error(e, '缺少可复用的基础版本数据'); if (generationDependencies(plan, e).some(parent => !plan.configs[parent]?.reuse)) error(e, '上游已更新，当前要素不可复用'); continue }
    try { parseConfig(c.raw, e) } catch (err) { error(e, (err as Error).message) }
    if (c.serviceId !== services[e].id || !Number.isFinite(c.precision) || c.precision <= 0) error(e, '生成服务或公共参数无效')
    const input = services[e].input
    if (plan.dependencyVersion === 2 && input === 'dem') { if (c.source !== 'node:terrain') error(e, '必须使用地形生成结果') }
    else if (input) {
      const resource = resources.find(r => r.id === c.source)
      if (resource) { if (resource.type !== input) error(e, '输入资源不兼容') }
      else if (c.source === 'node:terrain' && input === 'dem' && generationElements(plan).includes('terrain')) { /* validated by graph */ }
      else error(e, '选择有效且兼容的输入来源')
    } else if (c.source) error(e, '当前服务不接受该输入连接')
  }
  const graph = executionGraph(plan); const done = new Set<string>(); const remaining = [...graph]
  while (remaining.length) { const index = remaining.findIndex(n => n.deps.every(d => done.has(d))); if (index < 0) { error('scene', '执行依赖存在循环或悬空节点'); break }; done.add(remaining.splice(index, 1)[0]!.id) }
  plan.issues = issues; plan.checkedRevision = issues.some(i => i.severity === 'error') ? 0 : plan.revision
  return issues
}
export const planReady = (plan: Plan) => plan.checkedRevision === plan.revision && !plan.issues.some(i => i.severity === 'error')
export function summarize(task: Task): TaskStatus {
  if (task.archived) return '已归档'
  const run = workingRun(task)
  if (run) { if (run.status === '已暂停') return '已暂停'; if (run.status === '执行失败') return '执行失败'; if (run.status === '执行成功') return '待确认'; if (run.status === '等待交互') return '待交互'; return '生成中' }
  if (!task.draftDirty && task.versions.length) return '已完成'
  return planReady(task.plan) ? '待生成' : '待配置'
}
export const pendingCount = (run?: Run) => run?.interactions.filter(i => !i.handledAt).length ?? 0
export function startRun(task: Task, scenario: Run['scenario'] = 'success', now = Date.now()): Run {
  if (task.archived) throw new Error('已归档任务不可执行')
  const current = workingRun(task); if (current) return current
  if (task.plan.dependencyVersion !== 2 || !planReady(task.plan)) throw new Error('请先通过方案校验')
  const snapshot = clone(task.plan)
  const run: Run = { id: uid('run'), number: task.runs.length + 1, type: snapshot.baseVersionId ? '增量生成' : '初次生成', createdAt: iso(now), snapshot,
    nodes: executionGraph(snapshot).map(n => ({ ...n, status: '等待上游', attempt: 0, logs: [] })), status: '待执行', interactions: [], outputs: {}, scenario, disposition: 'open' }
  for (const e of generationElements(snapshot)) if (snapshot.configs[e]?.reuse) run.outputs[e] = snapshot.baseComponents[e]
  task.runs.push(run); task.currentRunId = run.id; task.updatedAt = iso(now)
  return run
}
export function deliver(run: Run, nodeId: string, attempt: number, now: number): boolean {
  const node = run.nodes.find(n => n.id === nodeId)
  if (run.disposition !== 'open' || run.status === '已取消' || run.command === 'cancel' || !node || node.status !== '运行中' || node.attempt !== attempt) return false
  if (run.scenario === 'failure' && node.attempt === 1 && node.id === run.nodes.find(n => elements.includes(n.id as Element))?.id) {
    node.status = '失败'; node.error = '生成服务连接超时'; node.logs.push(`${iso(now)} 连接超时`)
  } else if (run.scenario === 'interaction' && node.id === (run.nodes.find(n => n.id === 'river')?.id ?? run.nodes[0]?.id) && !run.interactions.some(i => i.nodeId === node.id && i.handledAt)) {
    node.status = '待交互'
    if (!run.interactions.some(i => i.nodeId === node.id && !i.handledAt)) run.interactions.push({ id: uid('interaction'), nodeId: node.id, reason: '选择候选生成方案', options: ['方案 A', '方案 B'] })
    node.logs.push(`${iso(now)} 等待候选方案确认`)
  } else {
    node.status = '成功'; node.output = `${run.id}/${node.id}/${node.attempt}`; node.logs.push(`${iso(now)} 执行成功`)
    if (elements.includes(node.id as Element)) run.outputs[node.id as Element] = node.output
  }
  delete node.dueAt
  return true
}
export function tickRun(run: Run, now: number): boolean {
  if (run.kind === 'coordination' || run.disposition !== 'open' || ['已暂停', '已取消', '执行成功'].includes(run.status)) return false
  let changed = false
  if (run.command === 'cancel') {
    if (now < (run.commandAt ?? 0)) return false
    for (const n of run.nodes) if (n.status !== '成功') { n.status = '已取消'; delete n.dueAt }
    run.status = '已取消'; run.disposition = 'discarded'; delete run.command; return true
  }
  for (const node of run.nodes) if (node.status === '运行中' && (node.dueAt ?? Infinity) <= now) changed = deliver(run, node.id, node.attempt, now) || changed
  if (run.command === 'pause') {
    if (!run.nodes.some(n => n.status === '运行中')) { run.status = '已暂停'; delete run.command; return true }
    return changed
  }
  for (const node of run.nodes) if (['等待上游', '待执行'].includes(node.status) && node.deps.every(id => run.nodes.find(n => n.id === id)?.status === '成功')) {
    if (elements.includes(node.id as Element)) {
      const parents = generationDependencies(run.snapshot, node.id as Element)
      if (parents.some(parent => !run.outputs[parent])) { node.status = '失败'; node.error = '上游生成成果缺失'; changed = true; continue }
      node.inputs = Object.fromEntries(parents.map(parent => [parent, run.outputs[parent]!]))
    }
    node.status = '运行中'; node.attempt++; node.dueAt = now + 2400; node.logs.push(`${iso(now)} 开始执行，第 ${node.attempt} 次`); changed = true
  }
  const old = run.status
  run.status = run.nodes.every(n => n.status === '成功') ? '执行成功' : run.nodes.some(n => n.status === '运行中') ? '运行中' : pendingCount(run) ? '等待交互' : run.nodes.some(n => n.status === '失败') ? '执行失败' : '运行中'
  return changed || old !== run.status
}
export function processInteraction(run: Run, id: string, choice: string, now = Date.now()) {
  if (run.disposition !== 'open' || run.status === '已取消' || run.status === '已暂停' || run.command) throw new Error('当前批次不能处理交互')
  const item = run.interactions.find(i => i.id === id); if (!item || item.handledAt || !item.options.includes(choice)) throw new Error('选择有效的待处理事项')
  const node = run.nodes.find(n => n.id === item.nodeId); if (!node || node.status !== '待交互') throw new Error('节点状态已变化')
  item.choice = choice; item.handledAt = iso(now); node.status = '成功'; node.output = `${run.id}/${node.id}/${node.attempt}`; node.logs.push(`${iso(now)} 已选择${choice}`)
  if (elements.includes(node.id as Element)) run.outputs[node.id as Element] = node.output
  tickRun(run, now)
}
export function controlRun(run: Run, action: 'pause' | 'resume' | 'cancel' | 'retry' | 'discard', now = Date.now()) {
  if (run.disposition !== 'open') throw new Error('批次已结束')
  if (action === 'discard') { if (!['执行成功', '执行失败'].includes(run.status)) throw new Error('当前批次不可放弃'); run.disposition = 'discarded'; return }
  if (action === 'cancel') { if (run.status === '执行成功') throw new Error('请确认或放弃候选成果'); run.command = 'cancel'; run.commandAt = now + 500; return }
  if (run.command) throw new Error('执行控制尚未完成')
  if (action === 'pause') { if (!['运行中', '等待交互', '待执行'].includes(run.status)) throw new Error('当前批次不可暂停'); run.command = 'pause'; run.commandAt = now; return }
  if (action === 'resume') { if (run.status !== '已暂停') throw new Error('当前批次未暂停'); run.status = '运行中'; tickRun(run, now); return }
  if (run.status !== '执行失败') throw new Error('当前批次不支持重试')
  for (const n of run.nodes) if (n.status === '失败') { n.status = '待执行'; delete n.error }
  run.status = '运行中'; tickRun(run, now)
}
export function completeness(run: Run) { return run.snapshot.targets.filter(e => !effectiveOutputs(run)[e]) }
export function confirmVersion(task: Task, run: Run, note: string, now = Date.now()): Version {
  const existing = task.versions.find(v => v.runId === run.id); if (existing) return existing
  if (task.archived || task.currentRunId !== run.id || run.disposition !== 'open' || !canConfirmRun(run) || completeness(run).length || generationElements(run.snapshot).some(e => !effectiveOutputs(run)[e]) || !run.nodes.every(n => n.status === '成功')) throw new Error('候选成果不满足保存条件')
  const outputs = effectiveOutputs(run)
  const processing = processingResults(run)
  if (!validProcessingResults(processing)) throw new Error('处理状态或报告引用无效')
  const version: Version = { id: uid('version'), number: task.versions.length + 1, runId: run.id, createdAt: iso(now), note: note.trim(), baseVersionId: run.snapshot.baseVersionId, components: Object.fromEntries(run.snapshot.targets.map(e => [e, outputs[e]!])), intermediates: Object.fromEntries(generationElements(run.snapshot).filter(e => !run.snapshot.targets.includes(e)).map(e => [e, outputs[e]!])), conflict: processing.conflict, quality: processing.quality, reports: clone(processing.reports), plan: clone(run.snapshot) }
  task.versions.push(version); run.versionId = version.id; run.disposition = 'confirmed'; task.currentRunId = undefined; task.draftDirty = false; task.updatedAt = iso(now)
  return version
}
export function incremental(task: Task, versionId: string) {
  assertEditable(task); const version = task.versions.find(v => v.id === versionId); if (!version) throw new Error('基础版本不存在')
  task.plan = clone(version.plan); task.plan.baseVersionId = version.id; task.plan.baseComponents = clone({ ...version.intermediates, ...version.components }); synchronizePlan(task.plan)
  for (const e of generationElements(task.plan)) if (task.plan.configs[e]) task.plan.configs[e]!.reuse = Boolean(task.plan.baseComponents[e]) && (version.plan.dependencyVersion === 2 || JSON.stringify(generationDependencies(version.plan, e)) === JSON.stringify(elementDependencies[e]))
  for (const e of generationElements(task.plan)) if (generationDependencies(task.plan, e).some(parent => !task.plan.configs[parent]?.reuse)) task.plan.configs[e]!.reuse = false
  touchPlan(task.plan); task.draftDirty = true
}
export function archiveTask(task: Task) { assertEditable(task); task.archived = true; task.updatedAt = iso() }
export function seededDatabase(now = Date.now()): Database {
  const names = ['秦淮河沿岸环境构建', '江北新区自然要素构建', '城南综合环境更新', '河西滨水场景构建', '栖霞植被数据更新', '滨江交通数据更新', '仙林多要素环境构建', '老城环境数据集构建', '南部片区历史构建']
  const tasks = names.map((name, i) => {
    const targets: Element[] = i === 5 ? ['vehicles', 'bicycles'] : i === 4 ? ['trees', 'grass'] : ['terrain', 'river', 'vehicles']
    const task = createTask(name, targets, now - i * 3600000); task.id = `task-${String(i + 1).padStart(3, '0')}`; task.datasetId = `dataset-${i + 1}`
    if (i === 0) return task
    Object.assign(task.plan, { region: '南京市', boundary: '118.6,31.9,119.0,32.2', references: resources.map(r => r.id) })
    for (const e of generationElements(task.plan)) { const c = task.plan.configs[e]!; c.raw = template(e); if (e === 'river') c.source = 'node:terrain' }
    validatePlan(task.plan)
    const finish = (run: Run) => { let time = now; for (let count = 0; count < 30 && run.status !== '执行成功'; count++) { tickRun(run, time); time += 3000 } }
    if ([2, 4, 5, 7, 8].includes(i)) { const old = startRun(task, 'success', now); finish(old); confirmVersion(task, old, '基础版本', now); if (i >= 7) { task.archived = i === 8; return task }; incremental(task, task.versions[0]!.id); for (const e of generationElements(task.plan)) task.plan.configs[e]!.reuse = false; validatePlan(task.plan) }
    if (i === 1) return task
    const run = startRun(task, i === 3 ? 'interaction' : i === 5 ? 'failure' : 'success', now)
    if (i === 6) finish(run)
    else if (i === 3 || i === 5) { let time = now; for (let k = 0; k < 8; k++) { tickRun(run, time); time += 3000 } }
    else { tickRun(run, now); for (const n of run.nodes) if (n.dueAt) n.dueAt = now + 60000; if (i === 4) { for (const n of run.nodes) { if (n.status === '运行中') { n.status = '成功'; n.output = `${run.id}/${n.id}/1`; if (elements.includes(n.id as Element)) run.outputs[n.id as Element] = n.output; delete n.dueAt } }; run.status = '已暂停' } }
    return task
  })
  return { schemaVersion: 1, tasks }
}

export const elementGroups = [
  { name: '自然', groups: [{ name: '', elements: ['terrain'] }, { name: '水文', elements: ['river', 'lake'] }, { name: '植被', elements: ['trees', 'farmland', 'grass'] }] },
  { name: '人文', groups: [{ name: '', elements: ['population', 'vehicles', 'bicycles'] }] },
] as const
export type SpatialData = FeatureCollection<Geometry, Record<string, unknown>>
export interface TerrainSettings {
  kind: 'terrain'; base: { name: string; minimumElevation: number; maximumElevation: number };
  sketch: SpatialData; diffusion: { model: string; steps: number; guidance: number; seed: number; sampler: 'DDIM' | 'Euler' };
}
export interface RiverSettings { kind: 'river'; name: string; centerline: SpatialData; widthSamples: SpatialData; depthSamples: SpatialData; smoothing: number; seed: number }
export interface GenericSettings { kind: 'generic'; name: string; constraints: SpatialData; density: number; seed: number }
export type GenerationSettings = TerrainSettings | RiverSettings | GenericSettings
export const emptySpatial = (): SpatialData => ({ type: 'FeatureCollection', features: [] })
export function defaultSettings(element: Element, demo = false): GenerationSettings {
  const line = (points: number[][], properties: Record<string, unknown> = {}): SpatialData => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: points } }] })
  if (element === 'terrain') return { kind: 'terrain', base: { name: '特征草图地形', minimumElevation: 0, maximumElevation: 300 },
    sketch: demo ? { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { kind: 'ridge', elevation: 240 }, geometry: { type: 'LineString', coordinates: [[118.66, 31.96], [118.73, 32.05], [118.83, 32.12], [118.94, 32.15]] } },
      { type: 'Feature', properties: { kind: 'valley', elevation: 40 }, geometry: { type: 'LineString', coordinates: [[118.65, 32.12], [118.74, 32.08], [118.82, 32.02], [118.95, 31.96]] } },
    ] } : emptySpatial(), diffusion: { model: 'terrain-sketch-diffusion-v1', steps: 50, guidance: 7.5, seed: 42, sampler: 'DDIM' } }
  if (element === 'river') return { kind: 'river', name: '河道约束生成',
    centerline: demo ? line([[118.66, 32.14], [118.74, 32.08], [118.82, 32.02], [118.94, 31.96]]) : emptySpatial(),
    widthSamples: demo ? { type: 'FeatureCollection', features: [[118.74, 32.08, 35], [118.82, 32.02, 48]].map(([x, y, width]) => ({ type: 'Feature' as const, properties: { width }, geometry: { type: 'Point' as const, coordinates: [x!, y!] } })) } : emptySpatial(),
    depthSamples: demo ? { type: 'FeatureCollection', features: [[118.74, 32.08, 3.5], [118.82, 32.02, 5]].map(([x, y, depth]) => ({ type: 'Feature' as const, properties: { depth }, geometry: { type: 'Point' as const, coordinates: [x!, y!] } })) } : emptySpatial(), smoothing: 0.5, seed: 42 }
  return { kind: 'generic', name: `${elementNames[element]}生成`, constraints: emptySpatial(), density: 1, seed: 42 }
}
function object(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}必须为对象`)
  return value as Record<string, unknown>
}
function finite(value: unknown, label: string, min: number, max: number, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new Error(`${label}须为 ${min} 至 ${max} 的${integer ? '整数' : '数值'}`)
}
function textField(value: unknown, label: string, max = 200) { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label}不能为空且最多 ${max} 字`) }
export function validateSpatial(value: unknown, label: string, types?: string[], property?: 'width' | 'depth'): SpatialData {
  const data = object(value, label)
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) || data.features.length > 5000) throw new Error(`${label}须为 GeoJSON FeatureCollection，最多 5000 个要素`)
  const validatePosition = (position: unknown) => {
    if (!Array.isArray(position) || position.length < 2 || position.length > 3) throw new Error(`${label}包含无效坐标`)
    finite(position[0], '经度', -180, 180); finite(position[1], '纬度', -85.05112878, 85.05112878)
    if (position.length === 3) finite(position[2], '高程', -12000, 100000)
  }
  const line = (value: unknown, ring = false) => {
    if (!Array.isArray(value) || value.length < (ring ? 4 : 2)) throw new Error(`${label}线段或环的坐标数量不足`)
    value.forEach(validatePosition)
    if (ring && JSON.stringify(value[0]) !== JSON.stringify(value.at(-1))) throw new Error(`${label}多边形环必须闭合`)
  }
  const polygon = (value: unknown) => { if (!Array.isArray(value) || !value.length) throw new Error(`${label}缺少多边形环`); value.forEach(r => line(r, true)) }
  for (const feature of data.features) {
    const f = object(feature, label); const g = object(f.geometry, `${label}几何`); const props = f.properties === null ? {} : object(f.properties, `${label}属性`)
    if (f.type !== 'Feature' || (types && !types.includes(String(g.type)))) throw new Error(`${label}的几何类型不符合要求`)
    switch (g.type) {
      case 'Point': validatePosition(g.coordinates); break
      case 'LineString': line(g.coordinates); break
      case 'Polygon': polygon(g.coordinates); break
      case 'MultiPoint': case 'MultiLineString': case 'MultiPolygon':
        if (!Array.isArray(g.coordinates) || !g.coordinates.length) throw new Error(`${label}缺少坐标`)
        g.coordinates.forEach(g.type === 'MultiPoint' ? validatePosition : g.type === 'MultiLineString' ? c => line(c) : polygon); break
      default: throw new Error(`${label}不支持该几何类型`)
    }
    if (property) { finite(props[property], `${label} properties.${property}（米）`, 0.001, 100000) }
    if (props.elevation !== undefined) finite(props.elevation, '草图高程', -12000, 100000)
  }
  const normalized = clone(value as SpatialData)
  for (const feature of normalized.features) feature.properties ??= {}
  return normalized
}
export function parseSpatial(raw: string, label: string, types?: string[], property?: 'width' | 'depth') {
  if (new TextEncoder().encode(raw).length > 1048576) throw new Error('空间配置文件不能超过 1 MiB')
  let value: unknown; try { value = JSON.parse(raw) } catch { throw new Error(`${label}不是有效的 JSON`) }
  return validateSpatial(value, label, types, property)
}
export function validateSettings(value: unknown, element: Element): GenerationSettings {
  const settings = clone(object(value, '生成配置'))
  if (element === 'terrain') {
    if (settings.kind !== 'terrain') throw new Error('地形配置类型不匹配')
    const base = object(settings.base, '地形基础信息'); textField(base.name, '地形名称'); finite(base.minimumElevation, '最低高程', -12000, 100000); finite(base.maximumElevation, '最高高程', -12000, 100000)
    if (Number(base.minimumElevation) >= Number(base.maximumElevation)) throw new Error('最高高程须大于最低高程')
    const sketch = validateSpatial(settings.sketch, '特征草图', ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'Point', 'MultiPoint'])
    settings.sketch = sketch
    if (!sketch.features.length) throw new Error('导入地形特征草图')
    const d = object(settings.diffusion, '扩散参数'); textField(d.model, '模型标识'); finite(d.steps, '扩散步数', 1, 1000, true); finite(d.guidance, '引导强度', 0, 50); finite(d.seed, '随机种子', 0, 2147483647, true)
    if (!['DDIM', 'Euler'].includes(String(d.sampler))) throw new Error('选择有效的采样器')
  } else if (element === 'river') {
    if (settings.kind !== 'river') throw new Error('河流配置类型不匹配')
    textField(settings.name, '河流配置名称'); finite(settings.smoothing, '平滑系数', 0, 1); finite(settings.seed, '随机种子', 0, 2147483647, true)
    for (const [key, label, types, property] of [['centerline', '河流中心线', ['LineString', 'MultiLineString'], undefined], ['widthSamples', '水宽采样点', ['Point'], 'width'], ['depthSamples', '水深采样点', ['Point'], 'depth']] as const) {
      const spatial = validateSpatial(settings[key], label, [...types], property)
      if (!spatial.features.length) throw new Error(`导入${label}`)
      settings[key] = spatial
    }
  } else {
    if (settings.kind !== 'generic') throw new Error('要素配置类型不匹配')
    textField(settings.name, '配置名称'); finite(settings.density, '密度系数', 0.001, 10000); finite(settings.seed, '随机种子', 0, 2147483647, true); settings.constraints = validateSpatial(settings.constraints, '空间约束')
  }
  return settings as unknown as GenerationSettings
}
export function serializeConfig(element: Element, precision: number, settings: GenerationSettings) {
  return JSON.stringify({ schemaVersion: 2, element, serviceId: services[element].id, parameters: { precision }, settings }, null, 2)
}
export function template(element: Element, plan?:Plan) {
  const example=plan?.sampleDataset==='shenzhen-osm'&&plan.crs==='EPSG:4326'&&JSON.stringify(plan.boundary.split(',').map(Number))===JSON.stringify([114.02,22.5,114.18,22.63])?defaultWorkflow.generators.find(g=>g.element===element):undefined
  return example?JSON.stringify(example.configuration):serializeConfig(element, 10, defaultSettings(element, true))
}
export function parseConfig(raw: string, element: Element): { precision: number; settings: GenerationSettings } {
  if (new TextEncoder().encode(raw).length > 1048576) throw new Error('配置文件不能超过 1 MiB')
  let data: unknown; try { data = JSON.parse(raw) } catch { throw new Error('配置不是有效的 JSON') }
  const value = object(data, '配置')
  if (![1, 2].includes(value.schemaVersion as number) || value.element !== element || value.serviceId !== services[element].id) throw new Error('配置版本、要素或生成服务不匹配')
  const precision = object(value.parameters, 'parameters').precision; finite(precision, 'parameters.precision', 0.001, 100000)
  return { precision: precision as number, settings: value.schemaVersion === 2 ? validateSettings(value.settings, element) : defaultSettings(element) }
}
export function importWorkflow(raw: string): Task {
  if (new TextEncoder().encode(raw).length > 5 * 1048576) throw new Error('工作流文件不能超过 5 MiB')
  let value: unknown; try { value = JSON.parse(raw) } catch { throw new Error('工作流不是有效的 JSON') }
  const data = object(value, '工作流')
  if (data.format !== 'cityscene-workflow' || data.schemaVersion !== 2) throw new Error('工作流格式或版本不兼容，要求 cityscene-workflow v2')
  const info = object(data.task, '任务信息'); textField(info.name, '任务名称', 80)
  if (typeof info.description !== 'string' || info.description.length > 1000) throw new Error('任务描述须为文本且最多 1000 字')
  const scene = object(data.scene, '场景信息')
  if (!Array.isArray(scene.targets) || scene.targets.some(e => !elements.includes(e)) || new Set(scene.targets).size !== scene.targets.length) throw new Error('目标要素无效或重复')
  for (const key of ['region', 'boundary', 'crs', 'period']) textField(scene[key], key)
  finite(scene.resolution, '公共精度', 0.001, 100000)
  if (!Array.isArray(data.generators) || data.generators.length !== requiredElements(scene.targets as Element[]).length) throw new Error('生成配置须完整包含目标要素及其前置依赖节点')
  const task = createTask(info.name as string, scene.targets as Element[]); task.description = info.description; task.plan.taskInfo.description = info.description
  Object.assign(task.plan, { region: scene.region, boundary: scene.boundary, crs: scene.crs, period: scene.period, resolution: scene.resolution })
  if(scene.sampleDataset!==undefined){if(!['nanjing-osm','shenzhen-osm'].includes(String(scene.sampleDataset)))throw Error('未知示例数据来源');task.plan.sampleDataset=scene.sampleDataset as Plan['sampleDataset']}
  const seen = new Set<string>()
  for (const entry of data.generators) {
    const item = object(entry, '生成节点'); const e = item.element as Element
    if (!generationElements(task.plan).includes(e) || seen.has(e) || typeof item.source !== 'string') throw new Error('生成节点要素或输入来源无效')
    if (item.dependsOn !== undefined && (!Array.isArray(item.dependsOn) || JSON.stringify([...item.dependsOn].sort()) !== JSON.stringify([...generationDependencies(task.plan, e)].sort()))) throw new Error('节点依赖与服务定义不一致')
    seen.add(e); const configRaw = JSON.stringify(item.configuration); const parsed = parseConfig(configRaw, e)
    if (object(item.configuration, '节点配置').schemaVersion !== 2) throw new Error('完整工作流要求所有节点使用 v2 配置')
    task.plan.configs[e] = { raw: configRaw, serviceId: services[e].id, precision: parsed.precision, source: item.source, reuse: false }
  }
  task.plan.references = [...new Set(generationElements(task.plan).map(e => task.plan.configs[e]!.source).filter(s => s.startsWith('asset:')))]
  const errors = validatePlan(task.plan).filter(i => i.severity === 'error')
  if (errors.length) throw new Error(errors.map(i => `${i.nodeId}: ${i.message}`).join('；'))
  return task
}
export function exportWorkflow(task: Task): string {
  const plan = clone(task.plan); const errors = validatePlan(plan).filter(i => i.severity === 'error')
  if (errors.length) throw new Error('完成节点配置并通过校验后再导出工作流')
  return JSON.stringify({ format: 'cityscene-workflow', schemaVersion: 2, task: plan.taskInfo,
    scene: { ...(plan.sampleDataset ? {sampleDataset:plan.sampleDataset}:{}), region: plan.region, boundary: plan.boundary, crs: plan.crs, period: plan.period, resolution: plan.resolution, targets: plan.targets },
    generators: generationElements(plan).map(element => { const c = plan.configs[element]!; const parsed = parseConfig(c.raw, element); validateSettings(parsed.settings, element); return { element, source: c.source, dependsOn: generationDependencies(plan, element), configuration: JSON.parse(serializeConfig(element, c.precision, parsed.settings)) } }),
  }, null, 2)
}
export function workflowTemplate() { return exportWorkflow(importWorkflow(JSON.stringify(defaultWorkflow))) }
