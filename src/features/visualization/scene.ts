import type { FeatureCollection, Feature } from 'geojson'
export type SampleId = string
export type ViewMode = '2d' | '3d'
export type Bounds = [number, number, number, number]
export interface Sample { id: SampleId; name: string; type: string; source: string; color: string; bounds: Bounds }
export const samples: Sample[] = [
  { id:'nanjing', name:'南京水系与道路', type:'线 / 面', source:'OpenStreetMap · ODbL 1.0', color:'#82b6d0', bounds:[118.71,31.99,118.9,32.13] },
  { id:'blocks', name:'三维体块示例', type:'面 / 高度（米）', source:'构造示例', color:'#718cac', bounds:[118.775,32.042,118.791,32.053] },
  { id:'vegetation', name:'植被示例', type:'树木点', source:'构造示例', color:'#4f8d68', bounds:[118.774,32.04,118.802,32.062] },
]
export interface SceneLayer { sample: Sample; state: '未加载' | '加载中' | '已加载' | '加载失败'; visible: boolean; opacity: number; count: number; error: string }
export interface SceneAdapter {
  add(sample: Sample, data: FeatureCollection): void
  update(layer: SceneLayer, mode: ViewMode): void
  remove(id: SampleId): void
}
export async function loadSample(id: SampleId, signal: AbortSignal): Promise<FeatureCollection> {
  if (id === 'nanjing') {
    const response = await fetch(`${import.meta.env.BASE_URL}datasets/nanjing-osm.geojson`, {signal})
    if (!response.ok) throw new Error(`资源读取失败（${response.status}）`)
    const data = await response.json() as FeatureCollection
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) || !data.features.length) throw new Error('示例数据格式无效')
    return data
  }
  const features: Feature[] = []
  if (id === 'blocks') for (let row=0;row<5;row++) for(let col=0;col<7;col++) {
    const x=118.775+col*0.0022,y=32.042+row*0.0022,w=0.0012,h=0.00135
    features.push({type:'Feature',properties:{name:`体块 ${row*7+col+1}`,height:18+((row*19+col*13)%65),source:'构造示例'},geometry:{type:'Polygon',coordinates:[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]]}})
  }
  if (id === 'vegetation') for(let i=0;i<160;i++) {
    const x=118.774+(i%20)*0.00145+Math.sin(i*3)*0.0003,y=32.04+Math.floor(i/20)*0.003+Math.cos(i*7)*0.0004
    features.push({type:'Feature',properties:{name:`树木 ${i+1}`,category:i%3?'乔木':'灌木',source:'构造示例'},geometry:{type:'Point',coordinates:[x,y]}})
  }
  return {type:'FeatureCollection',features}
}
export class Scene {
  readonly layers: SceneLayer[]
  mode: ViewMode = '2d'
  private pending = new Map<SampleId,Promise<void>>()
  private controller = new AbortController()
  private disposed = false
  constructor(private adapter: SceneAdapter, private changed:()=>void, private loader = loadSample, catalogue:Sample[] = samples) { this.layers=catalogue.map(sample=>({sample,state:'未加载',visible:true,opacity:100,count:0,error:''})) }
  load(id: SampleId): Promise<void> {
    if(this.disposed) return Promise.resolve()
    const item=this.layers.find(l=>l.sample.id===id)!
    if(item.state==='已加载') return Promise.resolve()
    const previous=this.pending.get(id);if(previous)return previous
    item.state='加载中';item.error='';this.changed()
    const promise=Promise.resolve().then(()=>this.loader(id,this.controller.signal)).then(data=>{
      if(this.disposed)return
      this.adapter.add(item.sample,data);item.state='已加载';item.count=data.features.length;this.adapter.update(item,this.mode)
    }).catch(error=>{
      if(this.disposed)return
      this.adapter.remove(id);item.state='加载失败';item.error=error instanceof Error?error.message:'数据加载失败'
    }).finally(()=>{this.pending.delete(id);if(!this.disposed)this.changed()})
    this.pending.set(id,promise);return promise
  }
  setLayer(id:SampleId, change:Partial<Pick<SceneLayer,'visible'|'opacity'>>) {
    if(this.disposed)return
    const item=this.layers.find(l=>l.sample.id===id)!
    Object.assign(item,change);item.opacity=Math.max(0,Math.min(100,item.opacity))
    if(item.state==='已加载')this.adapter.update(item,this.mode)
    this.changed()
  }
  setMode(mode:ViewMode) { this.mode=mode;this.layers.filter(l=>l.state==='已加载').forEach(l=>this.adapter.update(l,mode));this.changed() }
  remove(id:SampleId) { const item=this.layers.find(l=>l.sample.id===id)!;if(item.state==='加载中')return;this.adapter.remove(id);Object.assign(item,{state:'未加载',count:0,error:'',visible:true,opacity:100});this.changed() }
  dispose() { this.disposed=true;this.controller.abort() }
}
