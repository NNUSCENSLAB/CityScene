export type Point = [number, number]
export type MeasureKind = 'distance' | 'area'
export interface Measurement { id: number; kind: MeasureKind; points: Point[]; value: number }
const radius = 6371008.8
const rad = Math.PI / 180

function coordinates(points: Point[]) {
  if (points.some(p => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 180 || Math.abs(p[1]) >= 85)) throw new Error('经纬度超出可量测范围')
  const out: Point[] = []
  for (const p of points) {
    let x = p[0]
    const previous = out.at(-1)
    if (previous) { while (x - previous[0] > 180) x -= 360; while (x - previous[0] < -180) x += 360 }
    out.push([x, p[1]])
  }
  if (out.length && Math.max(...out.map(p => p[0])) - Math.min(...out.map(p => p[0])) >= 180) throw new Error('量测跨度过大，请缩小范围')
  return out
}
const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function intersects(a: Point, b: Point, c: Point, d: Point) {
  const on = (p: Point, q: Point, r: Point) => Math.abs(cross(p, q, r)) < 1e-14 && r[0] >= Math.min(p[0], q[0]) && r[0] <= Math.max(p[0], q[0]) && r[1] >= Math.min(p[1], q[1]) && r[1] <= Math.max(p[1], q[1])
  return (cross(a,b,c) * cross(a,b,d) < 0 && cross(c,d,a) * cross(c,d,b) < 0) || on(a,b,c) || on(a,b,d) || on(c,d,a) || on(c,d,b)
}
export function measure(kind: MeasureKind, points: Point[]): number {
  const p = coordinates(points)
  if (p.length < (kind === 'area' ? 3 : 2)) throw new Error(kind === 'area' ? '至少选择三个不同点' : '至少选择两个不同点')
  if (new Set(p.map(v => v.join(','))).size !== p.length) throw new Error('请移除重复点后重新量测')
  if (kind === 'distance') return p.slice(1).reduce((sum, b, i) => {
    const a = p[i]!, h = Math.sin((b[1]-a[1])*rad/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((b[0]-a[0])*rad/2)**2
    return sum + 2 * radius * Math.asin(Math.sqrt(Math.min(1, h)))
  }, 0)
  for (let i=0;i<p.length;i++) for(let j=i+1;j<p.length;j++) {
    if (j === i+1 || (i === 0 && j === p.length-1)) continue
    if (intersects(p[i]!,p[(i+1)%p.length]!,p[j]!,p[(j+1)%p.length]!)) throw new Error('多边形存在自交，请重新选点')
  }
  let area = 0
  for (let i=0;i<p.length;i++) { const a=p[i]!,b=p[(i+1)%p.length]!; area += (b[0]-a[0])*rad*(2+Math.sin(a[1]*rad)+Math.sin(b[1]*rad)) }
  area = Math.abs(area)*radius*radius/2
  if (area < 0.01 || p.every(v => Math.abs(cross(p[0]!,p[1]!,v)) < 1e-14)) throw new Error('选点共线或面积过小')
  return area
}
export function formatMeasurement(kind: MeasureKind, value: number) {
  const large = value >= (kind === 'area' ? 1e6 : 1000)
  const unit = kind === 'area' ? (large ? 'km²' : 'm²') : (large ? 'km' : 'm')
  return `${(value / (large ? (kind === 'area' ? 1e6 : 1000) : 1)).toLocaleString('zh-CN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} ${unit}`
}
export class MeasurementSession {
  kind: MeasureKind = 'distance'
  drawing = false
  points: Point[] = []
  results: Measurement[] = []
  private sequence = 0
  start(kind: MeasureKind) { this.cancel(); this.kind = kind; this.drawing = true }
  add(point: Point) { if (this.drawing && this.points.at(-1)?.join(',') !== point.join(',')) this.points.push(point) }
  finish() { const value = measure(this.kind,this.points); this.results.push({id:++this.sequence,kind:this.kind,points:this.points.slice(),value}); this.cancel() }
  cancel() { this.drawing=false; this.points=[] }
  clear() { this.cancel(); this.results=[] }
}
