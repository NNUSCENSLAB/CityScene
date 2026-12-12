<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Map as LibreMap, AttributionControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { FilterSpecification, GeoJSONSource, StyleSpecification } from 'maplibre-gl'
import type { GenerationSettings, Plan, SpatialData } from '../domain/model'
import { emptySpatial } from '../domain/model'
import 'maplibre-gl/dist/maplibre-gl.css'
setWorkerUrl(workerUrl)
const props = defineProps<{ settings: GenerationSettings; plan: Plan }>()
const host = ref<HTMLElement>(); const ready = ref(false); const rendered = ref(false); const error = ref(''); const basemap = ref(props.plan.sampleDataset === 'shenzhen-osm')
const selected = ref<Record<string, unknown>>(); const visible = ref<string[]>([])
let map: LibreMap | undefined; let observer: ResizeObserver | undefined
const layers = computed(() => props.settings.kind === 'terrain' ? [{ id: 'sketch', name: '特征草图', color: '#c78338', data: props.settings.sketch }] : props.settings.kind === 'river' ? [
  { id: 'centerline', name: '中心线', color: '#165dff', data: props.settings.centerline }, { id: 'width', name: '水宽采样', color: '#17a398', data: props.settings.widthSamples }, { id: 'depth', name: '水深采样', color: '#8a63d2', data: props.settings.depthSamples },
] : [{ id: 'constraints', name: '空间约束', color: '#178453', data: props.settings.constraints }])
const count = computed(() => layers.value.reduce((sum, layer) => sum + layer.data.features.length, 0))
const collection = computed<SpatialData>(() => ({ type: 'FeatureCollection', features: layers.value.flatMap(layer => layer.data.features.map(feature => ({ ...feature, properties: { ...feature.properties, _layer: layer.id, _color: feature.properties.kind === 'valley' ? '#17a398' : layer.color } }))) }))
const boundary = computed<SpatialData>(() => {
  const b = props.plan.boundary.split(',').map(Number)
  if (!['EPSG:4326', 'EPSG:4490'].includes(props.plan.crs) || b.length !== 4 || b.some(n => !Number.isFinite(n)) || b[0]! >= b[2]! || b[1]! >= b[3]! || Math.abs(b[0]!) > 180 || Math.abs(b[2]!) > 180 || Math.abs(b[1]!) > 85 || Math.abs(b[3]!) > 85) return emptySpatial()
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[b[0]!, b[1]!], [b[2]!, b[1]!], [b[2]!, b[3]!], [b[0]!, b[3]!], [b[0]!, b[1]!]]] } }] }
})
function fit() {
  const points: number[][] = []
  const collect = (value: unknown) => { if (!Array.isArray(value)) return; if (typeof value[0] === 'number' && typeof value[1] === 'number') points.push(value as number[]); else value.forEach(collect) }
  for (const feature of (collection.value.features.length ? collection.value.features : boundary.value.features)) if ('coordinates' in feature.geometry) collect(feature.geometry.coordinates)
  if (!points.length || !map) return
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity
  for (const p of points) { xmin = Math.min(xmin, p[0]!); xmax = Math.max(xmax, p[0]!); ymin = Math.min(ymin, p[1]!); ymax = Math.max(ymax, p[1]!) }
  map.fitBounds([[xmin, ymin], [xmax, ymax]], { padding: 32, duration: 0, maxZoom: 15 })
}
function update() {
  if (!ready.value || !map) return
    ; (map.getSource('configuration') as GeoJSONSource).setData(collection.value)
    ; (map.getSource('boundary') as GeoJSONSource).setData(boundary.value)
  const filter: FilterSpecification = ['in', ['get', '_layer'], ['literal', visible.value]]
  for (const id of ['config-fill', 'config-line', 'config-point']) map.setFilter(id, ['all', id === 'config-fill' ? ['==', ['geometry-type'], 'Polygon'] : id === 'config-line' ? ['==', ['geometry-type'], 'LineString'] : ['==', ['geometry-type'], 'Point'], filter])
  selected.value = undefined
}
watch(() => props.settings.kind, () => { visible.value = layers.value.map(layer => layer.id) }, { immediate: true })
watch([collection, boundary, visible], update, { deep: true })
watch(basemap, value => { if (map && ready.value) map.setLayoutProperty('osm-base', 'visibility', value ? 'visible' : 'none') })
onMounted(() => {
  if (!host.value) return
  try {
    const style: StyleSpecification = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } }, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f5f8' } }, { id: 'osm-base', type: 'raster', source: 'osm', layout: { visibility: basemap.value ? 'visible' : 'none' } }] }
    map = new LibreMap({ container: host.value, style, center: [118.8, 32.05], zoom: 10, attributionControl: false, renderWorldCopies: false })
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    map.on('load', () => {
      if (!map) return
      map.addSource('configuration', { type: 'geojson', data: collection.value }); map.addSource('boundary', { type: 'geojson', data: boundary.value })
      map.addLayer({ id: 'boundary-fill', type: 'fill', source: 'boundary', paint: { 'fill-color': '#165dff', 'fill-opacity': 0.025 } })
      map.addLayer({ id: 'boundary-line', type: 'line', source: 'boundary', paint: { 'line-color': '#8f9eb3', 'line-dasharray': [3, 3], 'line-width': 1.2 } })
      map.addLayer({ id: 'config-fill', type: 'fill', source: 'configuration', paint: { 'fill-color': ['get', '_color'], 'fill-opacity': 0.18 } })
      map.addLayer({ id: 'config-line', type: 'line', source: 'configuration', paint: { 'line-color': ['get', '_color'], 'line-width': 3 } })
      map.addLayer({ id: 'config-point', type: 'circle', source: 'configuration', paint: { 'circle-color': ['get', '_color'], 'circle-radius': ['match', ['get', '_layer'], 'width', 9, 'depth', 5, 6], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
      ready.value = true; update(); fit()
    })
    map.on('click', event => { if (!map || !ready.value) return; const feature = map.queryRenderedFeatures(event.point, { layers: ['config-point', 'config-line', 'config-fill'] })[0]; selected.value = feature ? Object.fromEntries(Object.entries(feature.properties).filter(([key]) => !key.startsWith('_'))) : undefined })
    map.on('idle', () => { rendered.value = map?.isSourceLoaded('configuration') ?? false })
    map.on('error', () => { error.value = basemap.value ? '底图加载失败，配置图层仍可预览' : '地图加载失败' })
    observer = new ResizeObserver(() => { map?.resize(); if (ready.value) fit() }); observer.observe(host.value)
  } catch { error.value = '地图初始化失败，请检查浏览器 WebGL 支持' }
})
onUnmounted(() => { observer?.disconnect(); map?.remove(); map = undefined })
</script>
<template>
  <div class="configuration-map" :data-map-ready="rendered">
    <div class="map-toolbar"><a-checkbox-group v-model="visible"><a-checkbox v-for="layer in layers" :key="layer.id"
          :value="layer.id"><i :style="{ background: layer.color }" />{{ layer.name }} · {{ layer.data.features.length
          }}</a-checkbox></a-checkbox-group>
      <div><span>OSM 底图</span><a-switch v-model="basemap" size="small" aria-label="显示 OSM 底图" /><a-tag
          size="small">EPSG:4326</a-tag></div>
    </div>
    <div ref="host" class="maplibre-host" aria-label="配置地图预览" />
    <div class="map-actions"><a-button size="small" aria-label="放大地图" @click="map?.zoomIn()">+</a-button><a-button
        size="small" aria-label="缩小地图" @click="map?.zoomOut()">−</a-button><a-button size="small"
        @click="fit">定位配置</a-button></div>
    <a-alert v-if="error" type="warning" class="map-notice">{{ error }}</a-alert><span v-else-if="!count"
      class="map-empty">暂无空间配置</span>
    <div v-if="selected && Object.keys(selected).length" class="map-feature-info"><span v-for="(value, key) in selected"
        :key="key">{{ key }}: <strong>{{ value }}</strong></span></div>
  </div>
</template>
