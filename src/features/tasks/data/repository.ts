import { effectiveOutputs, clone, elements, generationElements, processingResults, seededDatabase, synchronizePlan, touchPlan, validProcessingResults, workingRun } from '../domain/model'
import type { Database, Task } from '../domain/model'
export const STORAGE_KEY = 'cityscene.tasks.v1'
export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
export function readDatabase(raw: string): Database {
  const db = JSON.parse(raw) as Database
  if (!db || db.schemaVersion !== 1 || !Array.isArray(db.tasks)) throw new Error('任务存储格式不兼容')
  const ids = new Set<string>(); const datasets = new Set<string>()
  for (const task of db.tasks) {
    if (!task || typeof task.id !== 'string' || typeof task.datasetId !== 'string' || typeof task.name !== 'string' || ids.has(task.id) || datasets.has(task.datasetId) || !task.plan || !Array.isArray(task.runs) || !Array.isArray(task.versions)) throw new Error('任务存储结构损坏')
    ids.add(task.id); datasets.add(task.datasetId)
    // Add metadata for legacy records without rewriting their generation inputs or history.
    if (task.description === undefined) task.description = ''
    if (typeof task.description !== 'string') throw new Error('任务描述存储结构损坏')
    const plans = [task.plan, ...task.runs.map(r => r.snapshot), ...task.versions.map(v => v.plan)]
    for (const plan of plans) {
      if (plan && plan.taskInfo === undefined) plan.taskInfo = { name: task.name, description: task.description }
      if (plan?.dependencyVersion !== undefined && plan.dependencyVersion !== 2) throw new Error('依赖模型版本不兼容')
      if (!plan?.taskInfo || typeof plan.taskInfo.name !== 'string' || typeof plan.taskInfo.description !== 'string') throw new Error('任务信息存储结构损坏')
      if (!plan || !Array.isArray(plan.targets) || !plan.targets.length || plan.targets.some(e => !elements.includes(e)) || !plan.configs || !plan.positions || !Array.isArray(plan.issues) || !Array.isArray(plan.references) || typeof plan.region !== 'string' || typeof plan.boundary !== 'string' || typeof plan.crs !== 'string' || typeof plan.period !== 'string' || !Number.isFinite(plan.revision) || !plan.baseComponents) throw new Error('方案存储结构损坏')
      for (const e of [...new Set([...generationElements(plan), ...Object.keys(plan.configs)])]) { if (!elements.includes(e as typeof elements[number])) throw new Error('未知配置要素'); const cfg = plan.configs[e as typeof elements[number]]; if (!cfg || typeof cfg.raw !== 'string' || typeof cfg.source !== 'string' || typeof cfg.serviceId !== 'string' || typeof cfg.reuse !== 'boolean' || !Number.isFinite(cfg.precision)) throw new Error('节点配置存储结构损坏') }
      for (const position of Object.values(plan.positions)) if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) throw new Error('画布布局存储结构损坏')
    }
    if (new Set(task.runs.map(r => r.id)).size !== task.runs.length || new Set(task.versions.map(v => v.id)).size !== task.versions.length) throw new Error('执行或版本标识重复')
    for (const run of task.runs) if (!run.id || !['待执行', '运行中', '等待交互', '已暂停', '执行成功', '执行失败', '已取消'].includes(run.status) || !['open', 'confirmed', 'discarded'].includes(run.disposition) || !Array.isArray(run.nodes) || !Array.isArray(run.interactions) || !run.outputs || run.nodes.some(n => !n.id || !['等待上游', '待执行', '运行中', '待交互', '已暂停', '成功', '失败', '已取消'].includes(n.status) || !Array.isArray(n.deps) || !Array.isArray(n.logs) || !Number.isInteger(n.attempt) || n.deps.some(dep => !run.nodes.some(x => x.id === dep))) || run.interactions.some(i => !run.nodes.some(n => n.id === i.nodeId) || !Array.isArray(i.options))) throw new Error('执行记录损坏')
    for (const run of task.runs) for (const node of run.nodes) if (node.inputs && (typeof node.inputs !== 'object' || Array.isArray(node.inputs) || Object.entries(node.inputs).some(([key, ref]) => !elements.includes(key as typeof elements[number]) || typeof ref !== 'string'))) throw new Error('上游成果引用损坏')
    for (const run of task.runs) if (run.processing !== undefined && !validProcessingResults(run.processing)) throw new Error('批次处理状态或报告引用损坏')
    if (task.currentRunId && !task.runs.some(r => r.id === task.currentRunId)) throw new Error('当前批次引用已失效')
    for (const version of task.versions) if (!version.id || !version.components || !task.runs.some(r => r.id === version.runId && r.versionId === version.id)) throw new Error('版本来源引用已失效')
    for (const version of task.versions) {
      // A successful historical workflow is not evidence of manual conflict resolution.
      if (version.conflict === undefined) version.conflict = '未检测'
      if (!validProcessingResults(processingResults(undefined, version))) throw new Error('版本处理状态或报告引用损坏')
    }
    if (!task.archived && !workingRun(task) && (task.draftDirty || !task.versions.length) && synchronizePlan(task.plan)) { touchPlan(task.plan); task.draftDirty = true }
  }
  if (db.conflicts !== undefined) {
    const c=db.conflicts
    if(c.schemaVersion!==1 || !Array.isArray(c.detections) || !Array.isArray(c.resolutions)) throw new Error('冲突记录格式损坏')
    const ids=new Set<string>()
    for(const d of c.detections){
      if(!d || typeof d.id!=='string' || ids.has(d.id) || !d.source || !db.tasks.some(t=>t.id===d.source.taskId&&t.datasetId===d.source.datasetId) || Boolean(d.source.runId)===Boolean(d.source.versionId) || typeof d.revision!=='string' || !d.plan || !d.refs || !Array.isArray(d.rules) || !Array.isArray(d.selectedRules) || !Array.isArray(d.objects) || !['待执行','检测中','待确认','已完成','失败'].includes(d.status) || !Number.isInteger(d.attempt)) throw new Error('检测记录损坏')
      ids.add(d.id)
      for(const o of d.objects) if(o.metrics!==undefined && (!Array.isArray(o.metrics)||o.metrics.some(m=>!m.name||typeof m.unit!=='string'||!Number.isFinite(m.before)||!Number.isFinite(m.expected)||m.after!==undefined&&!Number.isFinite(m.after)||!['几何计算','场景设定'].includes(m.origin)))) throw new Error('冲突参数记录损坏')
      if(d.objects.some(o=>!o.id || !Array.isArray(o.elements) || o.elements.some(e=>!elements.includes(e)) || !['严重','一般','轻微'].includes(o.severity) || !['待处理','处理中','已处理','处理失败'].includes(o.state) || !Number.isInteger(o.attempts) || !Array.isArray(o.related))) throw new Error('冲突对象损坏')
    }
    const resolutionIds=new Set<string>()
    for(const r of c.resolutions){if(!r || resolutionIds.has(r.id) || !ids.has(r.detectionId) || !db.tasks.some(t=>t.runs.some(run=>run.id===r.runId)) || !['消解中','复检中','已完成','处理失败','已放弃'].includes(r.status)) throw new Error('消解记录损坏');resolutionIds.add(r.id)}
  }
  for(const task of db.tasks) for(const run of task.runs) {
    if(run.kind!==undefined&&!['generation','coordination'].includes(run.kind))throw new Error('批次类型损坏')
    if(run.adjustment && (!run.adjustment.id || !['processing','failed','complete'].includes(run.adjustment.status) || !Array.isArray(run.adjustment.lineage) || !validProcessingResults(run.adjustment.before)))throw new Error('调整成果记录损坏')
    effectiveOutputs(run)
    if(run.kind==='coordination' && !task.versions.some(v=>v.id===run.snapshot.baseVersionId))throw new Error('协调基础版本失效')
  }
  if (db.quality !== undefined) {
    const quality=db.quality
    if(quality.schemaVersion!==1||!Array.isArray(quality.evaluations))throw Error('质量记录格式损坏')
    const qualityIds=new Set<string>()
    for(const a of quality.evaluations){
      const task=db.tasks.find(t=>t.id===a?.source?.taskId&&t.datasetId===a?.source?.datasetId)
      if(!a||typeof a.id!=='string'||qualityIds.has(a.id)||!task||Boolean(a.source.runId)===Boolean(a.source.versionId)||a.source.versionId&&!task.versions.some(v=>v.id===a.source.versionId)||a.source.runId&&!task.runs.some(r=>r.id===a.source.runId)||typeof a.revision!=='string'||!a.refs||!a.plan||!Array.isArray(a.metrics)||!['评估中','已完成','评估失败','已取消','来源失效'].includes(a.status)||!['standard','low','timeout','missing','empty'].includes(a.scenario)||!Number.isInteger(a.attempt)||a.attempt<1||!Number.isFinite(Date.parse(a.createdAt))||!a.profile||a.profile.id!=='quality-default-v1'||a.profile.semanticWeight!==.5||a.profile.relationWeight!==.5||a.profile.threshold!==80||a.profile.layerThreshold!==80)throw Error('质量评估记录损坏')
      qualityIds.add(a.id)
      const metricIds=new Set<string>()
      for(const metric of a.metrics){
        if(!metric||typeof metric.id!=='string'||metricIds.has(metric.id)||!metric.name||!['语义层次','关系层次'].includes(metric.layer)||!['不适用','缺少输入','待评估','评估中','已完成','执行失败','样本不足'].includes(metric.state)||!Array.isArray(metric.elements)||metric.elements.some(e=>!elements.includes(e))||!Array.isArray(metric.requiredInputs)||!Array.isArray(metric.problems)||metric.unit!=='%'||!Number.isFinite(metric.threshold)||metric.threshold<0||metric.threshold>100||typeof metric.blocking!=='boolean'||!Number.isInteger(metric.attempts)||metric.attempts<0)throw Error('质量指标损坏')
        metricIds.add(metric.id)
        if(metric.total!==undefined&&(!Number.isInteger(metric.total)||metric.total<0||!Number.isInteger(metric.passed)||metric.passed!<0||metric.passed!>metric.total))throw Error('质量统计损坏')
        if(metric.state==='已完成'&&(!metric.total||metric.score!==metric.passed!/metric.total*100))throw Error('质量评分与统计不一致')
        if(metric.score!==undefined&&(!Number.isFinite(metric.score)||metric.score<0||metric.score>100))throw Error('质量评分损坏')
      }
      if(a.summary&&(!['评估通过','评估未通过','评估不完整','局部评估'].includes(a.summary.conclusion)||!Number.isFinite(a.summary.coverage)||a.summary.coverage<0||a.summary.coverage>1||[a.summary.semantic,a.summary.relation,a.summary.score].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0||v>100))))throw Error('质量汇总损坏')
      if(a.status==='已完成'&&(!a.summary||!a.report||!Number.isFinite(Date.parse(a.completedAt??''))||!validProcessingResults({conflict:'未检测',quality:'未评估',reports:{quality:a.report}})))throw Error('质量报告损坏')
    }
    for(const task of db.tasks)for(const run of task.runs)if(run.qualityEvaluationId&&!quality.evaluations.some(a=>a.id===run.qualityEvaluationId&&a.source.runId===run.id&&a.source.taskId===task.id&&a.status==='评估中'))throw Error('当前质量评估引用损坏')
  } else if(db.tasks.some(t=>t.runs.some(r=>r.qualityEvaluationId)))throw Error('当前质量评估记录缺失')
  return db
}
export function createRepository(storage: StoragePort, seed: () => Database = seededDatabase) {
  let state: Database = { schemaVersion: 1, tasks: [] }; let error = ''; let blocked = false; let pending: Database | undefined
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(fn => fn())
  try { const raw = storage.getItem(STORAGE_KEY); state = raw === null ? seed() : readDatabase(raw); if (raw === null) storage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch (cause) { error = `任务存储读取失败：${(cause as Error).message}`; blocked = true }
  return {
    get state() { return state }, get error() { return error }, get blocked() { return blocked }, get pending() { return pending },
    subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn) },
    transact<T>(update: (db: Database) => T): T {
      if (blocked) throw new Error(error || '任务存储已锁定，请重新加载')
      const next = clone(state); const result = update(next)
      if (JSON.stringify(next) === JSON.stringify(state)) return result
      try { storage.setItem(STORAGE_KEY, JSON.stringify(next)) }
      catch { pending = next; error = '保存失败，当前变更已暂存；请重试保存'; notify(); throw new Error(error) }
      state = next; pending = undefined; error = ''; notify(); return result
    },
    retrySave() { if (!pending || blocked) return; try { storage.setItem(STORAGE_KEY, JSON.stringify(pending)); state = pending; pending = undefined; error = ''; notify() } catch { throw new Error('保存仍然失败，请检查浏览器存储空间') } },
    conflict() { blocked = true; error = '任务已在其他标签页更新，请重新加载'; notify() },
    reset() { const next = seed(); storage.setItem(STORAGE_KEY, JSON.stringify(next)); state = next; pending = undefined; error = ''; blocked = false; notify() },
  }
}
export function requireTask(db: Database, id: string): Task { const task = db.tasks.find(t => t.id === id); if (!task) throw new Error('任务不存在'); return task }
