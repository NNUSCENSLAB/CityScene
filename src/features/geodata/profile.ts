import workflow from '../tasks/domain/default-workflow.json'
import type { Plan } from '../tasks/domain/model'
export const shenzhenBounds = [114.02,22.5,114.18,22.63]
export const shenzhenSource = {id:'shenzhen-osm',name:'深圳市福田—罗湖片区公开基础要素',attribution:'© OpenStreetMap contributors / ODbL 1.0',url:'https://www.openstreetmap.org/copyright'}
// A label alone must never make another region/configuration reuse these files.
export function matchesShenzhenPlan(plan:Plan) {
  if(plan.sampleDataset!=='shenzhen-osm'||plan.crs!=='EPSG:4326'||JSON.stringify(plan.boundary.split(',').map(Number))!==JSON.stringify(shenzhenBounds)||plan.resolution!==workflow.scene.resolution)return false
  const needed=new Set<string>(plan.targets)
  for(const e of needed)for(const dependency of workflow.generators.find(g=>g.element===e)?.dependsOn??[])needed.add(dependency)
  if(Object.keys(plan.configs).length!==needed.size||[...needed].some(e=>!plan.configs[e as keyof typeof plan.configs]))return false
  return plan.targets.every(e=>workflow.scene.targets.includes(e))&&Object.entries(plan.configs).every(([element,config])=>{
    const expected=workflow.generators.find(g=>g.element===element)
    if(!expected||!config||config.source!==expected.source||config.precision!==expected.configuration.parameters.precision)return false
    try {return JSON.stringify(JSON.parse(config.raw))===JSON.stringify(expected.configuration)}catch{return false}
  })
}
