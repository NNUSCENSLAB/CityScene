import { clone, effectiveOutputs, generationElements, integrated, iso, processingResults, uid } from '../tasks/domain/model'
import type { Database, Element } from '../tasks/domain/model'
import type { Assessment, QualityStore, Source } from './types'
import { defaultProfile, makeMetrics, scoreMetric, summarizeQuality } from './catalog'
export const emptyStore=():QualityStore=>({schemaVersion:1,evaluations:[]})
export const store=(db:Database)=>db.quality??=emptyStore()
export const revision=(refs:Partial<Record<Element,string>>)=>JSON.stringify(Object.entries(refs).sort(([a],[b])=>a.localeCompare(b)))
export function context(db:Database,source:Source){
 const task=db.tasks.find(t=>t.id===source.taskId&&t.datasetId===source.datasetId)
 if(!task||Boolean(source.runId)===Boolean(source.versionId))throw Error('评估来源无效')
 const version=source.versionId?task.versions.find(v=>v.id===source.versionId):undefined
 const run=task.runs.find(r=>r.id===(version?.runId??source.runId))
 if(!run||source.versionId&&!version)throw Error('数据集版本或批次不存在')
 if(!version&&(task.currentRunId!==run.id||run.disposition!=='open'||run.status!=='执行成功'||!integrated(run)))throw Error('候选成果尚未就绪或已结束')
 if(!version&&run.adjustment&&run.adjustment.status!=='complete')throw Error('请先完成或放弃当前消解')
 const refs=version?{...version.intermediates,...version.components}:effectiveOutputs(run),plan=version?.plan??run.snapshot
 if(generationElements(plan).some(e=>!refs[e]))throw Error('评估所需成果不完整')
 return {task,version,run,refs,plan,label:version?`V${version.number}`:`候选成果 R${String(run.number).padStart(3,'0')}`}
}
export function getAssessment(db:Database,id:string){const a=db.quality?.evaluations.find(x=>x.id===id);if(!a)throw Error('评估记录不存在');return a}
export function sourceProblem(db:Database,a:Assessment){try{const c=context(db,a.source);if(c.task.archived)return '任务已归档';return revision(c.refs)!==a.revision?'来源数据已更新':''}catch(e){return (e as Error).message}}
export function sourceState(db:Database,a:Assessment){
 const task=db.tasks.find(t=>t.id===a.source.taskId)
 const saved=task?.versions.find(v=>v.reports?.quality?.id===a.report?.id&&a.report)
 if(saved)return `已随 V${saved.number} 确认`
 if(a.source.versionId&&task?.versions.some(v=>v.id===a.source.versionId))return task.archived?'归档记录':'正式版本快照'
 return sourceProblem(db,a)||'当前有效成果'
}
export function startAssessment(db:Database,source:Source,scenario:Assessment['scenario']='standard',now=Date.now()){
 const c=context(db,source);if(c.task.archived)throw Error('任务已归档')
 const inputRevision=revision(c.refs)
 const active=store(db).evaluations.find(a=>a.status==='评估中'&&a.revision===inputRevision&&a.source.taskId===source.taskId&&a.source.datasetId===source.datasetId&&a.source.runId===source.runId&&a.source.versionId===source.versionId)
 if(active)return active
 const a:Assessment={id:uid('quality'),source:clone(source),name:c.plan.taskInfo.name,label:c.label,plan:clone(c.plan),refs:clone(c.refs),revision:inputRevision,profile:clone(defaultProfile),metrics:makeMetrics(c.plan,c.refs),status:'评估中',scenario,attempt:1,createdAt:iso(now),dueAt:now+500,dataOrigin:c.plan.sampleDataset==='shenzhen-osm'?'深圳 OSM 公开底数据；评估样本与参数为场景设定':c.plan.sampleDataset==='nanjing-osm'?'南京 OSM 公开底数据；评估样本与参数为场景设定':'评估样本与参数为场景设定'}
 if(scenario==='missing'){const m=a.metrics.find(m=>m.layer==='关系层次'&&m.state==='待评估');if(m){m.state='缺少输入';m.reason='缺少本次评估采样数据'}}
 store(db).evaluations.unshift(a);if(!c.version)c.run.qualityEvaluationId=a.id
 return a
}
function release(db:Database,a:Assessment){const run=db.tasks.find(t=>t.id===a.source.taskId)?.runs.find(r=>r.id===a.source.runId);if(run?.qualityEvaluationId===a.id)delete run.qualityEvaluationId}
export function cancelAssessment(db:Database,id:string){const a=getAssessment(db,id);if(!['评估中','评估失败'].includes(a.status))throw Error('当前记录不能取消');a.status='已取消';a.completedAt=iso();delete a.dueAt;release(db,a)}
export function retryAssessment(db:Database,id:string,now=Date.now()){
 const a=getAssessment(db,id);if(a.status!=='评估失败')throw Error('当前记录不能重试')
 const problem=sourceProblem(db,a);if(problem)throw Error(problem)
 if(store(db).evaluations.some(x=>x.id!==a.id&&x.status==='评估中'&&x.source.taskId===a.source.taskId&&x.source.runId===a.source.runId&&x.source.versionId===a.source.versionId))throw Error('该来源已有进行中的评估')
 a.status='评估中';a.attempt++;a.dueAt=now+500;delete a.error
 for(const m of a.metrics)if(m.state==='执行失败'){m.state='待评估';delete m.reason}
 if(a.source.runId)context(db,a.source).run.qualityEvaluationId=a.id
}
function complete(db:Database,a:Assessment,now:number){
 const problem=sourceProblem(db,a);if(problem){a.status='来源失效';a.error=problem;release(db,a);return}
 a.summary=summarizeQuality(a.metrics,a.profile);a.status='已完成';a.completedAt=iso(now);delete a.dueAt
 a.report={id:`report-${a.id}`,name:'多维质量评估报告',createdAt:a.completedAt}
 if(a.source.runId&&['评估通过','评估未通过'].includes(a.summary.conclusion)){
 const c=context(db,a.source);c.run.processing={...clone(processingResults(c.run)),quality:a.summary.conclusion as '评估通过'|'评估未通过'};c.run.processing.reports.quality=clone(a.report);c.task.updatedAt=iso(now)
 }
 release(db,a)
}
export function tickQuality(db:Database,now=Date.now()){
 for(const a of db.quality?.evaluations??[]){
 if(a.status!=='评估中')continue
 const problem=sourceProblem(db,a)
 if(problem){a.status='来源失效';a.error=problem;a.completedAt=iso(now);delete a.dueAt;release(db,a);continue}
 if((a.dueAt??Infinity)>now)continue
 const pending=a.metrics.filter(m=>m.state==='待评估'||m.state==='评估中')
 if(!pending.length){complete(db,a,now);continue}
 if(a.scenario==='timeout'&&a.attempt===1&&a.metrics.some(m=>m.state==='已完成')){
 pending[0]!.state='执行失败';pending[0]!.reason='评估服务超时';a.status='评估失败';a.error='评估服务超时，可重试剩余指标';delete a.dueAt;release(db,a);continue
 }
 for(const metric of pending.slice(0,4)){
 metric.attempts++;let hash=0;for(const ch of a.revision+metric.id)hash=(hash*31+ch.charCodeAt(0))>>>0
 metric.total=a.scenario==='empty'?0:50+hash%51
 metric.passed=a.scenario==='empty'?0:metric.blocking?a.scenario==='low'?metric.total-1:metric.total:Math.floor(metric.total*(a.scenario==='low'?.61+hash%12/100:.87+hash%12/100))
 metric.state=metric.total?'已完成':'样本不足';if(!metric.total)metric.reason='有效样本数为零'
 metric.score=scoreMetric(metric)
 const count=metric.total-metric.passed
 metric.problems=count?[{id:`${metric.id}-summary`,object:'场景采样统计',description:`${count} / ${metric.total} 个样本不符合：${metric.criterion}`}]:[]
 }
 a.dueAt=now+500
 if(!a.metrics.some(m=>m.state==='待评估'||m.state==='评估中'))complete(db,a,now)
 }
}
export function resultJson(a:Assessment){if(a.status!=='已完成'||!a.summary)throw Error('评估尚未完成');return JSON.stringify({schemaVersion:1,...clone(a)},null,2)}
export function ensureQualityExamples(db:Database,now=Date.now()){
 const task=db.tasks.find(t=>t.id==='conflict-demo-nanjing');if(!task||store(db).exampleRevision===1)return
 if(task.archived){store(db).exampleRevision=1;return}
 const versions=task.versions;if(!versions.length)return
 for(const [index,scenario] of (['low','standard','missing','timeout'] as const).entries()){
 const version=index===0?versions[0]!:versions.at(-1)!
 const a=startAssessment(db,{taskId:task.id,datasetId:task.datasetId,versionId:version.id},scenario,now-86400000+index*3600000)
 for(let step=1;step<40&&a.status==='评估中';step++)tickQuality(db,now-86400000+index*3600000+step*1000)
 }
 store(db).exampleRevision=1
}
