import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const compile = path => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText + '\n//# sourceURL=' + new URL(path, import.meta.url).href
const url = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const defaultWorkflowURL=url('export default '+readFileSync(new URL('../src/features/tasks/domain/default-workflow.json',import.meta.url),'utf8'))
const modelURL = url(compile('../src/features/tasks/domain/model.ts').replaceAll('./default-workflow.json',defaultWorkflowURL))
const m = await import(modelURL)
const r = await import(url(compile('../src/features/tasks/data/repository.ts').replaceAll('../domain/model', modelURL)))
const ready = (targets = ['terrain', 'river', 'vehicles']) => {
  const t = m.createTask('测试任务', targets, 0)
  Object.assign(t.plan, { region: '南京', boundary: '118,31,119,32', references: ['asset:dem', 'asset:roads'] })
  for (const e of m.generationElements(t.plan)) t.plan.configs[e].raw = m.template(e)
  if (targets.includes('terrain') && targets.includes('river')) t.plan.configs.river.source = 'node:terrain'
  m.validatePlan(t.plan); assert.equal(m.planReady(t.plan), true); return t
}
const finish = (run, now = 0) => { for (let k = 0; k < 25 && run.status !== '执行成功'; k++) m.tickRun(run, now + k * 3000) }
test('initial fixtures cover nine states and persist valid references', () => {
  const db = m.seededDatabase(0)
  assert.deepEqual(db.tasks.map(m.summarize), [...m.taskStatuses])
  assert.equal(r.readDatabase(JSON.stringify(db)).tasks.length, 9)
  assert.ok(db.tasks[5].versions.length); assert.equal(db.tasks[6].versions.length, 0)
})
test('invalid creation is atomic and allocates no partial task', () => {
  assert.throws(() => m.createTask(' ', ['river'])); assert.throws(() => m.createTask('a', []))
  const t = m.createTask('a', ['river']); assert.notEqual(t.id, t.datasetId); assert.equal(t.runs.length + t.versions.length, 0)
})
test('required inputs, warnings and invalidation determine readiness', () => {
  const t = ready(); t.plan.configs.vehicles.source = ''; m.touchPlan(t.plan)
  assert.ok(m.validatePlan(t.plan).some(i => i.severity === 'error')); assert.throws(() => m.startRun(t))
  t.plan.configs.vehicles.source = 'asset:roads'; t.plan.crs = 'EPSG:4326'; const issues = m.validatePlan(t.plan)
  assert.ok(issues.some(i => i.severity === 'warning')); assert.ok(m.planReady(t.plan))
  m.touchPlan(t.plan); assert.equal(m.planReady(t.plan), false)
})
test('mandatory river dependency cannot be bypassed with a reference resource', () => {
  const t = ready(); t.plan.configs.river.source = 'asset:dem'
  assert.ok(m.validatePlan(t.plan).some(i=>i.nodeId==='river'))
  assert.deepEqual(m.executionGraph(t.plan).find(n=>n.id==='river').deps,['terrain'])
  assert.deepEqual(m.executionGraph(t.plan).find(n=>n.id==='vehicles').deps,[])
})

test('legacy positions cannot alter domain execution dependencies', () => {
  const t = ready(); const graph = m.executionGraph(t.plan); t.plan.positions.river = { x: 50, y: 600 }
  assert.deepEqual(m.executionGraph(t.plan), graph); assert.ok(m.planReady(t.plan))
})
test('configuration import validates format, element, service and size', () => {
  assert.equal(m.parseConfig(m.template('river'), 'river').precision, 10)
  for (const raw of ['{', m.template('lake'), JSON.stringify({ schemaVersion: 1, element: 'river', serviceId: 'x', parameters: { precision: 1 } }), ' '.repeat(1048577)]) assert.throws(() => m.parseConfig(raw, 'river'))
})
test('duplicate starts share one run and snapshot is immutable', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0)
  assert.equal(m.startRun(t).id, run.id); assert.equal(t.runs.length, 1)
  t.plan.region = '另一地区'; assert.equal(run.snapshot.region, '南京'); assert.throws(() => m.assertEditable(t))
})
test('DAG executes independent branches and preserves downstream waiting', () => {
  const run = m.startRun(ready(), 'success', 0); m.tickRun(run, 0)
  assert.equal(run.nodes.find(n => n.id === 'river').status, '等待上游')
  assert.equal(run.nodes.find(n => n.id === 'vehicles').status, '运行中')
  finish(run); assert.equal(run.status, '执行成功'); assert.equal(m.completeness(run).length, 0)
})
test('human wait only blocks affected branch, persists and records decision', () => {
  const t = ready()
  const run = m.startRun(t, 'interaction', 0); m.tickRun(run, 0)
  const vehicle = run.nodes.find(n => n.id === 'vehicles'); vehicle.dueAt = 12000
  m.tickRun(run, 3000); m.tickRun(run, 6000); assert.equal(m.pendingCount(run), 1); assert.equal(m.summarize(t), '生成中')
  const restored = m.clone(run); m.tickRun(restored, 7000); assert.equal(m.pendingCount(restored), 1)
  m.tickRun(run, 15000); assert.equal(m.summarize(t), '待交互')
  const item = run.interactions[0]; assert.throws(() => m.processInteraction(run, item.id, 'invalid'))
  m.processInteraction(run, item.id, '方案 A', 16000); finish(run, 16000)
  assert.equal(item.choice, '方案 A'); assert.equal(run.status, '执行成功')
  assert.equal(run.nodes.find(n => n.id === 'terrain').attempt, 1)
})
test('retry uses same inputs and retains successful outputs', () => {
  const t = ready(); const run = m.startRun(t, 'failure', 0); m.tickRun(run, 0); m.tickRun(run, 3000)
  assert.equal(run.status, '执行失败'); const output = run.outputs.vehicles; const id = run.id
  m.controlRun(run, 'retry', 4000); assert.equal(m.deliver(run, 'terrain', 1, 5000), false)
  finish(run, 5000); assert.equal(run.id, id); assert.equal(run.nodes.find(n => n.id === 'terrain').attempt, 2); assert.equal(run.outputs.vehicles, output)
})
test('pause waits for running work and resume continues without duplication', () => {
  const run = m.startRun(ready(), 'success', 0); m.tickRun(run, 0); m.controlRun(run, 'pause', 10)
  assert.equal(run.command, 'pause'); m.tickRun(run, 3000); assert.equal(run.status, '已暂停')
  assert.equal(run.nodes.find(n => n.id === 'river').status, '等待上游')
  m.controlRun(run, 'resume', 4000); finish(run, 4000); assert.equal(run.status, '执行成功'); assert.equal(run.nodes.find(n => n.id === 'terrain').attempt, 1)
})
test('cancel ignores late events, creates no version and allows new run', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0); m.tickRun(run, 0); m.controlRun(run, 'cancel', 10)
  assert.equal(run.command, 'cancel'); m.tickRun(run, 600)
  assert.equal(run.status, '已取消'); assert.equal(m.deliver(run, 'terrain', 1, 4000), false)
  assert.throws(() => m.confirmVersion(t, run, '')); assert.equal(m.summarize(t), '待生成'); assert.notEqual(m.startRun(t).id, run.id)
})
test('execution success is not confirmation; confirmation is idempotent', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0); finish(run)
  assert.equal(m.summarize(t), '待确认'); assert.equal(t.versions.length, 0)
  const v = m.confirmVersion(t, run, '首个版本', 100000)
  assert.equal(m.confirmVersion(t, run, '').id, v.id); assert.equal(t.versions.length, 1); assert.equal(v.quality, '未评估'); assert.equal(m.summarize(t), '已完成')
})
test('incomplete outputs block formal confirmation', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0); finish(run); delete run.outputs.river
  assert.deepEqual(m.completeness(run), ['river']); assert.throws(() => m.confirmVersion(t, run, ''))
})
test('discard preserves success evidence and frees occupied workspace', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0); finish(run); assert.equal(m.startRun(t).id, run.id)
  m.controlRun(run, 'discard'); assert.equal(run.status, '执行成功'); assert.equal(run.disposition, 'discarded'); assert.equal(t.versions.length, 0)
  assert.notEqual(m.startRun(t).id, run.id)
})
test('incremental retains unaffected references and immutable old versions', () => {
  const t = ready(); const run = m.startRun(t, 'success', 0); finish(run); const v1 = m.confirmVersion(t, run, 'V1'); const frozen = JSON.stringify(v1)
  m.incremental(t, v1.id); m.invalidateDependents(t.plan, 'river'); m.validatePlan(t.plan)
  const next = m.startRun(t, 'success', 200000); assert.equal(next.outputs.terrain, v1.components.terrain); finish(next, 200000)
  const v2 = m.confirmVersion(t, next, '河流更新'); assert.equal(v2.number, 2); assert.equal(v2.components.terrain, v1.components.terrain); assert.notEqual(v2.components.river, v1.components.river); assert.equal(JSON.stringify(v1), frozen)
})
test('upstream update invalidates reused downstream and preserves independent inputs', () => {
  const t = ready(); const run = m.startRun(t); finish(run); const v = m.confirmVersion(t, run, ''); m.incremental(t, v.id)
  m.invalidateDependents(t.plan, 'terrain'); assert.equal(t.plan.configs.river.reuse, false); assert.equal(t.plan.configs.vehicles.reuse, true)
})
test('archive is read-only and blocked while workspace occupied', () => {
  const t = ready(); const run = m.startRun(t); assert.throws(() => m.archiveTask(t)); m.controlRun(run, 'cancel', 0); m.tickRun(run, 1000)
  m.archiveTask(t); assert.equal(m.summarize(t), '已归档'); assert.throws(() => m.startRun(t)); assert.throws(() => m.incremental(t, 'x'))
})
test('storage seeds only once and rejects corruption without replacing original', () => {
  let raw = null; let seeded = 0; const storage = { getItem: () => raw, setItem: (_, value) => { raw = value } }
  const seed = () => { seeded++; return m.seededDatabase(0) }
  r.createRepository(storage, seed); r.createRepository(storage, seed); assert.equal(seeded, 1)
  raw = '{'; const repo = r.createRepository(storage, seed); assert.ok(repo.blocked); assert.equal(raw, '{'); assert.throws(() => repo.transact(() => {}))
})
test('failed write preserves pending data for explicit retry', () => {
  let raw = JSON.stringify({ schemaVersion: 1, tasks: [] }); let fail = true
  const storage = { getItem: () => raw, setItem: (_, value) => { if (fail) throw Error('quota'); raw = value } }
  const repo = r.createRepository(storage); assert.throws(() => repo.transact(db => db.tasks.push(m.createTask('待重试', ['river']))))
  assert.equal(repo.state.tasks.length, 0); assert.equal(repo.pending.tasks.length, 1); fail = false; repo.retrySave(); assert.equal(repo.state.tasks.length, 1)
  repo.conflict(); assert.throws(() => repo.transact(() => {}))
})
test('malformed config and execution states are rejected before UI rendering', () => {
  const db = m.seededDatabase(0); db.tasks[0].plan.configs.river.source = 42
  assert.throws(() => r.readDatabase(JSON.stringify(db)))
  const other = m.seededDatabase(0); other.tasks[3].runs[0].status = 'invalid'
  assert.throws(() => r.readDatabase(JSON.stringify(other)))
})


test('full workflow import restores task scene and structured generators without execution history', () => {
  const raw = m.workflowTemplate(); const task = m.importWorkflow(raw)
  assert.deepEqual(task.plan.targets, ['terrain','river','lake','trees','grass','population','vehicles','bicycles']); assert.ok(task.name.startsWith('深圳市')); assert.equal(task.plan.sampleDataset,'shenzhen-osm')
  assert.ok(m.planReady(task.plan)); assert.equal(task.runs.length + task.versions.length, 0)
  assert.equal(m.parseConfig(task.plan.configs.terrain.raw, 'terrain').settings.diffusion.steps, 50)
  assert.equal(m.parseConfig(task.plan.configs.river.raw, 'river').settings.widthSamples.features[0].properties.width, 35)
  assert.deepEqual(JSON.parse(m.exportWorkflow(task)), JSON.parse(raw)); assert.notEqual(m.importWorkflow(raw).id, task.id)
  const run = m.startRun(task, 'success', 0); finish(run); m.confirmVersion(task, run, 'imported'); assert.equal(task.versions.length, 1)
})
test('workflow import rejects incomplete incompatible duplicate and dangling configurations atomically', () => {
  const good = JSON.parse(m.workflowTemplate())
  for (const mutate of [d => { d.schemaVersion = 1 }, d => { d.generators.pop() }, d => { d.generators[1] = d.generators[0] }, d => { d.scene.targets.push('unknown') }, d => { d.generators[1].source = 'node:missing' }, d => { d.generators[0].configuration.settings.diffusion.steps = 0 }, d => { d.scene.boundary = 'invalid' }, d => { d.task.name = '' }, d => { d.generators[1].configuration.settings.depthSamples.features[0].properties.depth = -2 }]) {
    const changed = structuredClone(good); mutate(changed); assert.throws(() => m.importWorkflow(JSON.stringify(changed)))
  }
  assert.throws(() => m.importWorkflow('{')); assert.throws(() => m.importWorkflow(' '.repeat(5 * 1048576 + 1)))
})
test('spatial import validates coordinates geometry and physical samples', () => {
  const river = m.defaultSettings('river', true)
  assert.equal(m.validateSpatial(river.centerline, 'centerline', ['LineString']).features.length, 1)
  assert.throws(() => m.validateSpatial(river.centerline, 'width', ['Point'], 'width'))
  const point = structuredClone(river.widthSamples); point.features[0].geometry.coordinates[0] = 1000; assert.throws(() => m.validateSpatial(point, 'width'))
  const bad = structuredClone(river.depthSamples); delete bad.features[0].properties.depth; assert.throws(() => m.validateSpatial(bad, 'depth', ['Point'], 'depth'))
  assert.throws(() => m.validateSpatial({type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1]]]}}]}, 'polygon'))
  assert.throws(() => m.parseSpatial('{', 'sketch'))
})
test('terrain form parameters and spatial sketch survive serialization and freeze with runs', () => {
  const task = m.importWorkflow(m.workflowTemplate()); const cfg = task.plan.configs.terrain; const parsed = m.parseConfig(cfg.raw, 'terrain')
  parsed.settings.diffusion.steps = 80; cfg.raw = m.serializeConfig('terrain', 5, parsed.settings); cfg.precision = 5
  m.touchPlan(task.plan); m.validatePlan(task.plan); const run = m.startRun(task)
  parsed.settings.diffusion.steps = 100; assert.equal(m.parseConfig(run.snapshot.configs.terrain.raw, 'terrain').settings.diffusion.steps, 80)
  parsed.settings.sketch.features = []; assert.throws(() => m.parseConfig(m.serializeConfig('terrain', 5, parsed.settings), 'terrain'))
})
test('removing terrain as a target retains it as a required river input', () => {
  const task = m.importWorkflow(m.workflowTemplate()); m.setTargets(task.plan, ['river', 'lake'])
  assert.ok(task.plan.configs.terrain); assert.equal(task.plan.targets.includes('terrain'),false); assert.equal(task.plan.configs.river.source, 'node:terrain'); assert.ok(task.plan.configs.lake); assert.equal(m.planReady(task.plan), false)
})
test('legacy storage gains task metadata without changing frozen inputs or state', () => {
  const old = m.seededDatabase(0); const statuses = old.tasks.map(m.summarize); const raw = old.tasks[3].runs[0].snapshot.configs.river.raw
  for (const t of old.tasks) { delete t.description; for (const p of [t.plan,...t.runs.map(r=>r.snapshot),...t.versions.map(v=>v.plan)]) delete p.taskInfo }
  const next = r.readDatabase(JSON.stringify(old)); assert.deepEqual(next.tasks.map(m.summarize), statuses)
  assert.equal(next.tasks[3].runs[0].snapshot.configs.river.raw, raw); assert.equal(next.tasks[3].plan.taskInfo.name, next.tasks[3].name)
})

test('valid GeoJSON null properties are normalized without mutating the source', () => {
  const terrain = m.defaultSettings('terrain', true); terrain.sketch.features[0].properties = null
  const parsed = m.validateSettings(terrain, 'terrain'); assert.deepEqual(parsed.sketch.features[0].properties, {}); assert.equal(terrain.sketch.features[0].properties, null)
  assert.deepEqual(m.parseSpatial(JSON.stringify(terrain.sketch), 'sketch').features[0].properties, {})
})


test('automatic execution stops at integration and creates an unprocessed version', () => {
  const task = ready(); const run = m.startRun(task, 'success', 0)
  assert.deepEqual(m.executionGraph(task.plan).at(-1), {id:'assemble', name:'成果集成', deps:['terrain','river','vehicles']})
  assert.equal(run.nodes.some(n=>['conflicts','quality'].includes(n.id)),false)
  m.tickRun(run,0); m.tickRun(run,3000); m.tickRun(run,6000)
  assert.equal(run.nodes.at(-1).status,'运行中'); assert.throws(()=>m.confirmVersion(task,run,''))
  m.tickRun(run,9000); assert.equal(run.status,'执行成功')
  const version=m.confirmVersion(task,run,''); assert.equal(version.conflict,'未检测'); assert.equal(version.quality,'未评估')
  assert.deepEqual(m.processingStagesFor(run).map(n=>n.id),['conflicts','quality']); assert.deepEqual(m.processingStagesFor().map(n=>n.id),['conflicts','quality'])
})
test('legacy automatic processing keeps its actual nodes and still finishes them', () => {
  const task=ready(); const run=m.startRun(task,'success',0)
  run.nodes.push({id:'conflicts',name:'冲突消解',deps:['assemble'],status:'等待上游',attempt:0,logs:[]},{id:'quality',name:'质量评估',deps:['conflicts'],status:'等待上游',attempt:0,logs:[]})
  m.tickRun(run,0); m.tickRun(run,3000); m.tickRun(run,6000); m.tickRun(run,9000)
  assert.equal(run.nodes.find(n=>n.id==='conflicts').status,'运行中'); assert.throws(()=>m.confirmVersion(task,run,''))
  finish(run); const version=m.confirmVersion(task,run,'历史版本')
  assert.equal(version.conflict,'未检测'); assert.equal(version.quality,'未评估')
  assert.deepEqual(m.processingStagesFor(run).map(n=>n.id),['conflicts','quality'])
  const original=JSON.stringify(run); const db=r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]}))
  assert.equal(JSON.stringify(db.tasks[0].runs[0]),original)
  m.incremental(task,version.id); m.validatePlan(task.plan); const next=m.startRun(task)
  assert.deepEqual(m.processingStagesFor(next).map(n=>n.id),['conflicts','quality']); assert.equal(JSON.stringify(run),original)
})
test('legacy check history is shown only when present', () => {
  const task=ready(); const run=m.startRun(task,'success',0)
  run.nodes.push({id:'check',name:'基础检查',deps:['assemble'],status:'等待上游',attempt:0,logs:[]})
  finish(run); m.confirmVersion(task,run,'')
  assert.deepEqual(m.processingStagesFor(run).map(n=>n.id),['check'])
})
test('legacy versions default to untested without rewriting known processing states', () => {
  const task=ready(); const run=m.startRun(task,'success',0); finish(run); const v=m.confirmVersion(task,run,'')
  delete v.conflict
  let db=r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]})); assert.equal(db.tasks[0].versions[0].conflict,'未检测')
  v.conflict='已消解'; v.quality='评估通过'
  db=r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]})); assert.equal(db.tasks[0].versions[0].conflict,'已消解'); assert.equal(db.tasks[0].versions[0].quality,'评估通过')
  m.incremental(task,v.id); m.validatePlan(task.plan); const next=m.startRun(task); finish(next)
  const v2=m.confirmVersion(task,next,''); assert.equal(v2.conflict,'未检测'); assert.equal(v2.quality,'未评估'); assert.equal(v.conflict,'已消解')
  v2.conflict='unknown'; assert.throws(()=>r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]})),/版本处理状态/)
})

test('vegetation selection creates prerequisite nodes without expanding dataset targets', () => {
  const task = ready(['trees','grass','farmland','vehicles'])
  assert.deepEqual(task.plan.targets,['trees','grass','farmland','vehicles'])
  assert.deepEqual(m.generationElements(task.plan),['terrain','river','farmland','grass','trees','vehicles'])
  for(const e of ['trees','grass','farmland']) assert.deepEqual(m.executionGraph(task.plan).find(n=>n.id===e).deps,['terrain','river'])
})
test('vegetation waits for both actual upstream results and records their references', () => {
  const task=ready(['trees','grass']); const run=m.startRun(task,'success',0)
  m.tickRun(run,0); assert.equal(run.nodes.find(n=>n.id==='terrain').status,'运行中'); assert.equal(run.nodes.find(n=>n.id==='trees').status,'等待上游')
  m.tickRun(run,3000); assert.equal(run.nodes.find(n=>n.id==='river').status,'运行中'); assert.equal(run.nodes.find(n=>n.id==='grass').status,'等待上游')
  m.tickRun(run,6000)
  for(const e of ['trees','grass']) { assert.equal(run.nodes.find(n=>n.id===e).status,'运行中'); assert.deepEqual(run.nodes.find(n=>n.id===e).inputs,{terrain:run.outputs.terrain,river:run.outputs.river}) }
  assert.deepEqual(run.nodes.find(n=>n.id==='river').inputs,{terrain:run.outputs.terrain})
  finish(run,6000); const version=m.confirmVersion(task,run,'')
  assert.deepEqual(Object.keys(version.components).sort(),['grass','trees']); assert.ok(version.intermediates.terrain); assert.ok(version.intermediates.river)
})
test('upstream failure or human wait blocks vegetation while independent branches continue', () => {
  const failed=m.startRun(ready(['trees','vehicles']),'failure',0); m.tickRun(failed,0); m.tickRun(failed,3000)
  assert.equal(failed.nodes.find(n=>n.id==='terrain').status,'失败'); assert.equal(failed.nodes.find(n=>n.id==='trees').status,'等待上游'); assert.equal(failed.nodes.find(n=>n.id==='vehicles').status,'成功')
  const wait=m.startRun(ready(['trees','vehicles']),'interaction',0); m.tickRun(wait,0); m.tickRun(wait,3000); m.tickRun(wait,6000)
  assert.equal(wait.nodes.find(n=>n.id==='river').status,'待交互'); assert.equal(wait.nodes.find(n=>n.id==='trees').status,'等待上游'); assert.equal(wait.nodes.find(n=>n.id==='vehicles').status,'成功')
})
test('incremental vegetation reuses prerequisite refs and invalidates all affected downstream', () => {
  const task=ready(['trees','grass','vehicles']); const run=m.startRun(task,'success',0); finish(run); const v=m.confirmVersion(task,run,''); const frozen=JSON.stringify(v)
  m.incremental(task,v.id); m.invalidateDependents(task.plan,'river')
  assert.equal(task.plan.configs.terrain.reuse,true); assert.equal(task.plan.configs.trees.reuse,false); assert.equal(task.plan.configs.grass.reuse,false); assert.equal(task.plan.configs.vehicles.reuse,true)
  m.validatePlan(task.plan); const next=m.startRun(task,'success',200000); assert.equal(next.outputs.terrain,v.intermediates.terrain); finish(next,200000); const v2=m.confirmVersion(task,next,'')
  assert.equal(v2.intermediates.terrain,v.intermediates.terrain); assert.notEqual(v2.intermediates.river,v.intermediates.river); assert.equal(JSON.stringify(v),frozen)
  m.incremental(task,v2.id); m.invalidateDependents(task.plan,'terrain'); assert.equal(task.plan.configs.river.reuse,false); assert.equal(task.plan.configs.trees.reuse,false); assert.equal(task.plan.configs.vehicles.reuse,true)
})
test('full vegetation workflow includes prerequisites and rejects altered dependency metadata', () => {
  const original=ready(['grass']); const raw=m.exportWorkflow(original); const data=JSON.parse(raw)
  assert.deepEqual(data.scene.targets,['grass']); assert.deepEqual(data.generators.map(g=>g.element),['terrain','river','grass']); assert.deepEqual(data.generators.at(-1).dependsOn,['terrain','river'])
  const imported=m.importWorkflow(raw); assert.deepEqual(imported.plan.targets,['grass']); assert.ok(m.planReady(imported.plan))
  data.generators.at(-1).dependsOn=['river']; assert.throws(()=>m.importWorkflow(JSON.stringify(data)))
  data.generators.pop(); assert.throws(()=>m.importWorkflow(JSON.stringify(data)))
})
test('legacy draft migration adds prerequisites without altering existing execution history', () => {
  const t=ready(['grass']); delete t.plan.dependencyVersion; delete t.plan.configs.terrain; delete t.plan.configs.river
  const db=r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[t]})); assert.ok(db.tasks[0].plan.configs.terrain); assert.ok(db.tasks[0].plan.configs.river); assert.equal(m.planReady(db.tasks[0].plan),false)
})
test('missing actual parent output blocks dependent execution despite a successful parent status', () => {
  const run=m.startRun(ready(['trees']),'success',0); m.tickRun(run,0)
  const parent=run.nodes.find(n=>n.id==='terrain'); parent.status='成功'; delete parent.dueAt
  m.tickRun(run,3000); assert.equal(run.nodes.find(n=>n.id==='river').status,'失败'); assert.equal(run.nodes.find(n=>n.id==='trees').status,'等待上游')
})

test('module handoff resolves exact task dataset and version without changing status', async () => {
  const c=await import(url(compile('../src/features/tasks/domain/versionContext.ts').replaceAll('./model',modelURL)))
  const task=ready(); const run=m.startRun(task,'success',0); finish(run); const version=m.confirmVersion(task,run,'')
  const db={schemaVersion:1,tasks:[task]}; const original=JSON.stringify(db)
  assert.equal(c.resolveVersionContext(db,task.id,task.datasetId,version.id).version.id,version.id)
  for(const args of [[task.id,'wrong',version.id],['wrong',task.datasetId,version.id],[task.id,task.datasetId,'wrong'],[[task.id],task.datasetId,version.id]]) assert.equal(c.resolveVersionContext(db,...args),undefined)
  assert.equal(JSON.stringify(db),original)
})

test('integrated candidates can enter manual stages before a version exists', async () => {
  const c=await import(url(compile('../src/features/tasks/domain/versionContext.ts').replaceAll('./model',modelURL)))
  const task=ready(); const run=m.startRun(task,'success',0); const db={schemaVersion:1,tasks:[task]}
  assert.equal(c.resolveProcessingContext(db,task.id,task.datasetId,undefined,run.id),undefined)
  finish(run)
  const result=c.resolveProcessingContext(db,task.id,task.datasetId,undefined,run.id)
  assert.equal(result.run.id,run.id); assert.equal(result.version,undefined); assert.equal(task.versions.length,0); assert.equal(result.label,'候选成果 R001')
  assert.equal(c.resolveProcessingContext(db,task.id,task.datasetId,'wrong',run.id),undefined)
  assert.equal(c.resolveProcessingContext(db,task.id,'wrong',undefined,run.id),undefined)
  assert.equal(c.resolveProcessingContext(db,task.id,task.datasetId,undefined,'wrong'),undefined)
  run.disposition='discarded'; assert.equal(c.resolveProcessingContext(db,task.id,task.datasetId,undefined,run.id),undefined)
})
test('confirmation snapshots dataset and available reports from the same batch', () => {
  const task=ready(); const run=m.startRun(task,'success',0); finish(run)
  run.processing={conflict:'已消解',quality:'评估通过',reports:{conflicts:{id:'conflict-report-1',name:'冲突消解报告',createdAt:m.iso(0)},quality:{id:'quality-report-1',name:'质量评估报告',createdAt:m.iso(0)}}}
  const version=m.confirmVersion(task,run,'成果集'); assert.equal(version.reports.conflicts.id,'conflict-report-1'); assert.equal(version.reports.quality.id,'quality-report-1')
  assert.equal(version.conflict,'已消解'); assert.equal(version.quality,'评估通过'); assert.deepEqual(version.components,run.outputs)
  run.processing.reports.conflicts.name='changed'; assert.equal(version.reports.conflicts.name,'冲突消解报告')
  const db=r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]})); assert.equal(db.tasks[0].versions[0].reports.quality.id,'quality-report-1')
  m.incremental(task,version.id); m.validatePlan(task.plan); const next=m.startRun(task); finish(next)
  const v2=m.confirmVersion(task,next,''); assert.deepEqual(v2.reports,{}); assert.equal(v2.conflict,'未检测')
})
test('invalid report references block confirmation and corrupted persisted reports', () => {
  const task=ready(); const run=m.startRun(task,'success',0); finish(run)
  run.processing={conflict:'未检测',quality:'未评估',reports:{quality:{id:'',name:'坏引用',createdAt:m.iso(0)}}}
  assert.throws(()=>m.confirmVersion(task,run,''),/报告引用/); assert.equal(task.versions.length,0)
  assert.throws(()=>r.readDatabase(JSON.stringify({schemaVersion:1,tasks:[task]})),/报告引用/)
})

const assetsURL=url(compile('../src/features/assets/model.ts').replaceAll('../tasks/domain/model',modelURL))
const assets = await import(assetsURL)
test('asset catalog projects confirmed snapshots and combines filters without mutating tasks', () => {
  const db=m.seededDatabase(0); const original=JSON.stringify(db); const rows=assets.datasetAssets(db)
  assert.equal(rows.length,5); assert.equal(new Set(rows.map(row=>row.id)).size,5)
  assert.ok(rows.some(row=>row.task.archived)); assert.ok(rows.some(row=>m.summarize(row.task)==='执行失败'))
  const vegetation=rows.find(row=>row.id==='dataset-5'); vegetation.task.plan.region='草稿区域'
  assert.equal(assets.filterAssets(rows,'栖霞','trees','南京市').length,1)
  assert.equal(assets.filterAssets(rows,'栖霞','vehicles','南京市').length,0)
  vegetation.task.plan.region=JSON.parse(original).tasks.find(t=>t.datasetId==='dataset-5').plan.region
  assert.equal(JSON.stringify(db),original)
})

test('asset versions and source runs remain exact across draft edits and archived tasks', () => {
  const task=ready(); const r1=m.startRun(task,'success',0);finish(r1);const v1=m.confirmVersion(task,r1,'V1',0)
  m.incremental(task,v1.id);task.plan.region='新区域';m.validatePlan(task.plan);const r2=m.startRun(task,'success',100000);finish(r2,100000);const v2=m.confirmVersion(task,r2,'V2',200000);m.archiveTask(task)
  const asset=assets.datasetAssets({schemaVersion:1,tasks:[task]})[0]
  assert.equal(assets.selectedAssetVersion(asset,undefined).id,v2.id);assert.equal(assets.selectedAssetVersion(asset,v1.id).plan.region,'南京');assert.equal(assets.productionRun(asset,v1).id,r1.id)
  assert.equal(assets.selectedAssetVersion(asset,'missing'),undefined);assert.equal(assets.selectedAssetVersion(asset,[v1.id]),undefined)
  const other=ready();const foreign=m.startRun(other);finish(foreign);const foreignVersion=m.confirmVersion(other,foreign,'');assert.equal(assets.productionRun(asset,foreignVersion),undefined)
  r1.versionId='wrong';assert.equal(assets.productionRun(asset,v1),undefined)
})

const sampleData=JSON.parse(readFileSync(new URL('../src/features/assets/samples.json',import.meta.url),'utf8'))
const fileModel=await import(url(compile('../src/features/assets/files.ts').replaceAll('./model',assetsURL).replaceAll('./samples.json',url('export default '+JSON.stringify(sampleData)))))
test('asset downloads match frozen samples exactly and reject unready or changed versions', async () => {
  const {createHash}=await import('node:crypto');const rows=assets.datasetAssets(m.seededDatabase(12345))
  for(const id of ['dataset-5','dataset-6']) {
    const asset=rows.find(a=>a.id===id),sample=fileModel.sampleFor(asset,asset.latest);assert.ok(sample)
    const bytes=readFileSync(new URL('../public'+sample.url,import.meta.url));assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.equal(bytes.length,sample.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),sample.sha256)
    assert.deepEqual(sample.files.map(f=>f.element).sort(),Object.keys(asset.latest.components).sort())
    const copied=m.clone(asset.latest);copied.plan.region='变化区域';assert.equal(fileModel.sampleFor(asset,copied),undefined)
    copied.plan.region=asset.latest.plan.region;copied.number=2;assert.equal(fileModel.sampleFor(asset,copied),undefined)
  }
  const unready=rows.find(a=>a.id==='dataset-9');assert.equal(fileModel.sampleFor(unready,unready.latest),undefined)
})

const shenzhenURL=url(compile('../src/features/geodata/shenzhen.ts'))
const profileURL=url(compile('../src/features/geodata/profile.ts').replaceAll('../tasks/domain/default-workflow.json',defaultWorkflowURL))
const shenzhenIndexURL=url('export default '+readFileSync(new URL('../src/features/visualization/shenzhen-files.json',import.meta.url),'utf8'))
const rulesURL=url(compile('../src/features/conflicts/rules.ts'))
const dataURL=url(compile('../src/features/conflicts/data/nanjing.ts'))
const simulationURL=url(compile('../src/features/conflicts/simulation.ts').replaceAll('../tasks/domain/model',modelURL).replaceAll('./data/nanjing',dataURL).replaceAll('../geodata/shenzhen',shenzhenURL))
const conflictURL=url(compile('../src/features/conflicts/domain.ts').replaceAll('../tasks/domain/model',modelURL).replaceAll('./rules',rulesURL).replaceAll('./simulation',simulationURL).replaceAll('../geodata/profile',profileURL))
const conflicts=await import(conflictURL)
const demos=await import(url(compile('../src/features/conflicts/demos.ts').replaceAll('../tasks/domain/model',modelURL).replaceAll('./domain',conflictURL)))
test('conflict rules, explicit detection confirmation and persisted sequential retry', () => {
 const task=ready(['grass']); const run=m.startRun(task);finish(run);const db={schemaVersion:1,tasks:[task]}
 const d=conflicts.createDetection(db,{taskId:task.id,datasetId:task.datasetId,runId:run.id},false,0)
 assert.equal(conflicts.available(conflicts.rules.find(x=>x.id==='water-vegetation'),d).length,0)
 assert.ok(conflicts.available(conflicts.rules.find(x=>x.id==='river-lake'),d).length)
 conflicts.executeDetection(db,d.id,d.selectedRules,'failure',0);conflicts.tickConflicts(db,2000);assert.equal(d.status,'失败')
 assert.throws(()=>conflicts.finishDetection(db,d.id));conflicts.executeDetection(db,d.id,d.selectedRules,'success',3000);conflicts.tickConflicts(db,5000)
 assert.equal(d.status,'待确认');assert.equal(run.processing,undefined);conflicts.finishDetection(db,d.id,5000)
 assert.equal(run.processing.conflict,'待消解');run.processing.quality='评估通过';run.processing.reports.quality={id:'old-quality',name:'旧质量报告',createdAt:m.iso(0)};conflicts.startResolution(db,d.id,6000)
 for(let n=0;n<4;n++)conflicts.tickConflicts(db,7000+n*1500)
 assert.equal(db.conflicts.resolutions[0].status,'处理失败');assert.equal(d.objects[0].state,'已处理')
 assert.throws(()=>m.confirmVersion(task,run,''))
 const restored=r.readDatabase(JSON.stringify(db));const dr=restored.conflicts.detections[0]
 conflicts.startResolution(restored,dr.id,14000)
 for(let n=0;n<20;n++)conflicts.tickConflicts(restored,15000+n*1500)
 assert.equal(restored.conflicts.resolutions[0].status,'已完成');assert.equal(dr.objects[0].attempts,1)
 assert.equal(restored.tasks[0].runs[0].processing.quality,'未评估');assert.equal(restored.tasks[0].runs[0].processing.reports.quality,undefined);assert.equal(restored.tasks[0].runs.length,1);assert.ok(restored.tasks[0].runs[0].processing.reports.conflicts)
})
test('official conflict coordination protects history, task occupancy and asset lineage', () => {
 const task=ready();const run=m.startRun(task);finish(run);const v1=m.confirmVersion(task,run,'V1');const original=JSON.stringify(v1),outputs=JSON.stringify(run.outputs)
 m.incremental(task,v1.id);m.validatePlan(task.plan);const busy=m.startRun(task)
 const db={schemaVersion:1,tasks:[task]};const d=conflicts.createDetection(db,{taskId:task.id,datasetId:task.datasetId,versionId:v1.id})
 conflicts.executeDetection(db,d.id,d.selectedRules,'success',0);conflicts.tickConflicts(db,2000);conflicts.finishDetection(db,d.id)
 assert.equal(JSON.stringify(v1),original);assert.throws(()=>conflicts.startResolution(db,d.id),/未结束/)
 m.controlRun(busy,'cancel',0);m.tickRun(busy,1000);task.currentRunId=undefined
 const resolution=conflicts.startResolution(db,d.id,3000);assert.equal(conflicts.startResolution(db,d.id).id,resolution.id)
 const coord=m.workingRun(task);assert.equal(coord.kind,'coordination');assert.equal(coord.nodes.length,0)
 for(let n=0;n<25;n++)conflicts.tickConflicts(db,4000+n*1500)
 assert.equal(resolution.status,'已完成');const v2=m.confirmVersion(task,coord,'协调成果');assert.equal(m.confirmVersion(task,coord,'').id,v2.id)
 assert.equal(v2.number,2);assert.equal(JSON.stringify(v1),original);assert.equal(JSON.stringify(run.outputs),outputs);assert.equal(v2.quality,'未评估')
 assert.equal(v2.reports.conflicts.id,resolution.report.reference.id);assert.ok(assets.productionRun(assets.datasetAssets(db)[0],v2));assert.equal(fileModel.sampleFor(assets.datasetAssets(db)[0],v2),undefined)
 assert.equal(r.readDatabase(JSON.stringify(db)).tasks[0].versions.length,2)
 const sample=m.seededDatabase(0);demos.ensureExamples(sample);const count=sample.tasks.length;demos.ensureExamples(sample);assert.equal(sample.tasks.length,count);const example=sample.tasks.find(t=>t.id==='conflict-demo-nanjing');assert.equal(example.plan.crs,'EPSG:4326');assert.equal(example.versions.length,2);assert.equal(sample.conflicts.detections[0].dataSource.id,'nanjing-osm');assert.ok(sample.conflicts.detections[0].objects.every(o=>o.metrics.length&&o.objectNames.length));assert.ok(sample.conflicts.detections[0].objects.every(o=>o.metrics.some(m=>m.criterion&&(m.criterion.min!==undefined&&m.before<m.criterion.min||m.criterion.max!==undefined&&m.before>m.criterion.max))));const completed=sample.conflicts.resolutions.find(r=>r.status==='已完成');assert.ok(completed.report.objects.every(o=>o.metrics.every(m=>Number.isFinite(m.after))));assert.ok(r.readDatabase(JSON.stringify(sample)))
})

const qualityCatalogURL=url(compile('../src/features/quality/catalog.ts').replaceAll('../tasks/domain/model',modelURL))
const qc=await import(qualityCatalogURL)
test('quality scoring preserves applicability, equal element weights, coverage and blocking criteria',()=>{
 const t=ready(['terrain','river','trees','vehicles']),run=m.startRun(t,0);finish(run)
 const metrics=qc.makeMetrics(t.plan,run.outputs)
 const completed=metrics.map(x=>x.state==='待评估'?{...x,state:'已完成',total:100,passed:100}:x)
 assert.equal(qc.summarizeQuality(completed).conclusion,'评估通过')
 const missing=structuredClone(completed);missing.find(x=>x.id==='road-vehicles').state='缺少输入';assert.equal(qc.summarizeQuality(missing).conclusion,'评估不完整')
 const blocked=structuredClone(completed);blocked.find(x=>x.blocking).passed=99;assert.equal(qc.summarizeQuality(blocked).conclusion,'评估未通过')
 const zero=structuredClone(completed);Object.assign(zero.find(x=>x.state==='已完成'),{total:0,passed:0});assert.equal(qc.summarizeQuality(zero).conclusion,'评估不完整')
 const terrain=qc.makeMetrics(m.createPlan(['terrain']),{terrain:'a'}).map(x=>x.state==='待评估'?{...x,state:'已完成',passed:100,total:100}:x)
 assert.equal(qc.summarizeQuality(terrain).conclusion,'局部评估');assert.equal(qc.summarizeQuality(terrain).score,undefined)
 const noRoads=m.createPlan(['vehicles']);noRoads.configs.vehicles.source='';assert.equal(qc.makeMetrics(noRoads,{vehicles:'a'}).find(x=>x.id==='road-vehicles').state,'缺少输入')
 const toy=[{...completed[0],elements:['terrain'],state:'已完成',total:100000,passed:79999,blocking:false},{...completed[0],id:'b',elements:['river'],state:'已完成',total:100,passed:100,blocking:false},{...completed[0],id:'c',elements:['river'],state:'已完成',total:100,passed:100,blocking:false},{...completed[0],id:'r',layer:'关系层次',state:'已完成',total:100000,passed:79999,blocking:false}]
 const sum=qc.summarizeQuality(toy);assert.equal(sum.semantic,(79.999+100)/2);assert.equal(sum.conclusion,'评估未通过');assert.equal(qc.formatScore(sum.relation),'80.0')
 assert.equal(qc.scoreMetric({...completed[0],passed:101,total:100}),undefined)
})

const qualityDomainURL=url(compile('../src/features/quality/domain.ts').replaceAll('../tasks/domain/model',modelURL).replaceAll('./catalog',qualityCatalogURL))
const q=await import(qualityDomainURL)
test('quality execution restores progress, preserves versions and publishes only current complete candidate reports',()=>{
 const t=ready(['terrain','river','vehicles']),run=m.startRun(t,0);finish(run);const db={schemaVersion:1,tasks:[t]},source={taskId:t.id,datasetId:t.datasetId,runId:run.id}
 const a=q.startAssessment(db,source,'timeout',1000);assert.equal(q.startAssessment(db,{...source},'standard',1000).id,a.id);assert.equal(m.canConfirmRun(run),false);assert.throws(()=>m.confirmVersion(t,run,''))
 q.tickQuality(db,2000);assert.equal(a.metrics.filter(m=>m.state==='已完成').length,4);q.tickQuality(db,3000);assert.equal(a.status,'评估失败');assert.equal(run.qualityEvaluationId,undefined)
 const restored=r.readDatabase(JSON.stringify(db)),same=q.getAssessment(restored,a.id);q.retryAssessment(restored,a.id,4000)
 for(let i=1;i<30&&same.status==='评估中';i++)q.tickQuality(restored,4000+i*1000)
 assert.equal(same.status,'已完成');assert.equal(same.summary.conclusion,'评估通过');assert.ok(same.metrics.filter(x=>x.state==='已完成').every(x=>x.attempts===1));assert.equal(restored.tasks[0].runs[0].processing.reports.quality.id,same.report.id)
 const version=m.confirmVersion(restored.tasks[0],restored.tasks[0].runs[0],'quality');assert.equal(version.reports.quality.id,same.report.id)
 const frozen=JSON.stringify(version);m.incremental(restored.tasks[0],version.id);m.validatePlan(restored.tasks[0].plan);m.startRun(restored.tasks[0],'success',45000)
 const official={taskId:t.id,datasetId:t.datasetId,versionId:version.id},ind=q.startAssessment(restored,official,'low',50000)
 for(let i=1;i<30&&ind.status==='评估中';i++)q.tickQuality(restored,50000+i*1000)
 assert.equal(ind.summary.conclusion,'评估未通过');assert.equal(JSON.stringify(version),frozen);assert.equal(restored.tasks[0].runs.length,2);assert.equal(JSON.parse(q.resultJson(ind)).id,ind.id)
 const t2=ready(),run2=m.startRun(t2,0);finish(run2);const db2={schemaVersion:1,tasks:[t2]},s2={taskId:t2.id,datasetId:t2.datasetId,runId:run2.id},a2=q.startAssessment(db2,s2,'standard',0)
 q.cancelAssessment(db2,a2.id);assert.equal(m.canConfirmRun(run2),true)
 const stale=q.startAssessment(db2,s2,'standard',0);run2.outputs.river='changed';q.tickQuality(db2,1000);assert.equal(stale.status,'来源失效');assert.equal(run2.processing?.reports.quality,undefined)
 const missing=q.startAssessment(db2,s2,'missing',5000);for(let i=1;i<30&&missing.status==='评估中';i++)q.tickQuality(db2,5000+i*1000)
 assert.equal(missing.summary.conclusion,'评估不完整');assert.equal(run2.processing?.reports.quality,undefined)
 assert.equal(r.readDatabase(JSON.stringify(db2)).quality.evaluations.length,3)
 const invalid=structuredClone(restored);invalid.quality.evaluations[0].metrics.find(m=>m.state==='已完成').passed=999;assert.throws(()=>r.readDatabase(JSON.stringify(invalid)))
 const t3=ready(),run3=m.startRun(t3);finish(run3);const db3={schemaVersion:1,tasks:[t3]},s3={taskId:t3.id,datasetId:t3.datasetId,runId:run3.id}
 const approved=q.startAssessment(db3,s3,'standard',0);for(let i=1;i<30&&approved.status==='评估中';i++)q.tickQuality(db3,i*1000)
 assert.equal(run3.processing.quality,'评估通过');const oldReport=run3.processing.reports.quality.id
 const retryFail=q.startAssessment(db3,s3,'timeout',40000);q.tickQuality(db3,41000);q.tickQuality(db3,42000);assert.equal(retryFail.status,'评估失败');assert.equal(run3.processing.reports.quality.id,oldReport)
 const detect=conflicts.createDetection(db3,s3,false,50000);conflicts.executeDetection(db3,detect.id,detect.selectedRules,'success',50000);conflicts.tickConflicts(db3,52000);conflicts.finishDetection(db3,detect.id,52000);conflicts.startResolution(db3,detect.id,53000)
 for(let n=0;n<35;n++)conflicts.tickConflicts(db3,55000+n*1500)
 assert.equal(run3.processing.quality,'未评估');assert.equal(run3.processing.reports.quality,undefined);assert.ok(q.sourceProblem(db3,approved));assert.equal(approved.report.id,oldReport)
 const samples=m.seededDatabase();demos.ensureExamples(samples);const before=JSON.stringify(samples.tasks);q.ensureQualityExamples(samples);const count=samples.quality.evaluations.length;q.ensureQualityExamples(samples);assert.equal(samples.quality.evaluations.length,count);assert.equal(JSON.stringify(samples.tasks),before);assert.equal(r.readDatabase(JSON.stringify(samples)).quality.evaluations.length,4)
})


const vm = await import(url(compile('../src/features/visualization/measurement.ts')))
const vs = await import(url(compile('../src/features/visualization/scene.ts')))
test('map measurement: geodesic values, winding, invalid geometry and draft lifecycle', () => {
  assert.ok(Math.abs(vm.measure('distance', [[0,0],[1,0]]) - 111195.08) < 1)
  const rectangle = [[0,0],[1,0],[1,1],[0,1]]
  const area = vm.measure('area',rectangle)
  assert.ok(Math.abs(area - 12363718145) < 100)
  assert.ok(Math.abs(vm.measure('area',rectangle.toReversed()) - area) < 1)
  assert.ok(vm.measure('area',[[179.9,0],[-179.9,0],[-179.9,0.1],[179.9,0.1]]) < 3e8)
  for(const points of [[],[[0,0],[1,1]],[[0,0],[1,1],[2,2]],[[0,0],[1,1],[0,1],[1,0]],[[0,0],[1,0],[1,1],[0,0]],[[NaN,0],[1,0],[0,1]]]) assert.throws(()=>vm.measure('area',points))
  assert.throws(()=>vm.measure('distance',[[0,0],[0,0]]))
  assert.equal(vm.formatMeasurement('distance',1234),'1.23 km')
  const session=new vm.MeasurementSession();session.start('distance');session.add([0,0]);session.add([1,0]);session.add([1,0]);session.finish()
  session.start('area');session.add([0,0]);session.cancel();assert.equal(session.results.length,1);assert.equal(session.points.length,0)
  session.start('distance');assert.throws(()=>session.finish());assert.equal(session.drawing,true);session.clear();assert.equal(session.results.length,0)
})
test('map scene: concurrent deduplication, failures, view state, reload and disposal', async () => {
  const adds=[],updates=[],removes=[];let requests=0,fail=false,release
  const adapter={add:(sample,data)=>adds.push([sample.id,data.features.length]),update:(layer,mode)=>updates.push({id:layer.sample.id,visible:layer.visible,opacity:layer.opacity,mode}),remove:id=>removes.push(id)}
  const loader=async(id,signal)=>{requests++;if(id==='vegetation')await new Promise(resolve=>release=resolve);if(fail)throw Error('offline');assert.equal(signal.aborted,false);return {type:'FeatureCollection',features:[]}}
  const scene=new vs.Scene(adapter,()=>{},loader)
  const first=scene.load('blocks'),second=scene.load('blocks');assert.equal(first,second);await first;await scene.load('blocks');assert.equal(requests,1);assert.equal(adds.length,1)
  scene.setLayer('blocks',{visible:false,opacity:42});scene.setMode('3d');scene.setMode('2d');assert.deepEqual(updates.at(-1),{id:'blocks',visible:false,opacity:42,mode:'2d'})
  fail=true;await scene.load('nanjing');assert.equal(scene.layers[0].state,'加载失败');assert.equal(scene.layers[1].state,'已加载')
  fail=false;await scene.load('nanjing');assert.equal(scene.layers[0].state,'已加载');scene.remove('blocks');await scene.load('blocks');assert.equal(adds.filter(a=>a[0]==='blocks').length,2)
  const pending=scene.load('vegetation');await Promise.resolve();scene.dispose();release();await pending;assert.ok(!adds.some(a=>a[0]==='vegetation'))
  assert.equal((await vs.loadSample('blocks',new AbortController().signal)).features.length,35)
  assert.equal((await vs.loadSample('vegetation',new AbortController().signal)).features.length,160)
})


const vcURL=url(compile('../src/features/tasks/domain/versionContext.ts').replaceAll('./model',modelURL))
const assetFilesURL=url(compile('../src/features/assets/files.ts').replaceAll('./model',assetsURL).replaceAll('./samples.json',url('export default '+JSON.stringify(sampleData))))
const datasetFileIndex=JSON.parse(readFileSync(new URL('../src/features/visualization/dataset-files.json',import.meta.url),'utf8'))
const datasetContext=await import(url(compile('../src/features/visualization/context.ts').replaceAll('../tasks/domain/versionContext',vcURL).replaceAll('../tasks/domain/model',modelURL).replaceAll('../assets/model',assetsURL).replaceAll('../assets/files',assetFilesURL).replaceAll('./dataset-files.json',url('export default '+JSON.stringify(datasetFileIndex))).replaceAll('./shenzhen-files.json',shenzhenIndexURL).replaceAll('../geodata/profile',profileURL)))
test('visualization handoff selects exact confirmed batch without extending lifecycle or substituting data',async()=>{
  const db=m.seededDatabase(0),task=db.tasks.find(t=>t.id===sampleData[0].taskId),version=task.versions[0],run=task.runs.find(r=>r.id===version.runId)
  const before=JSON.stringify(db)
  assert.equal(datasetContext.workflowVisualizationVersion(task,run).id,version.id)
  assert.equal(datasetContext.workflowVisualizationVersion(task,task.runs.at(-1)),undefined)
  const query={taskId:task.id,datasetId:task.datasetId,versionId:version.id}
  const target=datasetContext.datasetViewContext(db,query);assert.equal(target.entries.length,2)
  assert.equal(datasetContext.datasetViewContext(db,{...query,datasetId:'other'}),undefined)
  assert.equal(datasetContext.datasetViewContext(db,{...query,runId:run.id}),undefined)
  assert.equal(datasetContext.datasetViewContext(db,{...query,versionId:['wrong']}),undefined)
  const withoutFiles=db.tasks.find(t=>t.versions.length&&!sampleData.some(sample=>sample.taskId===t.id))
  assert.equal(datasetContext.datasetViewContext(db,{taskId:withoutFiles.id,datasetId:withoutFiles.datasetId,versionId:withoutFiles.versions[0].id}).entries.length,0)
  const {createHash}=await import('node:crypto')
  for(const file of target.entries){const bytes=readFileSync(new URL('../public'+file.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);const sample=datasetContext.datasetSample(file,JSON.parse(bytes));assert.ok(sample.id.startsWith('dataset-'));assert.ok(sample.bounds.every(Number.isFinite))}
  assert.equal(JSON.stringify(db),before)
  assert.ok(!m.executionGraph(task.plan).some(n=>n.id==='visualization'))
})


test('Shenzhen template uses published geometry and preserves dataset provenance through generation and resolution',async()=>{
 const profile=await import(profileURL),spatial=await import(shenzhenURL)
 const task=m.importWorkflow(m.workflowTemplate()),db={schemaVersion:1,tasks:[task]}
 assert.ok(profile.matchesShenzhenPlan(task.plan));assert.equal(task.plan.region,'深圳市福田—罗湖片区')
 assert.equal(spatial.shenzhenData.features.length,265)
 assert.ok(m.parseConfig(task.plan.configs.river.raw,'river').settings.centerline.features.length>=50)
 const run=m.startRun(task,'success',0);finish(run)
 const detection=conflicts.createDetection(db,{taskId:task.id,datasetId:task.datasetId,runId:run.id},false,100000)
 assert.equal(detection.dataSource.id,'shenzhen-osm')
 conflicts.executeDetection(db,detection.id,detection.selectedRules,'success',100000);conflicts.tickConflicts(db,102000)
 assert.ok(detection.objects.some(o=>o.related.some(r=>r.sourceId)))
 assert.ok(detection.objects.every(o=>o.dataOrigin.includes('公开')))
 conflicts.finishDetection(db,detection.id,102000);const resolution=conflicts.startResolution(db,detection.id,103000)
 for(let t=104000;t<150000;t+=2000)conflicts.tickConflicts(db,t)
 assert.equal(resolution.status,'已完成')
 const version=m.confirmVersion(task,run,'深圳公开数据演示',150000)
 const target=datasetContext.datasetViewContext(db,{taskId:task.id,datasetId:task.datasetId,versionId:version.id})
 assert.equal(target.entries.length,7);assert.ok(target.corrections.length);assert.deepEqual(target.unavailableElements,['地形'])
 const {createHash}=await import('node:crypto')
 for(const file of target.entries){const bytes=readFileSync(new URL('../public'+file.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);const input=JSON.parse(bytes);const output=datasetContext.adjustedDatasetGeometry(input,file,target.corrections);assert.ok(output.features.length>=input.features.length)}
 const altered=m.clone(version);altered.plan.boundary='118,31,119,32';assert.equal(profile.matchesShenzhenPlan(altered.plan),false)
 const saved=r.readDatabase(JSON.stringify(db));assert.equal(saved.tasks[0].versions[0].plan.sampleDataset,'shenzhen-osm')
})
