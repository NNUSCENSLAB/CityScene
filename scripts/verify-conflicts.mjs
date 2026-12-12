import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import ts from 'typescript'
const {chromium}=await import(process.env.CITYSCENE_PLAYWRIGHT??'file:///C:/Users/danruo/AppData/Local/Temp/cityscene-ui-check/node_modules/playwright/index.mjs')
const base=process.env.CITYSCENE_URL??'http://127.0.0.1:5173/'
const output='artifacts/conflict-review';await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true});const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});const page=await ctx.newPage();page.setDefaultTimeout(30000)
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('BROWSER ERROR',m.text())}})
const source=ts.transpileModule(await readFile('src/features/tasks/domain/model.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll('./default-workflow.json','data:text/javascript;base64,'+Buffer.from('export default '+await readFile('src/features/tasks/domain/default-workflow.json','utf8')).toString('base64'))
const m=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const fixture=(name,confirmed)=>{const task=m.createTask(name,['terrain','river','lake','trees','vehicles']);Object.assign(task.plan,{region:'南京市',boundary:'118.6,31.9,119,32.2',references:['asset:roads']});for(const e of m.generationElements(task.plan))task.plan.configs[e].raw=m.template(e);m.validatePlan(task.plan);const run=m.startRun(task,'success',0);for(let t=0;t<60000;t+=3000)m.tickRun(run,t);if(confirmed)m.confirmVersion(task,run,'基础版本',0);return task}
const candidate=fixture('候选成果消解验收',false),official=fixture('正式版本消解验收',true)
const visit=async path=>{await page.goto(`${base}#${path}`);await page.locator('.conflict-page,.task-workflow-page,.dataset-asset-detail').first().waitFor()}
const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cityscene.tasks.v1')))
try{
 await visit('/conflicts/detection');await page.locator('.conflict-catalog').waitFor();assert.equal(await page.locator('.secondary-link').count(),3);assert.ok((await db()).conflicts.detections.length>=3);await page.screenshot({path:`${output}/1440-catalog.png`,fullPage:true})
 const sample=await db(),sampleResolution=sample.conflicts.resolutions.find(r=>sample.conflicts.detections.find(d=>d.id===r.detectionId)?.source.taskId==='conflict-demo-nanjing'&&r.status==='已完成');assert.ok(sampleResolution)
 await visit(`/conflicts/history/${sampleResolution.detectionId}`);await page.locator('.conflict-map[data-ready=true]').waitFor();await page.locator('.conflict-metrics').waitFor();assert.ok((await page.locator('.conflict-data-attribution').innerText()).includes('OpenStreetMap'));await page.screenshot({path:`${output}/nanjing-public-data.png`,fullPage:true})
 const parameterDownload=page.waitForEvent('download',{timeout:60000});await page.getByRole('button',{name:'下载报告',exact:true}).click();await (await parameterDownload).saveAs(`${output}/nanjing-parameter-report.pdf`)
 await visit('/conflicts/detection')

 await page.evaluate(tasks=>{localStorage.setItem('cityscene.tasks.v1',JSON.stringify({schemaVersion:1,tasks}))},[candidate,official]);await page.reload();await page.locator('.conflict-catalog').waitFor()
 await page.locator('.arco-table-tr').filter({hasText:official.name}).locator('.arco-radio').click();assert.equal(await page.getByRole('button',{name:'开始检测',exact:true}).isEnabled(),true);await page.getByRole('button',{name:'开始检测',exact:true}).click();await page.getByRole('button',{name:'执行检测',exact:true}).waitFor();
 for(const [i,task] of [candidate,official].entries()){
  console.log('FLOW',task.name)
  const runId=task.runs[0].id
  await visit(`/build/tasks/${task.id}/workflow?view=runs&runId=${runId}&nodeId=conflicts`)
  await page.getByRole('button',{name:'前往冲突消解',exact:true}).click();await page.getByRole('button',{name:'执行检测',exact:true}).waitFor();await page.locator('.conflict-map[data-ready=true]').waitFor()
  assert.ok((await page.locator('.conflict-rules').innerText()).includes('河网拓扑连通性'))
  await page.getByRole('button',{name:'执行检测',exact:true}).click();await page.getByRole('button',{name:'检测完成',exact:true}).waitFor();await page.locator('.conflict-object-button').first().click()
  await page.screenshot({path:`${output}/${i}-detection.png`,fullPage:true})
  const detection=(await db()).conflicts.detections.find(x=>x.source.taskId===task.id);assert.ok(detection.objects.length>=7)
  await page.getByRole('button',{name:'检测完成',exact:true}).click();await page.getByRole('button',{name:'前往冲突处理',exact:true}).click();await page.getByRole('button',{name:'执行消解',exact:true}).click()
  await page.waitForFunction(id=>{const x=JSON.parse(localStorage.getItem('cityscene.tasks.v1'));return x.conflicts.detections.find(d=>d.id===id).objects.some(o=>o.state==='已处理')},detection.id)
  await page.reload();await page.locator('.conflict-map[data-ready=true]').waitFor()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cityscene.tasks.v1')).conflicts.resolutions[0].status==='已完成',null,{timeout:45000})
  await page.getByRole('button',{name:'确定',exact:true}).last().click();await page.locator('.arco-modal-mask').waitFor({state:'hidden'})
  const state=await db(),resolution=state.conflicts.resolutions[0];assert.ok(state.conflicts.detections.find(d=>d.id===detection.id).objects.every(o=>o.attempts===1))
  if(i===1)await page.setViewportSize({width:1366,height:768})
  if(i===1){for(let k=0;k<4;k++){await page.getByRole('button',{name:k%2?'展开二级导航':'收起二级导航',exact:true}).click();await page.waitForTimeout(60)}await page.waitForTimeout(400)}await page.screenshot({path:`${output}/${i}-resolution.png`,fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await visit(`/conflicts/history/${detection.id}`);await page.locator('.conflict-map[data-ready=true]').waitFor()
  if(i===1){const downloadPromise=page.waitForEvent('download',{timeout:60000});await page.getByRole('button',{name:'下载报告',exact:true}).click();const download=await downloadPromise;await download.saveAs(`${output}/resolution-report.pdf`);assert.equal(await download.failure(),null)}
  await page.getByRole('button',{name:'前往成果确认',exact:true}).click();await page.getByRole('button',{name:'确认保存版本',exact:true}).click();await page.getByText('版本已保存',{exact:true}).waitFor()
  const result=(await db()).tasks.find(t=>t.id===task.id);assert.equal(result.versions.length,i===0?1:2);assert.equal(result.versions.at(-1).conflict,'已消解');assert.ok(result.versions.at(-1).reports.conflicts);assert.equal(result.runs.length,i===0?1:2)
  if(i===1){assert.deepEqual(result.versions[0],JSON.parse(JSON.stringify(official.versions[0])));await visit(`/assets/datasets/${task.datasetId}?versionId=${result.versions.at(-1).id}`);assert.ok((await page.locator('.dataset-asset-detail').innerText()).includes('文件未就绪'))}
  console.log('PASS',task.name,resolution.id)
 }
 await writeFile(`${output}/review.json`,JSON.stringify({flows:2,errors},null,2));assert.deepEqual(errors,[])
}catch(error){await page.screenshot({path:`${output}/failure.png`,fullPage:true});await writeFile(`${output}/failure.json`,JSON.stringify({url:page.url(),body:await page.locator('body').innerText(),db:await db(),errors},null,2));throw error}finally{await browser.close()}
