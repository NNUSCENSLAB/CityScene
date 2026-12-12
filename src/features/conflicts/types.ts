import type { Element, Plan, ReportReference } from '../tasks/domain/model'
import type { Geometry } from 'geojson'
export type DataKey = Element | 'roads'
export interface Rule { id: string; name: string; domain: '自然' | '人文'; elements: Element[]; family: '空间结构关系' | '成因机制关系'; category: string; requires: DataKey[][]; source: '体系图' | '扩展示例'; version: 1 }
export interface Source { taskId: string; datasetId: string; versionId?: string; runId?: string }
export interface Metric { name:string; unit:string; before:number; after?:number; expected:number; criterion?:{min?:number;max?:number}; origin:'几何计算'|'场景设定'; method:string }
export interface RelatedObject { element: Element; geometry: Geometry; name?:string; sourceId?:string }
export interface ConflictObject { id: string; ruleId: string; name: string; severity: '严重' | '一般' | '轻微'; elements: Element[]; geometry?: Geometry; related: RelatedObject[]; relatedAfter?: RelatedObject[]; metrics?: Metric[]; adjustedElements?:Element[]; dataOrigin?:string; objectNames?:string[]; plannedGeometry?:Geometry; description: string; strategy: string; state: '待处理' | '处理中' | '已处理' | '处理失败'; attempts: number; dueAt?: number; error?: string; after?: Geometry }
export interface Detection {
 id: string; source: Source; label: string; name: string; revision: string; refs: Partial<Record<Element, string>>; plan: Plan; rules: Rule[]; selectedRules: string[];
 dataSource?:{id:string;name:string;attribution:string;url:string}; status: '待执行' | '检测中' | '待确认' | '已完成' | '失败'; scenario: 'success' | 'empty' | 'failure'; createdAt: string; completedAt?: string; dueAt?: number; attempt: number; error?: string; objects: ConflictObject[]; resolutionId?: string; selectedId?: string; report?: ReportSnapshot
}
export interface Resolution { id: string; detectionId: string; runId: string; status: '消解中' | '复检中' | '已完成' | '处理失败' | '已放弃'; createdAt: string; completedAt?: string; dueAt?: number; error?: string; recheck?: { passed: boolean; remaining: number; references: Partial<Record<Element,string>> }; notified?: boolean; report?: ReportSnapshot }
export interface ReportSnapshot { reference: ReportReference; title: string; task: string; label: string; source: Source; createdAt: string; ruleNames: string[]; objects: ConflictObject[]; conclusion: string; dataSource?:Detection['dataSource']; plan: Pick<Plan,'region'|'boundary'|'crs'|'period'> }
export interface ConflictStore { schemaVersion: 1; exampleRevision?:2; detections: Detection[]; resolutions: Resolution[] }
