import type { Map as LibreMap, LayerSpecification, GeoJSONSource } from 'maplibre-gl'
import type { Feature, FeatureCollection } from 'geojson'
import type { Sample, SampleId, SceneAdapter, SceneLayer, ViewMode } from './scene'
import type { Measurement, MeasureKind, Point } from './measurement'
const empty: FeatureCollection = {type:'FeatureCollection',features:[]}
const ids = {nanjing:['reference-water','reference-roads','reference-river'],blocks:['blocks-flat','blocks-outline','blocks-extrusion'],vegetation:['vegetation-points']}
const layerIds=(id:SampleId)=>ids[id as keyof typeof ids]??[`${id}-fill`,`${id}-line`,`${id}-point`]
export function createMapAdapter(map: LibreMap): SceneAdapter {
  function add(sample:Sample,data:FeatureCollection) {
    const source=sample.id
    map.addSource(source,{type:'geojson',data})
    let layers: LayerSpecification[]
    if(source==='nanjing') layers=[
      {id:'reference-water',type:'fill',source,filter:['==',['get','kind'],'water'],paint:{'fill-color':'#a6cedf'}},
      {id:'reference-roads',type:'line',source,filter:['==',['get','kind'],'roads'],paint:{'line-color':'#c5cdd5','line-width':['interpolate',['linear'],['zoom'],10,1,15,4]}},
      {id:'reference-river',type:'line',source,filter:['==',['get','kind'],'river'],paint:{'line-color':'#68a6c8','line-width':['interpolate',['linear'],['zoom'],10,1.5,15,5]}},
    ]
    else if(source==='blocks') layers=[
      {id:'blocks-flat',type:'fill',source,paint:{'fill-color':'#8da6c1'}},
      {id:'blocks-outline',type:'line',source,paint:{'line-color':'#597695','line-width':1}},
      {id:'blocks-extrusion',type:'fill-extrusion',source,layout:{visibility:'none'},paint:{'fill-extrusion-color':['interpolate',['linear'],['get','height'],18,'#afc5da',82,'#557ba5'],'fill-extrusion-height':['get','height'],'fill-extrusion-base':0,'fill-extrusion-opacity':1}},
    ]
    else if(source==='vegetation') layers=[{id:'vegetation-points',type:'circle',source,paint:{'circle-radius':['interpolate',['linear'],['zoom'],10,2.5,15,6],'circle-color':'#4f8d68','circle-stroke-color':'#e3efe7','circle-stroke-width':1}}]
    else layers=[
      {id:`${source}-fill`,type:'fill',source,filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':sample.color,'fill-opacity':0.5}},
      {id:`${source}-line`,type:'line',source,filter:['!=',['geometry-type'],'Point'],paint:{'line-color':sample.color,'line-width':3}},
      {id:`${source}-point`,type:'circle',source,filter:['==',['geometry-type'],'Point'],paint:{'circle-color':sample.color,'circle-radius':6,'circle-stroke-color':'#fff','circle-stroke-width':1.5}},
    ]
    for(const layer of layers)map.addLayer(layer,'measure-completed-fill')
    // The order is independent of asynchronous sample loading.
    for(const id of [...ids.nanjing,...ids.vegetation,...ids.blocks]) if(map.getLayer(id))map.moveLayer(id,'measure-completed-fill')
    for(const layer of map.getStyle().layers)if(layer.id.startsWith('dataset-')&&layer.type==='circle')map.moveLayer(layer.id,'measure-completed-fill')
  }
  function update(layer:SceneLayer,mode:ViewMode) {
    for(const id of layerIds(layer.sample.id)) {
      const spec=map.getLayer(id);if(!spec)continue
      const viewVisible=id==='blocks-extrusion'?mode==='3d':id.startsWith('blocks-')?mode==='2d':true
      map.setLayoutProperty(id,'visibility',layer.visible&&viewVisible?'visible':'none')
      const property=spec.type==='fill-extrusion'?'fill-extrusion-opacity':spec.type==='fill'?'fill-opacity':spec.type==='line'?'line-opacity':'circle-opacity'
      map.setPaintProperty(id,property,layer.opacity/100*(spec.type==='fill'&&id.startsWith('dataset-')?0.25:1))
      if(spec.type==='circle')map.setPaintProperty(id,'circle-stroke-opacity',layer.opacity/100)
    }
  }
  return {add,update,remove(id){ for(const layerId of [...layerIds(id)].reverse())if(map.getLayer(layerId))map.removeLayer(layerId);if(map.getSource(id))map.removeSource(id) }}
}
export function installMeasurementLayers(map:LibreMap) {
  for(const role of ['completed','draft']) {
    const source=`measure-${role}`
    map.addSource(source,{type:'geojson',data:empty})
    map.addLayer({id:`${source}-fill`,type:'fill',source,filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#165dff','fill-opacity':0.12}})
    map.addLayer({id:`${source}-line`,type:'line',source,filter:['!=',['geometry-type'],'Point'],paint:{'line-color':'#165dff','line-width':2.5,...(role==='draft'?{'line-dasharray':[2,2]}:{})}})
    map.addLayer({id:`${source}-points`,type:'circle',source,filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':4,'circle-color':'#fff','circle-stroke-color':'#165dff','circle-stroke-width':2}})
  }
}
function geometry(kind:MeasureKind,points:Point[]):Feature[] {
  if(!points.length)return []
  const features:Feature[]=points.map(coordinates=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates}}))
  if(points.length>=2)features.push({type:'Feature',properties:{},geometry:kind==='area'&&points.length>=3?{type:'Polygon',coordinates:[[...points,points[0]!]]}:{type:'LineString',coordinates:points}})
  return features
}
export function updateMeasurements(map:LibreMap,results:Measurement[],kind:MeasureKind,points:Point[]) {
  ;(map.getSource('measure-completed') as GeoJSONSource).setData({type:'FeatureCollection',features:results.flatMap(r=>geometry(r.kind,r.points))})
  ;(map.getSource('measure-draft') as GeoJSONSource).setData({type:'FeatureCollection',features:geometry(kind,points)})
}
