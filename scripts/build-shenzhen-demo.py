from pathlib import Path
from shapely.geometry import shape,mapping
from copy import deepcopy
import json,hashlib
root=Path('public/datasets');all_data=json.loads((root/'shenzhen-osm.geojson').read_text(encoding='utf-8'))
def select(kind,n,types=None):
 fs=[f for f in all_data['features'] if f['properties']['kind']==kind and (not types or f['geometry']['type'] in types)]
 fs.sort(key=lambda f:shape(f['geometry']).length if kind in ['river','roads'] else shape(f['geometry']).area,reverse=True)
 result=deepcopy(fs[:n])
 for f in result:f['geometry']=mapping(shape(f['geometry']).simplify(.000035,preserve_topology=True))
 return result
river=select('river',60,['LineString','MultiLineString']);water=select('water',35,['Polygon','MultiPolygon']);wood=select('wood',60,['Polygon','MultiPolygon']);grass=select('grass',40,['Polygon','MultiPolygon']);roads=select('roads',70,['LineString','MultiLineString'])
fc=lambda features:{'type':'FeatureCollection','features':features}
sets={'river':fc(river),'lake':fc(water),'trees':fc(wood),'grass':fc(grass),'population':fc(roads[:40]),'vehicles':fc(roads),'bicycles':fc(roads)}
base=fc(river+water+wood+grass+roads)
(root/'shenzhen-demo.geojson').write_text(json.dumps(base,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
folder=root/'shenzhen-demo-v1';folder.mkdir(exist_ok=True);index=[]
for element,data in sets.items():
 raw=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode();name=element+'.geojson';(folder/name).write_bytes(raw)
 index.append({'package':'shenzhen-demo-v1','url':f'/datasets/shenzhen-demo-v1/{name}','element':element,'sha256':hashlib.sha256(raw).hexdigest(),'features':len(data['features'])})
Path('src/features/visualization/shenzhen-files.json').write_text(json.dumps(index,ensure_ascii=False,indent=2),encoding='utf-8')
geo=Path('src/features/geodata');geo.mkdir(exist_ok=True)
(geo/'shenzhen.ts').write_text("import type { FeatureCollection } from 'geojson'\nexport const shenzhenData:FeatureCollection = JSON.parse("+json.dumps(json.dumps(base,ensure_ascii=False,separators=(',',':')),ensure_ascii=False)+")\n",encoding='utf-8')
old=json.loads(Path('public/examples/cityscene-workflow-v2.json').read_text(encoding='utf-8'))
terrain=deepcopy(old['generators'][0]);terrain['configuration']['settings']['base']['name']='深圳市河谷约束地形';sketch=deepcopy(river)
for f in sketch:f['properties']['kind']='valley';f['properties']['parameterOrigin']='真实河谷线；高程与扩散参数为场景设定'
terrain['configuration']['settings']['sketch']=fc(sketch)
rg=deepcopy(old['generators'][1]);rg['configuration']['settings']['name']='深圳市真实河网约束生成';rg['configuration']['settings']['centerline']=fc(river)
points=[]
for f in river[:20]:
 g=shape(f['geometry']);p=g.interpolate(.5,normalized=True);points.append((p.x,p.y,f['properties']['id']))
for key,prop,baseval in [('widthSamples','width',35),('depthSamples','depth',3.5)]:
 rg['configuration']['settings'][key]=fc([{'type':'Feature','properties':{prop:baseval+i%4,'sourceId':oid,'parameterOrigin':'演示采样参数，非实测'},'geometry':{'type':'Point','coordinates':[x,y]}} for i,(x,y,oid) in enumerate(points)])
generators=[terrain,rg]
for element,data in sets.items():
 if element=='river':continue
 source='node:terrain' if element=='lake' else 'asset:shenzhen-roads' if element in ['population','vehicles','bicycles'] else ''
 deps=['terrain'] if element=='lake' else ['terrain','river'] if element in ['trees','grass'] else []
 names={'lake':'水域','trees':'林地','grass':'绿地','population':'人流','vehicles':'机动车流','bicycles':'非机动车流'}
 generators.append({'element':element,'source':source,'dependsOn':deps,'configuration':{'schemaVersion':2,'element':element,'serviceId':element+'-standard','parameters':{'precision':10},'settings':{'kind':'generic','name':'深圳市'+names[element]+'约束生成','constraints':data,'density':1,'seed':42}}})
# population has no input service; its reference geometry remains in constraints.
for g in generators:
 if g['element']=='population':g['source']=''
workflow={'format':'cityscene-workflow','schemaVersion':2,'task':{'name':'深圳市福田罗湖自然及人文数据集生成任务','description':'深圳公开河网、水域、林地、绿地与道路几何；生成、冲突和物理参数为演示模拟'},'scene':{'sampleDataset':'shenzhen-osm','region':'深圳市福田—罗湖片区','boundary':'114.02,22.5,114.18,22.63','crs':'EPSG:4326','period':'2026','resolution':10,'targets':['terrain','river','lake','trees','grass','population','vehicles','bicycles']},'generators':generators}
raw=json.dumps(workflow,ensure_ascii=False,indent=2)
if len(raw.encode())>5*1048576:raise RuntimeError('Workflow too large')
Path('src/features/tasks/domain/default-workflow.json').write_text(raw,encoding='utf-8')
Path('public/examples/cityscene-workflow-v2.json').write_text(raw,encoding='utf-8')
vegetation=deepcopy(workflow);vegetation['task']['name']='深圳市福田罗湖植被数据集生成任务';vegetation['scene']['targets']=['trees','grass'];vegetation['generators']=[g for g in vegetation['generators'] if g['element'] in ['terrain','river','trees','grass']]
Path('public/examples/vegetation-workflow-v2.json').write_text(json.dumps(vegetation,ensure_ascii=False,indent=2),encoding='utf-8')
for filename,data in [('terrain-sketch',terrain['configuration']['settings']['sketch']),('river-centerline',fc(river)),('river-width-samples',rg['configuration']['settings']['widthSamples']),('river-depth-samples',rg['configuration']['settings']['depthSamples'])]:Path('public/examples/'+filename+'.geojson').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('selected',len(base['features']),'template bytes',len(raw.encode()),'files',len(index))
