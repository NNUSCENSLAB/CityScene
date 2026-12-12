import { resolveVersionContext } from '../tasks/domain/versionContext'
import type { Database, Task, Run } from '../tasks/domain/model'
import { elementNames } from '../tasks/domain/model'
import { productionRun, datasetAssets } from '../assets/model'
import { sampleFor } from '../assets/files'
import files from './dataset-files.json'
import shenzhenFiles from './shenzhen-files.json'
import { matchesShenzhenPlan } from '../geodata/profile'
import type { FeatureCollection, Geometry } from 'geojson'
import type { Bounds, Sample } from './scene'

// This is a viewing action, never a new execution node or lifecycle status.
export function workflowVisualizationVersion(task:Task, run?:Run) {
  if (!run) return task.versions.at(-1)
  return run.disposition==='confirmed' ? task.versions.find(v=>v.id===run.versionId&&v.runId===run.id) : undefined
}
export function datasetViewContext(db:Database, query:Record<string,unknown>) {
  if(query.runId!==undefined)return undefined
  const value=resolveVersionContext(db,query.taskId,query.datasetId,query.versionId)
  if(!value)return undefined
  const asset=datasetAssets(db).find(a=>a.id===value.task.datasetId)!
  const sample=sampleFor(asset,value.version)
  const publicDemo=matchesShenzhenPlan(value.version.plan)&&Boolean(productionRun(asset,value.version))
  const entries:DatasetEntry[]=publicDemo?shenzhenFiles.filter(file=>Boolean(value.version.components[file.element as keyof typeof value.version.components])).map(file=>({...file,sourceLabel:'深圳 OSM 公开几何 · 模拟生成'})):sample?files.filter(f=>f.package===sample.filename):[]
  const corrections:import('../conflicts/types').RelatedObject[]=[]
  if(publicDemo){
    const run=value.task.runs.find(r=>r.id===value.version.runId)!
    const chain=[];for(let a=run.adjustment;a;a=a.previous)chain.unshift(a)
    for(const a of chain){
      const detection=db.conflicts?.detections.find(d=>d.id===a.detectionId)
      const resolution=db.conflicts?.resolutions.find(r=>r.id===a.id)
      if(a.status!=='complete'||resolution?.status!=='已完成'||!detection)continue
      for(const object of detection.objects)for(const related of object.relatedAfter??[])if(object.adjustedElements?.includes(related.element))corrections.push(related)
    }
  }
  return {...value,entries,corrections,unavailableElements:publicDemo?Object.keys(value.version.components).filter(e=>!entries.some(file=>file.element===e)).map(e=>elementNames[e as keyof typeof elementNames]):[],dataLabel:publicDemo?'深圳公开数据演示':'Mock 数据集文件'}
}
export interface DatasetEntry {package:string;url:string;element:string;sha256:string;sourceLabel?:string}
export function datasetSample(file:DatasetEntry, data:FeatureCollection):Sample {
  const points:number[][]=[]
  function visit(v:unknown){if(!Array.isArray(v))return;if(typeof v[0]==='number')points.push(v as number[]);else v.forEach(visit)}
  function collect(g:Geometry){if(g.type==='GeometryCollection')g.geometries.forEach(collect);else visit(g.coordinates)}
  data.features.forEach(f=>collect(f.geometry))
  if(!points.length||points.some(p=>!p.every(Number.isFinite)||Math.abs(p[0]!)>180||Math.abs(p[1]!)>=85))throw Error('数据集坐标不可用于地图显示')
  const bounds:Bounds=[Math.min(...points.map(p=>p[0]!)),Math.min(...points.map(p=>p[1]!)),Math.max(...points.map(p=>p[0]!)),Math.max(...points.map(p=>p[1]!))]
  return {id:`dataset-${file.element}`,name:elementNames[file.element as keyof typeof elementNames],type:'GeoJSON',source:file.sourceLabel??'Mock 数据集文件',color:file.element==='trees'?'#348454':file.element==='grass'?'#80ae61':'#165dff',bounds}
}

export function adjustedDatasetGeometry(data:FeatureCollection,entry:DatasetEntry,corrections:import('../conflicts/types').RelatedObject[]):FeatureCollection {
  const features=structuredClone(data.features)
  corrections.filter(c=>c.element===entry.element).forEach((c,index)=>{
    const existing=c.sourceId?features.find(f=>String(f.id??f.properties?.id)===c.sourceId):undefined
    if(existing)existing.geometry=JSON.parse(JSON.stringify(c.geometry))
    else features.push({type:'Feature',id:`adjusted-${entry.element}-${index}`,properties:{name:c.name??'消解后对象',source:'模拟消解结果'},geometry:JSON.parse(JSON.stringify(c.geometry))})
  })
  return {type:'FeatureCollection',features}
}
