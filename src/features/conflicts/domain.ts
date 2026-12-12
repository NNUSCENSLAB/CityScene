import { matchesShenzhenPlan, shenzhenSource } from '../geodata/profile'
import { clone, effectiveOutputs, elementNames, integrated, iso, processingResults, uid, workingRun, resources } from '../tasks/domain/model'
import type { Database, Element } from '../tasks/domain/model'
import type { ConflictStore, Detection, Resolution, Rule, Source, ReportSnapshot } from './types'
import { rules } from './rules'
export { rules, categories } from './rules'
import { makeObjects, simulateAdjustment } from './simulation'
export const emptyStore = (): ConflictStore => ({schemaVersion:1,detections:[],resolutions:[]})
export function store(db: Database) { return db.conflicts ??= emptyStore() }
export function revision(refs: Partial<Record<Element,string>>) { return JSON.stringify(Object.entries(refs).sort(([a],[b])=>a.localeCompare(b))) }
export function context(db: Database, source: Source) {
 const task=db.tasks.find(t=>t.id===source.taskId && t.datasetId===source.datasetId)
 if(!task || Boolean(source.versionId)===Boolean(source.runId)) throw Error('检测来源无效')
 const version=source.versionId?task.versions.find(v=>v.id===source.versionId):undefined
 const run=task.runs.find(r=>r.id===(version?.runId??source.runId))
 if(!run || (source.versionId&&!version)) throw Error('数据集版本或批次不存在')
 if(!version && (task.currentRunId!==run.id || run.disposition!=='open' || !integrated(run) || run.status!=='执行成功')) throw Error('候选成果尚未就绪或已结束')
 const refs=version?{...version.intermediates,...version.components}:effectiveOutputs(run)
 const plan=version?.plan??run.snapshot
 if(plan.targets.some(e=>!refs[e])) throw Error('目标数据不完整')
 return {task,version,run,refs,plan,label:version?`V${version.number}`:`候选成果 R${String(run.number).padStart(3,'0')}`}
}
export function available(rule: Rule, d: Pick<Detection,'refs'|'plan'>) {
 const keys=new Set<string>(Object.keys(d.refs))
 if(resources.some(r=>r.type==='roads'&&(d.plan.references.includes(r.id)||Object.values(d.plan.configs).some(c=>c?.source===r.id)))) keys.add('roads')
 return rule.requires.filter(group=>!group.some(key=>keys.has(key))).map(group=>group.map(key=>key==='roads'?'道路':elementNames[key]).join(' / '))
}
export function findDetection(db: Database,id: string) { const d=store(db).detections.find(x=>x.id===id); if(!d) throw Error('检测记录不存在');return d }
export function sourceProblem(db:Database,d:Detection) { try { const c=context(db,d.source); if(c.task.archived)return '任务已归档'; if(revision(c.refs)!==d.revision)return '来源数据已更新，请重新检测'; return '' }catch(e){return (e as Error).message} }
export function createDetection(db:Database,source:Source,fresh=false,now=Date.now()) {
 const c=context(db,source); if(c.task.archived)throw Error('任务已归档')
 const old=store(db).detections.find(d=>JSON.stringify(d.source)===JSON.stringify(source) && d.revision===revision(c.refs))
 if(old&&!fresh)return old
 const d:Detection={id:uid('detect'),source:clone(source),label:c.label,name:c.plan.taskInfo.name,revision:revision(c.refs),refs:clone(c.refs),plan:clone(c.plan),rules:[],selectedRules:rules.filter(r=>!available(r,{refs:c.refs,plan:c.plan}).length).map(r=>r.id),status:'待执行',scenario:'success',createdAt:iso(now),attempt:0,objects:[]}
 if(c.plan.sampleDataset==='nanjing-osm'&&c.plan.crs==='EPSG:4326'&&JSON.stringify(c.plan.boundary.split(',').map(Number))===JSON.stringify([118.71,31.99,118.9,32.13]))d.dataSource={id:'nanjing-osm',name:'南京秦淮河—钟山片区公开基础要素',attribution:'© OpenStreetMap contributors / ODbL 1.0',url:'https://www.openstreetmap.org/copyright'}
 if(matchesShenzhenPlan(c.plan))d.dataSource={...shenzhenSource}
 store(db).detections.unshift(d);return d
}
export function executeDetection(db:Database,id:string,selected:string[],scenario:Detection['scenario']='success',now=Date.now()) {
 const d=findDetection(db,id); const problem=sourceProblem(db,d);if(problem)throw Error(problem)
 if(!['待执行','失败'].includes(d.status))throw Error('检测状态已改变')
 if(d.status==='失败'){selected=d.selectedRules;scenario=d.scenario}
 const chosen=[...new Set(selected)].map(id=>rules.find(r=>r.id===id))
 if(!chosen.length||chosen.some(r=>!r||available(r,d).length))throw Error('请选择至少一条适用规则')
 d.rules=clone(chosen as Rule[]);d.selectedRules=chosen.map(r=>r!.id);d.scenario=scenario;d.status='检测中';d.attempt++;d.dueAt=now+1600;delete d.error
}
function makeReport(d:Detection,r?:Resolution):ReportSnapshot {
 const createdAt=r?.completedAt??d.completedAt??iso();return {reference:{id:`report-${r?.id??d.id}`,name:r?'冲突消解报告':'冲突检测报告',createdAt},title:r?'冲突消解报告':'冲突检测报告',dataSource:clone(d.dataSource??null)??undefined,task:d.name,label:d.label,source:clone(d.source),createdAt,ruleNames:d.rules.map(r=>r.name),objects:clone(d.objects),conclusion:r?'消解完成，复检无剩余冲突':'无冲突，无需消解',plan:{region:d.plan.region,boundary:d.plan.boundary,crs:d.plan.crs,period:d.plan.period}}
}
export function finishDetection(db:Database,id:string,now=Date.now()) {
 const d=findDetection(db,id);if(d.status==='已完成')return
 const problem=sourceProblem(db,d);if(problem)throw Error(problem)
 if(d.status!=='待确认')throw Error('检测尚未成功完成')
 d.status='已完成';d.completedAt=iso(now)
 if(!d.objects.length)d.report=makeReport(d)
 if(!d.source.versionId){const c=context(db,d.source);c.run.processing={...clone(processingResults(c.run)),conflict:d.objects.length?'待消解':'无冲突'};delete c.run.processing.reports.conflicts;if(d.report)c.run.processing.reports.conflicts=d.report.reference}
}
export function resolutionProblem(db:Database,d:Detection) {
 if(d.status!=='已完成'||!d.objects.length)return '没有已确认的待处理冲突'
 const existing=store(db).resolutions.find(r=>r.id===d.resolutionId)
 if(existing?.status==='已完成')return '消解已完成'
 if(existing?.status==='已放弃')return '处理已放弃，请重新检测'
 if(existing){const t=db.tasks.find(t=>t.id===d.source.taskId);const run=t?.runs.find(r=>r.id===existing.runId);return !t||t.archived||t.currentRunId!==run?.id||run?.disposition!=='open'?'工作批次已结束':''}
 const problem=sourceProblem(db,d);if(problem)return problem
 const c=context(db,d.source);if(d.source.versionId&&workingRun(c.task))return '当前工作批次未结束'
 if(c.run.adjustment && c.run.adjustment.status!=='complete')return '当前成果已有未结束消解'
 return ''
}
export function startResolution(db:Database,id:string,now=Date.now()) {
 const d=findDetection(db,id);const problem=resolutionProblem(db,d);if(problem)throw Error(problem)
 let r=store(db).resolutions.find(x=>x.id===d.resolutionId)
 if(r&&['消解中','复检中'].includes(r.status))return r
 const c=context(db,d.source)
 if(!r){
 let run=c.run
 if(c.version){
 const snapshot=clone(c.version.plan);snapshot.baseVersionId=c.version.id;snapshot.baseComponents=clone(c.refs)
 run={id:uid('run'),number:c.task.runs.length+1,type:'冲突协调',kind:'coordination',createdAt:iso(now),snapshot,nodes:[],status:'执行成功',interactions:[],outputs:clone(c.refs),scenario:'success',disposition:'open'}
 c.task.runs.push(run);c.task.currentRunId=run.id
 }
 const rid=uid('resolve');run.adjustment={...(run.adjustment?{previous:clone(run.adjustment)}:{}),id:rid,detectionId:d.id,status:'processing',before:clone(processingResults(run)),lineage:[]}
 run.processing={...clone(processingResults(run)),conflict:'消解中'};delete run.processing.reports.conflicts
 r={id:rid,detectionId:d.id,runId:run.id,status:'消解中',createdAt:iso(now)};store(db).resolutions.unshift(r);d.resolutionId=r.id
 }else{const run=c.task.runs.find(x=>x.id===r!.runId)!;run.adjustment!.status='processing';run.processing!.conflict='消解中';r.status='消解中';delete r.error;for(const o of d.objects)if(o.state==='处理失败')o.state='待处理'}
 c.task.updatedAt=iso(now);return r
}
export function abandonResolution(db:Database,id:string) {
 const r=store(db).resolutions.find(r=>r.id===id);if(!r||r.status==='已放弃')return
 const d=findDetection(db,r.detectionId),t=db.tasks.find(t=>t.id===d.source.taskId),run=t?.runs.find(run=>run.id===r.runId)
 if(!t||t.archived||!run||run.disposition!=='open'||t.currentRunId!==run.id)throw Error('批次不可修改')
 if(run.adjustment){run.processing=clone(run.adjustment.before);run.adjustment=run.adjustment.previous}
 if(run.kind==='coordination'){run.disposition='discarded';t.currentRunId=undefined}
 r.status='已放弃';delete r.dueAt
}
export function tickConflicts(db:Database,now=Date.now()) {
 const state=db.conflicts;if(!state)return
 for(const d of state.detections){if(d.status!=='检测中'||(d.dueAt??Infinity)>now)continue
 const error=sourceProblem(db,d);delete d.dueAt
 if(error || d.scenario==='failure'&&d.attempt===1){d.status='失败';d.error=error||'检测服务超时，请重试';continue}
 d.objects=d.scenario==='empty'?[]:makeObjects(d);d.status='待确认'
 }
 for(const r of state.resolutions){if(!['消解中','复检中'].includes(r.status))continue
 const d=findDetection(db,r.detectionId),t=db.tasks.find(t=>t.id===d.source.taskId),run=t?.runs.find(x=>x.id===r.runId)
 if(!t||t.archived||!run||run.disposition!=='open'||t.currentRunId!==run.id||run.adjustment?.id!==r.id){r.status='已放弃';continue}
 if(revision(effectiveOutputs({...run,adjustment:run.adjustment.previous}))!==d.revision){r.status='处理失败';r.error='来源引用已变化';run.adjustment.status='failed';continue}
 if(r.status==='复检中'){
 if((r.dueAt??Infinity)>now)continue
 const remaining=d.objects.filter(o=>o.state!=='已处理'||o.metrics?.some(m=>m.criterion&&(m.after===undefined||m.criterion.min!==undefined&&m.after<m.criterion.min||m.criterion.max!==undefined&&m.after>m.criterion.max))).length
 r.recheck={passed:remaining===0,remaining,references:{...d.refs}}
 if(remaining){r.status='处理失败';r.error='参数复检未通过';run.adjustment.status='failed';continue}
 for(const item of run.adjustment.lineage)r.recheck.references[item.element]=item.reference
 r.status='已完成';r.completedAt=iso(now);delete r.dueAt;run.adjustment.status='complete';r.report=makeReport(d,r)
 run.processing={conflict:'已消解',quality:'未评估',reports:{conflicts:r.report.reference}};continue
 }
 const current=d.objects.find(o=>o.state==='处理中')
 if(current){if((current.dueAt??Infinity)>now)continue;delete current.dueAt
 if(d.scenario==='failure'&&current===d.objects[1]&&current.attempts===1){current.state='处理失败';current.error='调整服务超时';r.status='处理失败';r.error=current.error;run.adjustment.status='failed';continue}
 current.state='已处理';const adjusted=simulateAdjustment(d,current);current.after=adjusted.geometry;current.relatedAfter=adjusted.related;current.metrics=adjusted.metrics
 for(const e of current.adjustedElements??[current.elements.find(e=>d.plan.targets.includes(e))??current.elements[0]!]){
 if(!d.refs[e])throw Error('调整对象缺少对应输入数据')
 const parent=[...run.adjustment.lineage].reverse().find(x=>x.element===e)?.reference??d.refs[e]!
 run.adjustment.lineage.push({element:e,parent,reference:`${r.id}/${e}/${current.id}`,objectId:current.id})
 }

 }
 const next=d.objects.find(o=>o.state==='待处理')
 if(next){next.state='处理中';next.attempts++;next.dueAt=now+1200;delete next.error}else{r.status='复检中';r.dueAt=now+1200}
 }
}
export function seedConflicts(db:Database,now=Date.now()) {
 if(db.conflicts)return db
 store(db)
 const candidate=db.tasks.find(t=>t.id==='task-007'), official=db.tasks.find(t=>t.id==='task-008')
 if(candidate?.currentRunId){const d=createDetection(db,{taskId:candidate.id,datasetId:candidate.datasetId,runId:candidate.currentRunId},false,now);executeDetection(db,d.id,d.selectedRules,'success',now);tickConflicts(db,now+2000);finishDetection(db,d.id,now+2000)}
 if(official?.versions[0]){
 const source={taskId:official.id,datasetId:official.datasetId,versionId:official.versions[0].id}
 const empty=createDetection(db,source,true,now-60000);executeDetection(db,empty.id,empty.selectedRules,'empty',now-60000);tickConflicts(db,now-58000);finishDetection(db,empty.id,now-58000)
 const done=createDetection(db,source,true,now-50000);executeDetection(db,done.id,done.selectedRules,'success',now-50000);tickConflicts(db,now-48000);finishDetection(db,done.id,now-48000);startResolution(db,done.id,now-47000);for(let i=0;i<30;i++)tickConflicts(db,now-45000+i*1500)
 const rr=store(db).resolutions[0];const run=official.runs.find(x=>x.id===rr?.runId);if(run){run.disposition='discarded';official.currentRunId=undefined}
 const pending=createDetection(db,source,true,now-20000);executeDetection(db,pending.id,pending.selectedRules,'failure',now-20000);tickConflicts(db,now-18000);executeDetection(db,pending.id,pending.selectedRules,'failure',now-17000);tickConflicts(db,now-15000);finishDetection(db,pending.id,now-15000)
 }
 return db
}
