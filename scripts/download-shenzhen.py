from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urlencode
from datetime import datetime, timezone
import json
from shapely.geometry import LineString,Polygon,Point,box,mapping
bounds=[114.02,22.50,114.18,22.63]
bbox=','.join(str(v) for v in [bounds[1],bounds[0],bounds[3],bounds[2]])
query=f'[out:json][timeout:45];(way["waterway"~"river|stream"]({bbox});way["natural"="water"]({bbox});way["waterway"="riverbank"]({bbox});way["highway"~"^(primary|secondary|tertiary|residential)$"]({bbox});way["natural"="wood"]({bbox});way["landuse"~"^(forest|grass|meadow)$"]({bbox});way["leisure"="park"]({bbox});node["natural"="tree"]({bbox}););out body geom;'
root=Path('public/datasets');source=root/'shenzhen-osm-source.json'
if not source.exists():
 request=Request('https://overpass-api.de/api/interpreter?'+urlencode({'data':query}),headers={'User-Agent':'CityScene-Generator/0.1 geographic-demo'})
 with urlopen(request,timeout=55) as response: raw=response.read()
 data=json.loads(raw)
 if not data.get('elements'):raise RuntimeError('No downloaded objects')
 source.write_bytes(raw)
else:data=json.loads(source.read_text())
clip=box(*bounds);features=[]
for item in data['elements']:
 tags=item.get('tags',{});kind=''
 if tags.get('waterway') in ['river','stream']:kind='river'
 elif tags.get('natural')=='water' or tags.get('waterway')=='riverbank':kind='water'
 elif tags.get('highway'):kind='roads'
 elif tags.get('natural') in ['wood','tree'] or tags.get('landuse')=='forest':kind='wood'
 elif tags.get('landuse') in ['grass','meadow'] or tags.get('leisure')=='park':kind='grass'
 if not kind:continue
 try:
  if item['type']=='node':g=Point(item['lon'],item['lat'])
  else:
   points=[(p['lon'],p['lat']) for p in item.get('geometry',[]) if 'lon' in p]
   if len(points)<2:continue
   if kind in ['water','wood','grass']:
    if len(points)<4 or points[0]!=points[-1]:continue
    g=Polygon(points)
    if not g.is_valid:g=g.buffer(0)
   else:g=LineString(points)
  g=g.intersection(clip).simplify(0.000008,preserve_topology=True)
  if g.is_empty or g.geom_type=='GeometryCollection':continue
  features.append({'type':'Feature','id':str(item['id']),'properties':{'id':str(item['id']),'name':tags.get('name:zh') or tags.get('name') or {'river':'未命名河段','water':'未命名水域','roads':'未命名道路','wood':'植被','grass':'绿地'}[kind],'kind':kind,'source':'OpenStreetMap','osmType':item['type'],**{k:v for k,v in tags.items() if k in ['waterway','highway','natural','landuse','water','leisure']}},'geometry':mapping(g)})
 except Exception:continue
counts={k:sum(f['properties']['kind']==k for f in features) for k in ['river','water','roads','wood','grass']}
if not all(counts[k] for k in ['river','water','roads']):raise RuntimeError(str(counts))
collection={'type':'FeatureCollection','features':features}
(root/'shenzhen-osm.geojson').write_text(json.dumps(collection,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
metadata={'id':'shenzhen-osm','name':'深圳市福田—罗湖片区公开要素','crs':'EPSG:4326','bounds':bounds,'source':'© OpenStreetMap contributors','sourceUrl':'https://www.openstreetmap.org/copyright','license':'ODbL 1.0','licenseUrl':'https://opendatacommons.org/licenses/odbl/1-0/','snapshot':data.get('osm3s',{}).get('timestamp_osm_base'),'retrievedAt':datetime.now(timezone.utc).isoformat(),'features':len(features),'counts':counts,'query':query,'processing':'OSM 几何按片区裁切、8e-6 度简化；冲突与水深、水宽、高程等参数为演示设定，不代表原始数据错误或实测高程。'}
(root/'shenzhen-osm-metadata.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(counts),len(features))
print([(f['properties']['name'],f['geometry']['type']) for f in features if f['properties']['kind'] in ['river','water']][:20])
