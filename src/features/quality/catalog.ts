import { elementNames, resources } from '../tasks/domain/model'
import type { Element, Plan } from '../tasks/domain/model'
import type { Metric, Profile, Summary } from './types'
export const defaultProfile:Profile={id:'quality-default-v1',name:'默认质量评估方案 V1',semanticWeight:.5,relationWeight:.5,threshold:80,layerThreshold:80}
const human:Element[]=['population','vehicles','bicycles']
const mean=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:undefined
export const fields:Record<Element,string>={terrain:'高程、有效值标识',river:'类别、水宽、水深',lake:'类别、水位',trees:'类别、树高、冠幅',farmland:'覆盖类别、覆盖率',grass:'覆盖类别、覆盖率',population:'轨迹标识、时间、速度、对象类别',vehicles:'轨迹标识、时间、速度、车型',bicycles:'轨迹标识、时间、速度、对象类别'}
export function makeMetrics(plan:Plan,refs:Partial<Record<Element,string>>):Metric[]{
 const keys=new Set<string>(Object.keys(refs))
 if(resources.some(r=>r.type==='roads'&&(plan.references.includes(r.id)||Object.values(plan.configs).some(c=>c?.source===r.id))))keys.add('roads')
 const result:Metric[]=[]
 function add(id:string,name:string,layer:Metric['layer'],category:string,elements:Element[],requires:string[][],applicable:boolean,criterion:string,blocking=false){
 const missing=requires.filter(group=>!group.some(x=>keys.has(x)))
 result.push({id,name,layer,category,elements,domain:elements.some(e=>human.includes(e))?'人文':'自然',requiredInputs:requires,unit:'%',threshold:blocking?100:80,blocking,criterion,fields:layer==='语义层次'?fields[elements[0]!]:'关联要素及约束参数',state:!applicable?'不适用':missing.length?'缺少输入':'待评估',reason:!applicable?'无对应目标或关联要素':missing.length?'缺少 '+missing.map(g=>g.map(e=>e==='roads'?'道路':elementNames[e as Element]).join(' / ')).join('、'):undefined,origin:'场景设定',method:'通过样本数 / 应检样本数 × 100',attempts:0,problems:[]})
 }
 for(const e of plan.targets){
  add(`semantic-${e}-complete`,'必需属性完整率','语义层次',elementNames[e],[e],[[e]],true,'必填字段均有有效值')
  add(`semantic-${e}-type`,'属性类型规范率','语义层次',elementNames[e],[e],[[e]],true,'字段类型、枚举与时间格式符合方案',true)
  add(`semantic-${e}-range`,'数值范围有效率','语义层次',elementNames[e],[e],[[e]],true,e==='terrain'?'高程在场景约定 −50～500 m':e==='river'?'水宽 0.5～200 m；水深 0.1～30 m':e==='lake'?'水位在场景约定 −50～500 m':e==='trees'?'树高 0.5～60 m；冠幅 0.2～30 m':e==='grass'||e==='farmland'?'覆盖率 0～100%':`速度 0～${e==='population'?12:e==='bicycles'?60:160} km/h；时间顺序有效`)
  add(`semantic-${e}-spatial`,e==='terrain'?'有效格网率':human.includes(e)?'轨迹有效率':'几何有效率','语义层次',elementNames[e],[e],[[e]],true,e==='terrain'?'有效格网具有有限高程值':human.includes(e)?'轨迹点有效且时间单调':'几何非空且符合对应类型',true)
 }
 const has=(e:Element)=>Boolean(refs[e]),target=(...es:Element[])=>es.some(e=>plan.targets.includes(e))
 add('river-network','河网拓扑连通率','关系层次','空间结构关系',['river'],[['river']],target('river'),'应连接端点距离 ≤ 1 m')
 add('river-lake','河湖连接符合率','关系层次','空间结构关系',['river','lake'],[['river'],['lake']],target('river','lake')&&(has('river')||target('river'))&&(has('lake')||target('lake')),'应连接的河流端点与湖泊边界距离 ≤ 1 m')
 add('tree-spacing','树木间距符合率','关系层次','空间结构关系',['trees'],[['trees']],target('trees'),'最近邻间距 ≥ 3 m')
 for(const e of ['trees','farmland','grass'] as Element[])add(`water-${e}`,'水体植被邻近符合率','关系层次','空间结构关系',[e,...(has('river')?['river' as Element]:has('lake')?['lake' as Element]:[])],[[e],['river','lake']],target(e),'场景指定邻水对象距离 5～30 m')
 add('river-terrain','河网地形汇水一致率','关系层次','成因机制关系',['river','terrain'],[['river'],['terrain']],target('river'),'沿水流方向坡降 ≥ 0‰')
 add('lake-level','湖泊水位高程协调率','关系层次','成因机制关系',['lake','terrain'],[['lake'],['terrain']],target('lake'),'水位不高于对应岸线高程')
 add('tree-terrain','地形树木适宜率','关系层次','成因机制关系',['trees','terrain'],[['trees'],['terrain']],target('trees'),'场景树种生境坡度 ≤ 30°')
 for(const e of human)add(`road-${e}`,'人文轨迹道路符合率','关系层次','空间结构关系',[e],[[e],['roads']],target(e),`轨迹至道路距离 ≤ ${e==='population'?6:5} m`)
 return result
}
export function scoreMetric(metric:Metric):number|undefined {
 if(metric.state!=='已完成'||!Number.isInteger(metric.total)||!Number.isInteger(metric.passed)||metric.total!<=0||metric.passed!<0||metric.passed!>metric.total!)return undefined
 return metric.passed!/metric.total!*100
}
export function summarizeQuality(metrics:Metric[],profile:Profile=defaultProfile):Summary {
 const applicable=metrics.filter(m=>m.state!=='不适用'),done=applicable.filter(m=>scoreMetric(m)!==undefined)
 const semantic=done.filter(m=>m.layer==='语义层次'),relation=done.filter(m=>m.layer==='关系层次')
 const elementScores=[...new Set(semantic.map(m=>m.elements[0]!))].map(e=>mean(semantic.filter(m=>m.elements[0]===e).map(m=>scoreMetric(m)!))!)
 const s=mean(elementScores),r=mean(relation.map(m=>scoreMetric(m)!)),score=s!==undefined&&r!==undefined?s*profile.semanticWeight+r*profile.relationWeight:undefined
 const blockingFailures=done.filter(m=>m.blocking&&scoreMetric(m)!<m.threshold).length
 const coverage=applicable.length?done.length/applicable.length:0
 const conclusion:Summary['conclusion']=coverage<1?'评估不完整':score===undefined?'局部评估':score>=profile.threshold&&s!>=profile.layerThreshold&&r!>=profile.layerThreshold&&!blockingFailures?'评估通过':'评估未通过'
 return {semantic:s,relation:r,score,coverage,applicable:applicable.length,completed:done.length,excluded:metrics.length-applicable.length,blockingFailures,conclusion}
}
export const formatScore=(value?:number)=>value===undefined?'—':value.toFixed(1)
