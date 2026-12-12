import { shenzhenData } from '../geodata/shenzhen'
import { clone } from '../tasks/domain/model'
import type { Element } from '../tasks/domain/model'
import type { ConflictObject, Detection, Metric, RelatedObject } from './types'
import type { Feature, Geometry, Position } from 'geojson'
import { nanjingData } from './data/nanjing'
const rad=Math.PI/180
const round=(n:number)=>Math.round(n*100)/100
export function distance(a:Position,b:Position){const dy=(b[1]!-a[1]!)*rad,dx=(b[0]!-a[0]!)*rad;const h=Math.sin(dy/2)**2+Math.cos(a[1]!*rad)*Math.cos(b[1]!*rad)*Math.sin(dx/2)**2;return 6371008.8*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)))}
export function move(p:Position,east:number,north:number):Position{return [p[0]!+east/(111195.08*Math.cos(p[1]!*rad)),p[1]!+north/111195.08]}
function coordinates(g:Geometry):Position[]{if(g.type==='Point')return [g.coordinates];if(g.type==='LineString'||g.type==='MultiPoint')return g.coordinates;if(g.type==='Polygon')return g.coordinates[0]??[];if(g.type==='MultiLineString')return g.coordinates.flat();if(g.type==='MultiPolygon')return g.coordinates.flatMap(p=>p[0]??[]);return []}
function nearest(p:Position,line:Position[]){let result=line[0]??p,best=Infinity;const k=Math.cos(p[1]!*rad);for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!,dx=(b[0]!-a[0]!)*k,dy=b[1]!-a[1]!,t=Math.max(0,Math.min(1,((p[0]!-a[0]!)*k*dx+(p[1]!-a[1]!)*dy)/(dx*dx+dy*dy||1)));const q=[a[0]!+(b[0]!-a[0]!)*t,a[1]!+(b[1]!-a[1]!)*t];const d=distance(p,q);if(d<best){best=d;result=q}}return {point:result,distance:best}}
const point=(p:Position):Geometry=>({type:'Point',coordinates:p})
const line=(p:Position[]):Geometry=>({type:'LineString',coordinates:p})
const related=(element:Element,geometry:Geometry,name:string,sourceId?:string):RelatedObject=>({element,geometry,name,sourceId})
function sampleFeature(d:Detection,kind:'river'|'water'|'roads',index:number):Feature{
 const b=d.plan.boundary.split(',').map(Number)
 const sourceData=d.dataSource?.id==='shenzhen-osm'?shenzhenData:d.dataSource?.id==='nanjing-osm'?nanjingData:undefined
 const matches=sourceData?sourceData.features.filter(f=>f.properties?.kind===kind&&f.geometry.type===(kind==='water'?'Polygon':'LineString')&&coordinates(f.geometry).length>3&&(kind!=='roads'||distance(coordinates(f.geometry)[0]!,coordinates(f.geometry).at(-1)!)>1)):[]
 if(matches.length){const named=matches.filter(f=>f.properties?.name&&!String(f.properties.name).startsWith('未命名'));return (named.length?named:matches)[index%(named.length||matches.length)]!}
 const x=b[0]!+(b[2]!-b[0]!)*(.25+(index%4)*.14),y=b[1]!+(b[3]!-b[1]!)*(.32+Math.floor(index/4)*.12),sx=(b[2]!-b[0]!)*.12,sy=(b[3]!-b[1]!)*.1
 const pts=Array.from({length:22},(_,i)=>{const t=i/21;return [x+sx*(t-.5),y+sy*(Math.sin(t*3.5)*.24+t*.45)]})
 const geometry:Geometry=kind==='water'?{type:'Polygon',coordinates:[Array.from({length:33},(_,i)=>{const a=i/32*Math.PI*2;return [x+sx*.4*Math.cos(a)*(1+.12*Math.sin(3*a)),y+sy*.34*Math.sin(a)]})]}:line(pts)
 if(geometry.type==='Polygon'){const ring=geometry.coordinates[0]!;ring[ring.length-1]=ring[0]!}
 return {type:'Feature',id:`constructed-${kind}-${index}`,properties:{id:`constructed-${kind}-${index}`,name:kind==='water'?'样例湖泊':kind==='river'?'样例河段':'样例道路',source:'场景构造'},geometry}
}
const metric=(name:string,unit:string,before:number,expected:number,criterion:Metric['criterion'],method:string,origin:Metric['origin']='几何计算'):Metric=>({name,unit,before:round(before),expected:round(expected),criterion,method,origin})
export function makeObjects(d:Detection):ConflictObject[]{
 const valid=['EPSG:4490','EPSG:4326'].includes(d.plan.crs)&&d.plan.boundary.split(',').map(Number).every(Number.isFinite)
 return d.rules.map((r,index)=>{
 const waterElement:Element=d.refs.lake?'lake':'river'
 const river=sampleFeature(d,'river',index),lake=sampleFeature(d,d.refs.lake?'water':'river',index),road=sampleFeature(d,'roads',index)
 const rp=coordinates(river.geometry),lp=coordinates(lake.geometry),roadp=coordinates(road.geometry)
 const ri=Math.max(1,Math.floor(rp.length/2)),rc=rp[ri]!,lc=lp[Math.floor(lp.length/3)]!,roadc=roadp[Math.floor(roadp.length/2)]!
 const riverName=String(river.properties?.name),lakeName=String(lake.properties?.name),roadName=String(road.properties?.name)
 let location=rc,afterLocation=rc,before:RelatedObject[]=[],after:RelatedObject[]=[],metrics:Metric[]=[],description='',strategy='局部几何调整',names:string[]=[]
 const element=r.elements.find(e=>d.plan.targets.includes(e)&&d.refs[e])??r.elements.find(e=>d.refs[e])??'river'
 if(r.id==='river-topology'){
  const broken=move(rc,18,6),gap=distance(broken,rc);location=broken;afterLocation=rc
  const left=rp.slice(0,ri+1);left[left.length-1]=broken
  before=[related('river',{type:'MultiLineString',coordinates:[left,rp.slice(ri)]},riverName,String(river.id))];after=[related('river',river.geometry,riverName,String(river.id))]
  metrics=[metric('河段端点间距','m',gap,0,{max:1},'WGS84 球面端点距离；连通容差为场景阈值')];description=`${riverName}样例分段的端点间距 ${round(gap)} m，超过 1 m 连通容差。`;strategy='将偏移端点吸附到共同连接点，保持其余河道顶点';names=[`${riverName} / 分段 A`,`${riverName} / 分段 B`]
 }else if(r.id==='river-lake'){
  const end=move(lc,22,16),start=move(lc,120,70);location=end;afterLocation=lc
  before=[related(waterElement,lake.geometry,lakeName,String(lake.id)),related('river',line([start,move(lc,65,35),end]),`${lakeName}样例接驳河段`)];after=[before[0]!,related('river',line([start,move(lc,65,35),lc]),`${lakeName}样例接驳河段`)]
  const gap=nearest(end,lp).distance;metrics=[metric('河口至湖岸距离','m',gap,0,{max:1},'点到湖岸线段的最近距离，阈值为场景连通容差')];description=`${lakeName}样例接驳河口未贴合湖岸，最近距离 ${round(gap)} m。`;strategy='延伸样例接驳河段并吸附湖岸连接点';names=[lakeName,`${lakeName}样例接驳河段`]
 }else if(r.id==='tree-distance'){
  const t1=move(lc,30,15),t2=move(t1,1.15,.25),t3=move(t1,4,0);location=t2;afterLocation=t3
  before=[related('trees',{type:'MultiPoint',coordinates:[t1,t2]},'样例树木 T-01 / T-02')];after=[related('trees',{type:'MultiPoint',coordinates:[t1,t3]},'样例树木 T-01 / T-02')]
  metrics=[metric('相邻树木间距','m',distance(t1,t2),distance(t1,t3),{min:3},'同一场景两棵树木中心点的球面距离；最小间距为场景设定')];description='样例树木 T-01 与 T-02 的间距小于 3 m。';strategy='保持 T-01 固定，将 T-02 移至 4 m 间距位置';names=['样例树木 T-01','样例树木 T-02']
 }else if(r.id==='water-vegetation'){
  const probes=Array.from({length:16},(_,i)=>move(lc,65*Math.cos(i*Math.PI/8),65*Math.sin(i*Math.PI/8)));const p=probes.sort((a,b)=>nearest(b,lp).distance-nearest(a,lp).distance)[0]!;const n=nearest(p,lp);const ratio=8/(n.distance||1);const target=[n.point[0]!+(p[0]!-n.point[0]!)*ratio,n.point[1]!+(p[1]!-n.point[1]!)*ratio]
  location=p;afterLocation=target;const e=r.elements.find(e=>['trees','grass','farmland'].includes(e)&&d.refs[e])??'grass'
  before=[related(waterElement,lake.geometry,lakeName,String(lake.id)),related(e,point(p),'样例滨水植被样点')];after=[before[0]!,related(e,point(target),'样例滨水植被样点')]
  metrics=[metric('植被样点距水体参考线','m',n.distance,nearest(target,lp).distance,{min:5,max:30},'点到水体边界或参考线的最近距离；5–30 m 为本场景设定的邻近带')];description=`样例植被样点距离${lakeName}岸线 ${round(n.distance)} m，超出本场景 5–30 m 邻近带。`;strategy='在岸外邻近带内调整植被样点，保持水体边界';names=[lakeName,'样例滨水植被样点']
 }else if(r.id==='river-terrain'){
  const length=rp.slice(1).reduce((sum,p,i)=>sum+distance(rp[i]!,p),0);location=rp.at(-1)!;afterLocation=location
  before=[related('river',river.geometry,riverName,String(river.id))];after=clone(before)
  metrics=[metric('参考河段长度','m',length,length,undefined,'河道折线各段球面距离之和'),metric('上游相对高程','m',23,23,undefined,'场景高程控制点，非实测高程','场景设定'),metric('下游相对高程','m',25,21.8,undefined,'场景高程控制点，非实测高程','场景设定'),metric('河道平均坡降','‰',(23-25)/length*1000,(23-21.8)/length*1000,{min:0},'上下游场景高差 / 实际河段长度 × 1000','场景设定')];description=`${riverName}样例上下游高程为 23 m / 25 m，出现逆向坡降。`;strategy='保持上游控制点，将下游场景相对高程调整为 21.8 m';names=[`${riverName}上游控制点`,`${riverName}下游控制点`]
 }else if(r.id==='lake-level'){
  location=lc;afterLocation=lc;before=[related(waterElement,lake.geometry,lakeName,String(lake.id))];after=clone(before)
  metrics=[metric('场景水位标高','m',14.2,13.2,undefined,'场景相对高程，非实测水位','场景设定'),metric('最低岸线场景高程','m',13.6,13.6,undefined,'场景岸线控制值，非实测 DEM','场景设定'),metric('水位超出岸线高程','m',.6,-.4,{max:0},'场景水位减最低岸线场景高程','场景设定')];description=`${lakeName}样例水位 14.2 m 高于岸线控制值 13.6 m。`;strategy='保持岸线，将场景水位调整为 13.2 m';names=[lakeName,'样例岸线高程控制点']
 }else if(r.id==='tree-terrain'){
  const a=move(lc,45,35),b=move(lc,35,15);location=a;afterLocation=b;before=[related('trees',point(a),'样例树木 T-03')];after=[related('trees',point(b),'样例树木 T-03')]
  metrics=[metric('样点场景坡度','°',38,18,{max:30},'样例适宜性分区给定坡度，非真实 DEM 计算','场景设定'),metric('树木迁移距离','m',0,distance(a,b),undefined,'调整前后树木位置的球面距离')];description='样例树木 T-03 位于场景坡度 38° 的限制分区，超过本场景 30° 阈值。';strategy='迁移至场景坡度 18° 的可用分区';names=['样例树木 T-03','样例适宜性分区']
 }else if(r.id==='river-shape'){
  const a=move(rc,-24,-18),b=move(rc,24,18),c=move(rc,-24,18),e=move(rc,24,-18);location=rc;afterLocation=move(rc,0,8)
  before=[related('river',line([a,b,c,e]),`${riverName}样例局部线形`)];after=[related('river',line([a,move(rc,-8,7),move(rc,8,7),e]),`${riverName}样例局部线形`)]
  metrics=[metric('非相邻线段自交数','处',1,0,{max:0},'构造折线的非相邻线段相交计数')];description=`${riverName}样例局部线形存在 1 处非相邻线段自交。`;strategy='调整局部控制顶点，移除自交并保持首尾控制点';names=[`${riverName}样例局部线形`]
 }else if(r.id==='vegetation-direction'){
  const a=move(lc,-18,0),b=move(lc,18,0);location=a;afterLocation=b;const e=r.elements.find(e=>['trees','grass','farmland'].includes(e)&&d.refs[e])??'grass'
  before=[related(waterElement,lake.geometry,lakeName,String(lake.id)),related(e,point(a),'样例定向植被样点')];after=[before[0]!,related(e,point(b),'样例定向植被样点')]
  metrics=[metric('相对控制点方位角','°',270,90,{min:45,max:135},'正北为 0°；45–135° 是本场景指定方向，不是通用生态规则','场景设定')];description='样例植被样点位于控制点西侧，违反本场景东侧分布约束。';strategy='将样点迁移到控制点东侧';names=[lakeName,'样例定向植被样点']
 }else{
  const e=element==='population'?'population':r.id==='bicycle-range'||r.id==='traffic-direction'&&!d.refs.vehicles?'bicycles':'vehicles',direction=r.id==='traffic-direction'
  const a=roadp[0]!,b=roadp.at(-1)!,bearing=Math.atan2((b[0]!-a[0]!)*Math.cos(roadc[1]!*rad),b[1]!-a[1]!),normal=bearing+Math.PI/2,shift=direction?0:e==='population'?28:38
  const beforePts=direction?[...roadp].reverse():roadp.map(p=>move(p,Math.sin(normal)*shift,Math.cos(normal)*shift)),afterPts=roadp
  location=beforePts[Math.floor(beforePts.length/2)]!;afterLocation=roadc
  before=[related(e,line(beforePts),'场景轨迹样本'),related(e,road.geometry,roadName,String(road.id))];after=[related(e,line(afterPts),'场景轨迹样本'),before[1]!]
  metrics=direction?[metric('轨迹与指定方向夹角','°',180,0,{max:15},'场景指定道路方向与轨迹首尾方向的夹角','场景设定')]:[metric(e==='population'?'通道中心线偏离距离':'轨迹最大横向偏移','m',Math.max(...beforePts.map(p=>nearest(p,roadp).distance)),0,{max:e==='population'?6:5},'轨迹采样点到参考道路折线的最大最近距离；阈值为场景设定')]
  description=direction?`${roadName}样例轨迹与场景指定方向相反。`:`${roadName}样例轨迹最大偏移 ${metrics[0]!.before} m，超过场景容差。`;strategy=direction?'按场景指定方向重排轨迹顶点':'将场景轨迹采样点匹配到参考通道中心线';names=[roadName,'场景轨迹样本']
 }
 const severity=metrics.some(m=>m.criterion?.max!==undefined&&m.before>m.criterion.max*3&&m.unit==='m')?'严重':r.family==='成因机制关系'?'一般':index%3===0?'严重':'轻微'
 const adjustedElement:Element=r.id.startsWith('tree-')?'trees':['water-vegetation','vegetation-direction'].includes(r.id)?r.elements.find(e=>['trees','grass','farmland'].includes(e)&&d.refs[e])! :r.id==='lake-level'?'lake':r.id.startsWith('river-')?'river':r.id==='bicycle-range'||r.id==='traffic-direction'&&!d.refs.vehicles?'bicycles':element
 return {adjustedElements:[adjustedElement],id:`${d.id}-object-${index+1}`,ruleId:r.id,name:r.name,severity,elements:r.elements.filter(e=>d.refs[e]),geometry:valid?point(location):undefined,plannedGeometry:valid?point(afterLocation):undefined,related:valid?before:[],relatedAfter:valid?after:[],metrics,objectNames:names,dataOrigin:d.dataSource?'公开基础几何 + 可控场景冲突':'场景构造几何与参数',description,strategy,state:'待处理',attempts:0}
 })
}
export function simulateAdjustment(_d:Detection,object:ConflictObject){return {geometry:object.plannedGeometry??object.geometry,related:clone(object.relatedAfter??object.related),metrics:object.metrics?.map(m=>({...m,after:m.expected}))}}
