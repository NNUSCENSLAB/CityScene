import type { Element, Plan, ReportReference } from '../tasks/domain/model'
export interface Source { taskId:string; datasetId:string; versionId?:string; runId?:string }
export type Layer = '语义层次' | '关系层次'
export type MetricState = '不适用' | '缺少输入' | '待评估' | '评估中' | '已完成' | '执行失败' | '样本不足'
export interface Metric {
 id:string; name:string; layer:Layer; category:string; elements:Element[]; domain:'自然'|'人文'; requiredInputs:string[][]; unit:'%'; threshold:number; blocking:boolean;
 criterion:string; fields:string; state:MetricState; reason?:string; passed?:number; total?:number; score?:number; origin:string; method:string; attempts:number;
 problems:{id:string;object:string;description:string}[]
}
export interface Profile { id:string; name:string; semanticWeight:number; relationWeight:number; threshold:number; layerThreshold:number }
export interface Summary { semantic?:number; relation?:number; score?:number; coverage:number; applicable:number; completed:number; excluded:number; blockingFailures:number; conclusion:'评估通过'|'评估未通过'|'评估不完整'|'局部评估' }
export interface Assessment {
 id:string; source:Source; name:string; label:string; plan:Plan; refs:Partial<Record<Element,string>>; revision:string; profile:Profile; metrics:Metric[];
 status:'评估中'|'已完成'|'评估失败'|'已取消'|'来源失效'; scenario:'standard'|'low'|'timeout'|'missing'|'empty'; attempt:number; createdAt:string; completedAt?:string; dueAt?:number; error?:string;
 summary?:Summary; report?:ReportReference; dataOrigin:string
}
export interface QualityStore { schemaVersion:1; exampleRevision?:1; evaluations:Assessment[] }
