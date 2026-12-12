<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FeatureCollection } from 'geojson'
import { readDatabase, STORAGE_KEY } from '../features/tasks/data/repository'
import { datasetViewContext, datasetSample, adjustedDatasetGeometry } from '../features/visualization/context'
import { Map as LibreMap, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl'
import type { MapMouseEvent } from 'maplibre-gl'
import { Space as ASpace, Slider } from '@arco-design/web-vue'
import { IconLayers, IconImport, IconClose, IconDown, IconUp, IconDelete, IconLocation, IconRefresh, IconCheck } from '@arco-design/web-vue/es/icon'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Scene } from '../features/visualization/scene'
import type { SampleId } from '../features/visualization/scene'
import { MeasurementSession, measure, formatMeasurement } from '../features/visualization/measurement'
import type { MeasureKind, Point } from '../features/visualization/measurement'
import { createMapAdapter, installMeasurementLayers, updateMeasurements } from '../features/visualization/mapLayers'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../styles/visualization.css'

setWorkerUrl(workerUrl)
const route=useRoute(),router=useRouter()
const host=ref<HTMLElement>()
const targetRequested=computed(()=>['taskId','datasetId','versionId','runId'].some(key=>route.query[key]!==undefined))
const targetContext=ref<ReturnType<typeof datasetViewContext>>()
const targetError=ref(''),targetLoading=ref(false)
let datasetController:AbortController|undefined
function readTarget(){
  targetContext.value=undefined;targetError.value=''
  if(!targetRequested.value)return
  try { const raw=localStorage.getItem(STORAGE_KEY);targetContext.value=raw?datasetViewContext(readDatabase(raw),route.query):undefined;if(!targetContext.value)targetError.value='数据集版本不存在或来源不匹配' } catch { targetError.value='无法读取数据集版本' }
}
function returnToWorkflow(){const target=targetContext.value;if(target)router.push({path:`/build/tasks/${encodeURIComponent(target.task.id)}/workflow`,query:{view:'runs',runId:target.version.runId,nodeId:'visualization'}})}
const ready=ref(false),rendered=ref(false),error=ref(''),revision=ref(0),mode=ref<'2d'|'3d'>('2d')
const toolsOpen=ref(false),catalogOpen=ref(false),layersOpen=ref(true),selection=ref<SampleId[]>([]),loading=ref(false)
const basemapVisible=ref(true),basemapError=ref('')
const session=new MeasurementSession()
const measureRevision=ref(0),measureError=ref(''),cursor=ref<Point>()
let map:LibreMap|undefined,scene:Scene|undefined,observer:ResizeObserver|undefined,disposed=false,generation=0,previousDoubleClick=true,threeBearing=-18
const layers=computed(()=>{void revision.value;return scene?.layers.map(layer=>({...layer}))??[]})
const loadedLayers=computed(()=>layers.value.filter(l=>l.state==='已加载'))
const drawing=computed(()=>{void measureRevision.value;return session.drawing})
const kind=computed(()=>{void measureRevision.value;return session.kind})
const results=computed(()=>{void measureRevision.value;return session.results.slice()})
const pointCount=computed(()=>{void measureRevision.value;return session.points.length})
const preview=computed(()=>{
  void measureRevision.value
  if(!session.drawing)return ''
  try{return formatMeasurement(session.kind,measure(session.kind,previewPoints()))}catch{return '—'}
})
function previewPoints() { const points=session.points.slice();if(cursor.value&&points.length&&cursor.value.join(',')!==points.at(-1)?.join(','))points.push(cursor.value);return points }
function syncMeasurements() {
  measureRevision.value++
  if(ready.value&&map)updateMeasurements(map,session.results,session.kind,session.drawing?previewPoints():[])
}
function cancelDraft() { session.cancel();cursor.value=undefined;measureError.value='';if(map){if(previousDoubleClick)map.doubleClickZoom.enable();else map.doubleClickZoom.disable();map.getCanvas().style.cursor=''};syncMeasurements() }
function startMeasure(value:MeasureKind) {
  if(!map||!ready.value)return
  if(!session.drawing)previousDoubleClick=map.doubleClickZoom.isEnabled()
  session.start(value);cursor.value=undefined;measureError.value='';map.doubleClickZoom.disable();map.getCanvas().style.cursor='crosshair';syncMeasurements()
}
function completeMeasure() {
  try{session.finish();cancelDraft()}catch(e){measureError.value=(e as Error).message}
}
function clearMeasures(){cancelDraft();session.clear();syncMeasurements()}
function toggleTools(){toolsOpen.value=!toolsOpen.value;if(!toolsOpen.value)cancelDraft()}
function openCatalog(){cancelDraft();toolsOpen.value=false;selection.value=[];catalogOpen.value=true}
function toggleMode() {
  if(!map||!scene||!ready.value)return
  cancelDraft()
  if(mode.value==='3d')threeBearing=map.getBearing()
  mode.value=mode.value==='2d'?'3d':'2d';scene.setMode(mode.value)
  map.easeTo({pitch:mode.value==='3d'?55:0,bearing:mode.value==='3d'?threeBearing:0,duration:350})
}
function fitSample(id:SampleId) {
  const sample=scene?.layers.find(l=>l.sample.id===id)?.sample;if(!map||!sample)return
  const [west,south,east,north]=sample.bounds
  map.fitBounds([[west,south],[east,north]],{padding:{left:toolsOpen.value?355:90,right:layersOpen.value?340:80,top:65,bottom:90},maxZoom:15,duration:400})
}
async function loadSelection() {
  if(!scene||!selection.value.length)return
  loading.value=true
  const ids=selection.value.slice();await Promise.all(ids.map(id=>scene!.load(id)))
  loading.value=false
  if(disposed)return
  const failed=scene.layers.some(l=>ids.includes(l.sample.id)&&l.state==='加载失败')
  if(!failed){catalogOpen.value=false;fitSample(ids.at(-1)!)}
}
function clickMap(event:MapMouseEvent) {
  if(!session.drawing)return
  // Ignore the second click of a double-click; retain the first vertex.
  if(event.originalEvent.detail>1)return
  session.add([event.lngLat.lng,event.lngLat.lat]);cursor.value=undefined;measureError.value='';syncMeasurements()
}
function keyDown(event:KeyboardEvent){if(event.key==='Escape'&&session.drawing){event.preventDefault();cancelDraft()}}
function destroyMap() { generation++;datasetController?.abort();scene?.dispose();scene=undefined;observer?.disconnect();observer=undefined;map?.remove();map=undefined }
function addBasemap(current:LibreMap) {
  current.addSource('basemap',{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19,attribution:'© OpenStreetMap contributors'})
  const before=current.getStyle().layers.find(layer=>layer.id!=='background')?.id
  current.addLayer({id:'osm-basemap',type:'raster',source:'basemap',layout:{visibility:basemapVisible.value?'visible':'none'},paint:{'raster-opacity':1,'raster-fade-duration':150}},before)
}
function toggleBasemap(value:boolean) {
  basemapVisible.value=Boolean(value)
  if(map?.getLayer('osm-basemap'))map.setLayoutProperty('osm-basemap','visibility',basemapVisible.value?'visible':'none')
}
function retryBasemap() {
  if(!map||!ready.value)return
  basemapError.value=''
  if(map.getLayer('osm-basemap'))map.removeLayer('osm-basemap')
  if(map.getSource('basemap'))map.removeSource('basemap')
  addBasemap(map)
}
function initialize() {
  destroyMap();readTarget();targetLoading.value=false;ready.value=false;rendered.value=false;error.value='';basemapError.value='';basemapVisible.value=true;mode.value='2d';session.clear();measureRevision.value++;revision.value++
  const epoch=generation
  try {
    const current=new LibreMap({container:host.value!,style:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#f0f3f5'}}]},center:[118.8,32.055],zoom:12,attributionControl:false,canvasContextAttributes:{preserveDrawingBuffer:true}})
    map=current
    current.addControl(new NavigationControl({visualizePitch:true}),'top-right')
    current.addControl(new ScaleControl({unit:'metric'}),'bottom-left')
    current.on('error',event=>{if(epoch!==generation||disposed)return;if((event as typeof event & {sourceId?:string}).sourceId==='basemap'){basemapError.value='底图加载失败';return}error.value=`地图绘制失败：${event.error.message}`})
    current.on('load',async()=>{
      if(epoch!==generation||disposed)return
      try{
        addBasemap(current)
        installMeasurementLayers(current)
        const adapter=createMapAdapter(current)
        scene=new Scene(adapter,()=>revision.value++,undefined,targetRequested.value?[]:undefined)
        ready.value=true
        if(targetRequested.value&&targetContext.value?.entries.length){
          targetLoading.value=true
          const target=targetContext.value,controller=new AbortController();datasetController=controller
          try{
            const data=await Promise.all(target.entries.map(async file=>{
              const response=await fetch(`${import.meta.env.BASE_URL}${file.url.replace(/^\//,'')}`,{signal:controller.signal})
              if(!response.ok)throw Error('数据集文件加载失败')
              const bytes=await response.arrayBuffer()
              const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('')
              if(digest!==file.sha256)throw Error('数据集文件与版本不匹配')
              const collection=JSON.parse(new TextDecoder().decode(bytes)) as FeatureCollection
              if(collection.type!=='FeatureCollection'||!Array.isArray(collection.features))throw Error('数据集文件格式无效')
              const displayed=adjustedDatasetGeometry(collection,file,target.corrections)
              return {sample:datasetSample(file,displayed),collection:displayed}
            }))
            if(epoch!==generation||disposed)return
            scene.dispose()
            scene=new Scene(adapter,()=>revision.value++,async id=>data.find(d=>d.sample.id===id)!.collection,data.map(d=>d.sample))
            await Promise.all(data.map(d=>scene!.load(d.sample.id)))
          }catch(e){if(epoch!==generation||disposed)return;targetError.value=(e as Error).message}finally{if(epoch===generation)targetLoading.value=false}
        }else if(!targetRequested.value)await Promise.all([scene.load('nanjing'),scene.load('blocks')])
        if(epoch!==generation||disposed)return
        const targetLayers=scene.layers.filter(l=>l.state==='已加载')
        const bounds=targetRequested.value&&targetLayers.length?[Math.min(...targetLayers.map(l=>l.sample.bounds[0])),Math.min(...targetLayers.map(l=>l.sample.bounds[1])),Math.max(...targetLayers.map(l=>l.sample.bounds[2])),Math.max(...targetLayers.map(l=>l.sample.bounds[3]))]:targetContext.value?.version.plan.boundary.split(',').map(Number)
        const extent=bounds?.length===4&&bounds.every(Number.isFinite)&&bounds[0]!<bounds[2]!&&bounds[1]!<bounds[3]!&&Math.abs(bounds[0]!)<=180&&Math.abs(bounds[1]!)<85?bounds:[118.71,31.99,118.9,32.13]
        current.fitBounds([[extent[0]!,extent[1]!],[extent[2]!,extent[3]!]],{padding:{left:90,right:335,top:85,bottom:75},duration:0,maxZoom:16})
        current.once('idle',()=>{if(epoch===generation&&!disposed)rendered.value=true})
        current.triggerRepaint()
      }catch(e){if(epoch===generation&&!disposed)error.value=(e as Error).message}
    })
    current.on('click',clickMap)
    current.on('mousemove',event=>{if(!session.drawing)return;cursor.value=[event.lngLat.lng,event.lngLat.lat];syncMeasurements()})
    current.on('dblclick',event=>{if(session.drawing){event.preventDefault();completeMeasure()}})
    current.on('webglcontextlost',()=>{if(epoch===generation)error.value='地图图形上下文已中断，请重新加载'})
    observer=new ResizeObserver(()=>current.resize());observer.observe(host.value!)
  }catch(e){error.value=`地图初始化失败：${(e as Error).message}`}
}
watch(()=>route.fullPath,()=>{if(host.value)initialize()})
onMounted(()=>{initialize();window.addEventListener('keydown',keyDown)})
onUnmounted(()=>{disposed=true;window.removeEventListener('keydown',keyDown);destroyMap()})
</script>

<template>
  <section class="visualization-page" :class="{ 'has-dataset-context': targetRequested }" aria-label="数据集可视化地图" :data-ready="ready" :data-rendered="rendered" :data-mode="mode">
    <div ref="host" class="visualization-map" />
    <div v-if="targetRequested" class="map-dataset-context map-float" @click.stop @dblclick.stop>
      <template v-if="targetContext"><strong>{{ targetContext.version.plan.taskInfo.name }}</strong><a-tag size="small">V{{ targetContext.version.number }}</a-tag><a-tag size="small" :color="targetError ? 'red' : targetLoading ? 'blue' : targetContext.entries.length ? 'green' : 'gray'">{{ targetError || (targetLoading ? '加载中' : targetContext.entries.length ? targetContext.dataLabel : '文件未就绪') }}</a-tag><a-tag v-if="targetContext.unavailableElements.length" size="small">{{ targetContext.unavailableElements.join('、') }}文件未接入</a-tag><a-button v-if="targetError" type="text" size="small" @click="initialize">重试数据集</a-button><a-button type="text" size="small" @click="returnToWorkflow">返回任务</a-button></template>
      <template v-else><span role="alert">{{ targetError }}</span><a-button type="text" size="small" @click="router.push('/visualization')">独立地图</a-button></template>
    </div>
    <div class="map-tool-rail map-float" role="toolbar" aria-label="地图工具" @dblclick.stop @click.stop>
      <a-tooltip :content="mode === '2d' ? '切换三维' : '切换二维'" position="right">
        <a-button :disabled="!ready" :type="mode === '3d' ? 'primary' : 'text'" :aria-label="mode === '2d' ? '切换三维' : '切换二维'" :aria-pressed="mode === '3d'" @click="toggleMode"><template #icon><svg class="arco-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9Z M3 7.5l9 5 9-5 M12 12.5v9" /></svg></template><span class="map-mode-label">{{ mode === '2d' ? '2D' : '3D' }}</span></a-button>
      </a-tooltip>
      <span class="map-tool-separator" />
      <a-tooltip content="空间量测" position="right"><a-button :disabled="!ready" :type="toolsOpen ? 'primary' : 'text'" aria-label="空间量测" :aria-expanded="toolsOpen" @click="toggleTools"><template #icon><svg class="arco-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m3 16 13-13 5 5L8 21Z M7 12l2.5 2.5 M10 9l2 2 M13 6l2.5 2.5" /></svg></template></a-button></a-tooltip>
      <a-tooltip content="数据加载" position="right"><a-button :disabled="!ready || targetRequested" type="text" aria-label="数据加载" @click="openCatalog"><template #icon><IconImport /></template></a-button></a-tooltip>
    </div>

    <div v-if="toolsOpen" class="map-measure-panel map-float" @click.stop @dblclick.stop>
      <div class="map-panel-heading"><strong>空间量测</strong><a-button type="text" size="mini" aria-label="关闭空间量测" @click="toggleTools"><template #icon><IconClose /></template></a-button></div>
      <div class="map-measure-content">
        <a-radio-group :model-value="kind" type="button" size="small" @change="value => startMeasure(value as MeasureKind)"><a-radio value="distance">测距</a-radio><a-radio value="area">测面积</a-radio></a-radio-group>
        <div class="map-measure-reading"><span>{{ kind === 'distance' ? '地表近似距离' : '水平面积' }}</span><strong>{{ preview || '—' }}</strong><span v-if="drawing">已选 {{ pointCount }} 个点</span></div>
        <div v-if="measureError" class="map-measure-error" role="alert">{{ measureError }}</div>
        <a-space v-if="drawing" :size="8"><a-button type="primary" size="small" @click="completeMeasure"><template #icon><IconCheck /></template>完成</a-button><a-button size="small" @click="cancelDraft">取消</a-button></a-space>
        <a-button v-else type="primary" size="small" @click="startMeasure(kind)">开始量测</a-button>
      </div>
      <div v-if="results.length" class="map-measure-results"><div v-for="item in results" :key="item.id"><span>{{ item.kind === 'distance' ? '距离' : '面积' }} {{ item.id }}</span><strong>{{ formatMeasurement(item.kind,item.value) }}</strong></div></div>
      <div class="map-measure-footer"><span>{{ results.length }} 项结果</span><a-button type="text" size="small" :disabled="!results.length && !drawing" @click="clearMeasures"><template #icon><IconDelete /></template>清除</a-button></div>
    </div>

    <div class="map-layer-panel map-float" @click.stop @dblclick.stop>
      <div class="map-panel-heading"><strong><IconLayers /> 图层控制 <span class="map-layer-count">{{ loadedLayers.length }}</span></strong><a-button type="text" size="mini" :aria-label="layersOpen ? '收起图层控制' : '展开图层控制'" :aria-expanded="layersOpen" @click="layersOpen = !layersOpen"><template #icon><IconDown v-if="layersOpen" /><IconUp v-else /></template></a-button></div>
      <div v-if="layersOpen" class="map-basemap-control">
        <a-checkbox :model-value="basemapVisible" :disabled="!ready" @change="value => toggleBasemap(Boolean(value))">OpenStreetMap 底图</a-checkbox>
        <div v-if="basemapError && basemapVisible" class="map-basemap-error" role="alert"><span>{{ basemapError }}</span><a-button type="text" size="mini" @click="retryBasemap">重试底图</a-button></div>
      </div>
      <div v-if="layersOpen" class="map-layer-list">
        <div v-for="layer in layers.filter(l => l.state !== '未加载')" :key="layer.sample.id" class="map-layer-item" :data-layer="layer.sample.id">
          <div class="map-layer-name"><a-checkbox :model-value="layer.visible" :disabled="layer.state !== '已加载'" :aria-label="`${layer.sample.name}显隐`" @change="value => scene?.setLayer(layer.sample.id,{visible:Boolean(value)})"><span class="map-legend" :style="{background:layer.sample.color}" />{{ layer.sample.name }}</a-checkbox><a-tag v-if="layer.state !== '已加载'" size="small" :color="layer.state === '加载失败' ? 'red' : 'blue'">{{ layer.state }}</a-tag></div>
          <div class="map-layer-meta">{{ layer.sample.type }}<span>{{ layer.count }} 个要素</span></div>
          <div class="map-layer-source">{{ layer.sample.source }}</div>
          <div v-if="layer.error" class="map-measure-error" role="alert">{{ layer.error }}<a-button type="text" size="mini" @click="scene?.load(layer.sample.id)">重试</a-button></div>
          <div v-if="layer.state === '已加载'" class="map-layer-controls"><Slider :model-value="layer.opacity" :min="0" :max="100" :aria-label="`${layer.sample.name}透明度`" @change="value => scene?.setLayer(layer.sample.id,{opacity:Number(value)})" /><span>{{ layer.opacity }}%</span><a-tooltip content="定位"><a-button type="text" size="mini" :aria-label="`定位${layer.sample.name}`" @click="fitSample(layer.sample.id)"><template #icon><IconLocation /></template></a-button></a-tooltip><a-tooltip content="移除"><a-button type="text" size="mini" :aria-label="`移除${layer.sample.name}`" @click="scene?.remove(layer.sample.id)"><template #icon><IconDelete /></template></a-button></a-tooltip></div>
        </div>
        <div v-if="!layers.some(l => l.state !== '未加载')" class="map-layers-empty"><span>{{ targetRequested ? targetLoading ? '数据集加载中' : targetError || '文件未就绪' : '暂无图层' }}</span><a-button v-if="!targetRequested" type="text" @click="openCatalog">加载示例</a-button></div>
      </div>
    </div>
    <div class="map-attribution"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a><a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a><span>MapLibre</span></div>
    <div v-if="error" class="map-status map-float" role="alert"><span>{{ error }}</span><a-button type="primary" size="small" @click="initialize"><template #icon><IconRefresh /></template>重新加载地图</a-button></div>
    <div v-else-if="!ready" class="map-loading map-float" role="status">地图加载中…</div>
    <a-modal v-model:visible="catalogOpen" title="加载示例数据" :width="680" :footer="false" :mask-closable="!loading" :esc-to-close="!loading" :closable="!loading" :unmount-on-close="true">
      <div class="map-sample-catalog">
        <div v-for="layer in layers" :key="layer.sample.id" class="map-sample-row">
          <a-checkbox :model-value="selection.includes(layer.sample.id)" :disabled="layer.state === '已加载' || layer.state === '加载中' || loading" @change="value => selection = value ? [...selection,layer.sample.id] : selection.filter(id => id !== layer.sample.id)"><strong>{{ layer.sample.name }}</strong></a-checkbox>
          <a-tag size="small" :color="layer.state === '已加载' ? 'green' : layer.state === '加载失败' ? 'red' : 'gray'">{{ layer.state }}</a-tag>
          <div class="map-sample-meta">{{ layer.sample.type }}<span>EPSG:4326</span><span>{{ layer.sample.source }}</span></div>
          <div v-if="layer.error" class="map-measure-error">{{ layer.error }}</div>
        </div>
      </div>
      <div class="map-catalog-footer"><a-button :disabled="loading" @click="catalogOpen = false">取消</a-button><a-button type="primary" :disabled="!selection.length" :loading="loading" @click="loadSelection">加载选中数据</a-button></div>
    </a-modal>
  </section>
</template>
