import type { Metric } from './types'
export const metricThreshold=(m:Metric)=>m.criterion?`${m.criterion.min!==undefined?'≥ '+m.criterion.min:''}${m.criterion.min!==undefined&&m.criterion.max!==undefined?'，':''}${m.criterion.max!==undefined?'≤ '+m.criterion.max:''}${m.unit?' '+m.unit:''}`:'参考参数'
export const metricValue=(value:number|undefined,unit:string)=>value===undefined?'未记录':`${Number(value.toFixed(2))}${unit?' '+unit:''}`
