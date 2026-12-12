import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import type { ReportSnapshot } from './types'
import { metricThreshold, metricValue } from './measurements'
let fontBytes:Promise<ArrayBuffer>|undefined
export async function createReport(snapshot:ReportSnapshot){
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);doc.setTitle(snapshot.title);doc.setAuthor('CityScene');doc.setCreationDate(new Date(snapshot.createdAt))
 fontBytes??=fetch(`${import.meta.env.BASE_URL}fonts/NotoSansSC.ttf`).then(r=>{if(!r.ok)throw Error('中文字体加载失败');return r.arrayBuffer()}).catch(e=>{fontBytes=undefined;throw e})
 const font=await doc.embedFont(await fontBytes,{subset:false}),navy=rgb(.078,.149,.251),gray=rgb(.42,.47,.53),blue=rgb(.086,.365,1),border=rgb(.85,.88,.92)
 let page=doc.addPage([595.28,841.89]),y=786
 function next(){page=doc.addPage([595.28,841.89]);y=786}
 function wrap(text:string,width:number,size:number){const rows:string[]=[];let row='';for(const char of String(text).replace(/[\r\n]+/g,' ')){if(row&&font.widthOfTextAtSize(row+char,size)>width){rows.push(row);row=char}else row+=char}rows.push(row);return rows}
 function line(text:string,size=10,color=navy){for(const row of wrap(text,495,size)){if(y<65)next();page.drawText(row,{x:50,y,size,font,color});y-=size+8}}
 function section(title:string,min=100){if(y<min)next();y-=10;line(title,13,blue);y-=5}
 function table(headers:string[],rows:string[][],widths:number[]){
  const drawRow=(cells:string[],heading=false):void=>{const contents=cells.map((c,i)=>wrap(c,widths[i]!-14,heading?9:8.5)),height=Math.max(...contents.map(c=>c.length))*13+14;if(y-height<65){next();if(!heading)drawRow(headers,true)}let x=50;for(let i=0;i<widths.length;i++){const w=widths[i]!;page.drawRectangle({x,y:y-height,width:w,height,borderColor:border,borderWidth:.5,color:heading?rgb(.94,.96,.99):rgb(1,1,1)});contents[i]!.forEach((text,k)=>page.drawText(text,{x:x+7,y:y-16-k*13,size:heading?9:8.5,font,color:navy}));x+=w}y-=height}
  drawRow(headers,true);rows.forEach(row=>drawRow(row));y-=12
 }
 line('CityScene',10,gray);y-=8;line(snapshot.title,24);y-=10;line(`报告编号：${snapshot.reference.id}`,9,gray);line(`生成时间：${new Date(snapshot.createdAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}`,9,gray)
 section('一、来源与检测范围');table(['项目','内容'],[['所属任务',snapshot.task],['检测对象',snapshot.label],['数据集标识',snapshot.source.datasetId],['来源版本或批次',snapshot.source.versionId??snapshot.source.runId??'—'],['区域 / 坐标系',`${snapshot.plan.region} / ${snapshot.plan.crs}`],['时期 / 边界',`${snapshot.plan.period} / ${snapshot.plan.boundary}`],['底数据来源',snapshot.dataSource?`${snapshot.dataSource.name}；${snapshot.dataSource.attribution}`:'场景构造空间数据'],['冲突与属性来源','冲突为可控场景构造；距离等几何参数由输入坐标计算；水位、高程、坡度等场景参数非实测；检测与消解仍为模拟服务。']],[110,385])
 if(snapshot.dataSource)line(`来源及许可：${snapshot.dataSource.url}`,8,gray)
 section('二、结论与严重程度统计');line(snapshot.conclusion,12);table(['冲突总数','严重','一般','轻微','处理成功','剩余冲突'],[[String(snapshot.objects.length),...['严重','一般','轻微'].map(s=>String(snapshot.objects.filter(o=>o.severity===s).length)),String(snapshot.objects.filter(o=>o.state==='已处理').length),String(snapshot.objects.filter(o=>o.state!=='已处理').length)]],[85,75,75,75,95,90])
 if(snapshot.objects.length)line('本报告记录处理完成时的结果；数据集版本确认关系以消解管理记录为准。',9,gray)
 section('三、检测规则');table(['序号','规则'],snapshot.ruleNames.map((name,i)=>[String(i+1),name]),[45,450])
 section('四、冲突明细与消解前后参数',160)
 if(!snapshot.objects.length)line('本次检测未发现冲突，无需执行消解。')
 for(const [i,o] of snapshot.objects.entries()){
  if(y<240)next();line(`${i+1}. ${o.name}`,12);table(['字段','内容'],[['严重程度 / 处理状态',`${o.severity} / ${o.state}`],['关联对象',(o.objectNames??[]).join('；')||'历史记录未保存对象名称'],['冲突表现',o.description],['消解措施',o.strategy],['执行次数 / 数据性质',`${o.attempts} / ${o.dataOrigin??'历史模拟记录'}`]],[110,385])
  if(o.metrics?.length){table(['参数','消解前','判定要求','消解后'],o.metrics.map(m=>[m.name,metricValue(m.before,m.unit),metricThreshold(m),m.after===undefined?'未处理':metricValue(m.after,m.unit)]),[150,105,120,120]);for(const m of o.metrics)line(`${m.name}：${m.method}；数值来源：${m.origin}。`,8,gray)}else line('历史记录未保存数值参数，不补造消解前后数值。',9,gray)
  const reference=o.related.filter(r=>r.sourceId).map(r=>`${r.name??r.element} / OSM ${r.sourceId}`);if(reference.length)line(`基础对象引用：${reference.join('；')}`,8,gray)
  y-=10
 }
 section('五、复检结论');line(snapshot.objects.length?'全部冲突对象处理完成，使用调整后的同一参数复检；剩余冲突 0 项。':'检测通过，未执行消解。');line('几何距离采用 WGS84 球面距离或局部点线最近距离；判据为本演示场景配置，不作为通用行业标准。',9,gray)
 for(const [i,p] of doc.getPages().entries()){p.drawLine({start:{x:50,y:45},end:{x:545,y:45},thickness:.5,color:border});p.drawText(`CityScene / ${snapshot.title}`,{x:50,y:28,size:8,font,color:gray});p.drawText(`${i+1} / ${doc.getPageCount()}`,{x:510,y:28,size:8,font,color:gray})}
 return doc.save()
}
export async function downloadReport(snapshot:ReportSnapshot){const bytes=await createReport(snapshot);const url=URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=`${snapshot.task}-${snapshot.label}-${snapshot.title}.pdf`.replace(/[\\/:*?"<>|]/g,'-');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
