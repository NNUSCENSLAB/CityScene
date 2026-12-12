import { createTask, template, generationElements, validatePlan, startRun, tickRun, confirmVersion } from '../tasks/domain/model'
import type { Database } from '../tasks/domain/model'
import { createDetection, executeDetection, finishDetection, startResolution, store, tickConflicts } from './domain'
export function ensureExamples(db:Database,now=Date.now()){
 const state=store(db);if(state.exampleRevision===2)return
 if(db.tasks.some(t=>t.id==='conflict-demo-nanjing')){state.exampleRevision=2;return}
 const task=createTask('南京秦淮河—钟山环境协调样例',['terrain','river','lake','trees','grass','population','vehicles','bicycles'],now-3*86400000)
 task.id='conflict-demo-nanjing';task.datasetId='dataset-conflict-nanjing';Object.assign(task.plan,{sampleDataset:'nanjing-osm',region:'南京秦淮河—钟山片区',boundary:'118.71,31.99,118.90,32.13',crs:'EPSG:4326',references:['asset:nanjing-roads']})
 for(const e of generationElements(task.plan)){task.plan.configs[e]!.raw=template(e);if(['vehicles','bicycles'].includes(e))task.plan.configs[e]!.source='asset:nanjing-roads'}
 validatePlan(task.plan);const run=startRun(task,'success',now-3*86400000);for(let t=0;t<80000;t+=3000)tickRun(run,now-3*86400000+t)
 const v1=confirmVersion(task,run,'公开几何与可控冲突场景',now-2*86400000);db.tasks.unshift(task)
 const source={taskId:task.id,datasetId:task.datasetId,versionId:v1.id}
 const done=createDetection(db,source,true,now-86400000);executeDetection(db,done.id,done.selectedRules,'success',now-86400000);tickConflicts(db,now-86400000+2000);finishDetection(db,done.id,now-86400000+2000);const resolution=startResolution(db,done.id,now-86400000+3000);for(let i=0;i<40;i++)tickConflicts(db,now-86400000+5000+i*1500);resolution.notified=true
 const v2=confirmVersion(task,task.runs.find(r=>r.id===resolution.runId)!,'空间关系与属性参数协调',now-80000000)
 const normal=createDetection(db,{...source,versionId:v2.id},true,now-60000);executeDetection(db,normal.id,normal.selectedRules,'empty',now-60000);tickConflicts(db,now-58000);finishDetection(db,normal.id,now-58000)
 const pending=createDetection(db,source,true,now-30000);executeDetection(db,pending.id,pending.selectedRules,'success',now-30000);tickConflicts(db,now-28000);finishDetection(db,pending.id,now-28000)
 state.exampleRevision=2
}
