import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { elementNames } from '../tasks/domain/model'
import { formatScore, scoreMetric } from './catalog'
import type { Assessment, Metric } from './types'
let fontBytes:Promise<ArrayBuffer>|undefined
export async function createQualityReport(a:Assessment){
 if(a.status!=='已完成'||!a.summary||!a.report)throw Error('评估尚未完成')
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);doc.setTitle('多维质量评估报告');doc.setAuthor('CityScene');doc.setCreationDate(new Date(a.completedAt!))
 fontBytes??=fetch(`${import.meta.env.BASE_URL}fonts/NotoSansSC.ttf`).then(r=>{if(!r.ok)throw Error('中文字体加载失败');return r.arrayBuffer()}).catch(e=>{fontBytes=undefined;throw e})
 const font=await doc.embedFont(await fontBytes,{subset:false}),navy=rgb(.078,.149,.251),gray=rgb(.42,.47,.53),blue=rgb(.086,.365,1),border=rgb(.85,.88,.92)
 let page=doc.addPage([595.28,841.89]),y=786
 const next=()=>{page=doc.addPage([595.28,841.89]);y=786}
 function wrap(text:string,width:number,size:number){const rows:string[]=[];let row='';for(const char of String(text).replace(/[\r\n]+/g,' ')){if(row&&font.widthOfTextAtSize(row+char,size)>width){rows.push(row);row=char}else row+=char}rows.push(row);return rows}
 function line(text:string,size=10,color=navy){for(const row of wrap(text,495,size)){if(y<65)next();page.drawText(row,{x:50,y,size,font,color});y-=size+8}}
 function section(title:string,min=140){if(y<min)next();y-=10;line(title,13,blue);y-=5}
 function table(headers:string[],rows:string[][],widths:number[]){
  function drawRow(cells:string[],heading=false){const content=cells.map((c,i)=>wrap(c,widths[i]!-14,heading?9:8.5)),height=Math.max(...content.map(c=>c.length))*13+14;if(y-height<65){next();if(!heading)drawRow(headers,true)}let x=50;for(let i=0;i<widths.length;i++){page.drawRectangle({x,y:y-height,width:widths[i]!,height,borderColor:border,borderWidth:.5,color:heading?rgb(.94,.96,.99):rgb(1,1,1)});content[i]!.forEach((text,k)=>page.drawText(text,{x:x+7,y:y-16-k*13,size:heading?9:8.5,font,color:navy}));x+=widths[i]!}y-=height}
  drawRow(headers,true);rows.forEach(row=>drawRow(row));y-=12
 }
 const time=(value?:string)=>value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'未记录'
 const label=(m:Metric)=>`${m.name} / ${m.elements.map(e=>elementNames[e]).join('、')}`
 const status=(m:Metric)=>scoreMetric(m)===undefined?m.state:scoreMetric(m)!>=m.threshold?'通过':'未通过'
 line('CityScene',10,gray);y-=8;line('多维质量评估报告',24);y-=10;line(`报告编号：${a.report.id}`,9,gray);line(`完成时间：${time(a.completedAt)}`,9,gray)
 section('一、评估对象与来源');table(['项目','内容'],[['所属任务',a.name],['数据集标识',a.source.datasetId],['评估对象',a.label],['版本或候选批次',a.source.versionId??a.source.runId??'未记录'],['区域 / 坐标系',`${a.plan.region} / ${a.plan.crs}`],['参考时期 / 边界',`${a.plan.period} / ${a.plan.boundary}`],['评估时间',time(a.createdAt)],['数据依据',a.dataOrigin],['评估方案',`${a.profile.name} / ${a.profile.id}`]],[110,385])
 section('二、评分与结论');line(a.summary.conclusion,14);table(['综合分','语义层次','关系层次','有效覆盖率','完成 / 应评指标','阻塞项失败'],[[formatScore(a.summary.score),formatScore(a.summary.semantic),formatScore(a.summary.relation),`${(a.summary.coverage*100).toFixed(1)}%`,`${a.summary.completed} / ${a.summary.applicable}`,String(a.summary.blockingFailures)]],[80,80,80,80,95,80]);line(`不适用 ${a.summary.excluded} 项。${a.summary.coverage<1?'已有分数仅为部分得分，不构成完整通过结论。':a.summary.score===undefined?'只有单层得分，不构成双层次综合通过结论。':'结论使用未舍入数值判定。'}`,9,gray)
 section('三、评分方案与判定');table(['项目','规则'],[['指标公式','合规样本数 / 应检样本数 × 100；样本数为零时不评分'],['语义层次','目标要素等权；每个要素内部指标等权'],['关系层次','适用关系指标等权'],['综合权重',`语义层次 ${a.profile.semanticWeight*100}%；关系层次 ${a.profile.relationWeight*100}%`],['通过条件',`综合分和各层均 ≥ ${a.profile.threshold} 分；有效覆盖率 100%；阻塞项通过`],['阻塞项','属性类型规范率、空间或轨迹有效率；通过阈值 100 分'],['缺测处理','缺少输入、执行失败和样本不足不记为满分；不适用不计入应评数量'],['方案依据','本项目模拟约定，不代表行业认证或实测质量结论。报告按冻结输入和结果生成，版本确认关系以工作流记录为准。']],[110,385])
 for(const [index,layer] of ['语义层次','关系层次'].entries()){
 section(`${index===0?'四':'五'}、${layer}指标评分`)
 table(['指标 / 要素','合规 / 应检','指标值','得分','阈值','状态 / 问题数'],a.metrics.filter(m=>m.layer===layer).map(m=>[label(m),m.total===undefined?'未统计':`${m.passed} / ${m.total}`,m.score===undefined?'—':`${m.score.toFixed(2)}%`,formatScore(m.score),`≥ ${m.threshold}`,`${status(m)} / ${m.total===undefined?'—':m.total-m.passed!}`]),[150,75,60,50,55,105])
 }
 section('六、指标判据与数值依据');table(['指标 / 要素','业务判据 / 适用性','数据依据'],a.metrics.map(m=>[label(m),`${m.criterion}${m.reason?`；${m.reason}`:''}`,m.origin]),[150,275,70])
 section('七、问题明细');const problems=a.metrics.flatMap(m=>m.problems.map(p=>[label(m),`${p.object}：${p.description}`]));if(problems.length)table(['指标 / 要素','问题统计与描述'],problems,[150,345]);else line('未记录问题；不适用、缺少输入及样本不足请参见指标状态。')

 for(const [i,p] of doc.getPages().entries()){p.drawLine({start:{x:50,y:45},end:{x:545,y:45},thickness:.5,color:border});p.drawText('CityScene / 多维质量评估报告',{x:50,y:28,size:8,font,color:gray});p.drawText(`${i+1} / ${doc.getPageCount()}`,{x:510,y:28,size:8,font,color:gray})}
 return doc.save()
}
export async function downloadQualityReport(a:Assessment){const bytes=await createQualityReport(a),url=URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer],{type:'application/pdf'}));const link=document.createElement('a');link.href=url;link.download=`${a.name}-${a.label}-质量评估报告.pdf`.replace(/[\\/:*?"<>|]/g,'-');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
