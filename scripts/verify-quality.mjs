import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import ts from 'typescript'
const {chromium}=await import(process.env.CITYSCENE_PLAYWRIGHT??'file:///C:/Users/danruo/AppData/Local/Temp/cityscene-ui-check/node_modules/playwright/index.mjs')
const base=process.env.CITYSCENE_URL??'http://127.0.0.1:5182/'
const output='artifacts/quality-review';await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true}),ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await ctx.newPage();page.setDefaultTimeout(60000)
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message)});page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){errors.push(m.text());console.log(m.type(),m.text())}})
const source=ts.transpileModule(await readFile('src/features/tasks/domain/model.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll('./default-workflow.json','data:text/javascript;base64,'+Buffer.from('export default '+await readFile('src/features/tasks/domain/default-workflow.json','utf8')).toString('base64'))
const m=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const fixture=(name,confirmed)=>{const task=m.createTask(name,['terrain','river','lake','trees','vehicles']);Object.assign(task.plan,{region:'南京市',boundary:'118.6,31.9,119,32.2',references:['asset:roads']});for(const e of m.generationElements(task.plan))task.plan.configs[e].raw=m.template(e);m.validatePlan(task.plan);const run=m.startRun(task,'success',0);for(let t=0;t<60000;t+=3000)m.tickRun(run,t);if(confirmed)m.confirmVersion(task,run,'基础版本',0);return task}
const candidate=fixture('候选质量评估验收',false),official=fixture('正式版本质量评估验收',true)
const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cityscene.tasks.v1')))
let navigation=0
const visit=async path=>{await page.goto(`${base}?quality-review=${++navigation}#${path}`);await page.waitForURL(u=>u.hash==='#'+path);await page.locator('.quality-page,.task-workflow-page').first().waitFor()}
const waitComplete=id=>page.waitForFunction(id=>JSON.parse(localStorage.getItem('cityscene.tasks.v1')).quality.evaluations.find(x=>x.id===id)?.status==='已完成',id)
try{
 await visit('/quality/start');await page.locator('.quality-catalog').waitFor();assert.equal(await page.locator('.secondary-link').count(),2)
 await page.screenshot({path:`${output}/1440-targets.png`,fullPage:true})
 const samples=(await db()).quality.evaluations;assert.equal(samples.length,4)
 const missing=samples.find(a=>a.scenario==='missing');await visit(`/quality/history/${missing.id}`);assert.ok((await page.locator('.quality-scoreboard').innerText()).includes('评估不完整'));await page.screenshot({path:`${output}/1440-incomplete.png`,fullPage:true})
 const failed=samples.find(a=>a.scenario==='timeout');await visit(`/quality/history/${failed.id}`);await page.getByRole('button',{name:'重试剩余指标',exact:true}).click();await waitComplete(failed.id);assert.ok((await db()).quality.evaluations.find(a=>a.id===failed.id).metrics.filter(m=>m.state==='已完成').every(m=>m.attempts===1))
 await page.evaluate(tasks=>localStorage.setItem('cityscene.tasks.v1',JSON.stringify({schemaVersion:1,tasks})),[candidate,official]);await page.reload()
 const candidateRun=candidate.runs[0].id
 await visit(`/build/tasks/${candidate.id}/workflow?view=runs&runId=${candidateRun}&nodeId=quality`)
 console.log('OPEN WORKFLOW',page.url());await page.getByRole('button',{name:'前往质量评估',exact:true}).click();await page.getByRole('button',{name:'质量评估',exact:true}).click();await page.locator('.quality-scoreboard').waitFor()
 const current=(await db()).quality.evaluations.find(a=>a.source.runId===candidateRun);assert.ok(current)
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('cityscene.tasks.v1')).quality.evaluations.find(a=>a.id===id).metrics.some(m=>m.state==='已完成'),current.id);await page.reload();await waitComplete(current.id)
 await page.locator('.quality-metrics').getByRole('button',{name:'明细',exact:true}).first().click();await page.locator('.arco-drawer .arco-descriptions').waitFor();await page.waitForTimeout(350);await page.screenshot({path:`${output}/1440-metric-detail.png`,fullPage:true});await page.locator('.arco-drawer .arco-drawer-close-btn').click();await page.locator('.arco-drawer-mask').waitFor({state:'hidden'})
 await page.getByRole('button',{name:/评分规则/}).click();await page.locator('.arco-modal .arco-descriptions').waitFor();await page.locator('.arco-modal-close-btn').click();await page.locator('.arco-modal-mask').waitFor({state:'hidden'});await page.locator('h1').scrollIntoViewIfNeeded()
 await page.screenshot({path:`${output}/1440-panel.png`,fullPage:true});await page.locator('.quality-metric-toolbar .arco-tabs-tab').filter({hasText:'关系层次'}).click();await page.screenshot({path:`${output}/1440-relations.png`,fullPage:true})
 await page.getByRole('button',{name:'返回工作流',exact:true}).click();await page.getByRole('button',{name:'查看评估记录',exact:true}).waitFor();assert.ok((await page.locator('.quality-node-results').innerText()).includes('评估通过'))
 await visit(`/build/tasks/${candidate.id}/workflow?view=runs&runId=${candidateRun}&nodeId=review`);await page.getByRole('button',{name:'查看质量评估报告',exact:true}).waitFor();await page.getByRole('button',{name:'确认保存版本',exact:true}).click();await page.getByText('版本已保存',{exact:true}).waitFor()
 const saved=(await db()).tasks.find(t=>t.id===candidate.id).versions[0];assert.equal(saved.quality,'评估通过');assert.equal(saved.reports.quality.id,current.report?.id??`report-${current.id}`)
 console.log('PASS candidate quality, reload recovery and confirmation')
 const frozen=JSON.stringify((await db()).tasks.find(t=>t.id===official.id))
 await visit('/quality/start');await page.locator('input[aria-label="搜索任务"]').fill(official.name);await page.locator('.arco-table-tr').filter({hasText:official.name}).locator('.arco-radio').click();await page.locator('input[aria-label="搜索任务"]').fill('无匹配验收目标');assert.equal(await page.getByRole('button',{name:'质量评估',exact:true}).isDisabled(),true);await page.locator('input[aria-label="搜索任务"]').fill(official.name);await page.getByRole('button',{name:'质量评估',exact:true}).click()
 const independent=(await db()).quality.evaluations.find(a=>a.source.taskId===official.id);await waitComplete(independent.id);assert.equal(JSON.stringify((await db()).tasks.find(t=>t.id===official.id)),frozen)
 await page.setViewportSize({width:1366,height:768});for(let k=0;k<4;k++){await page.getByRole('button',{name:k%2?'展开二级导航':'收起二级导航',exact:true}).click();await page.waitForTimeout(80)}await page.waitForTimeout(400)
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`${output}/1366-panel.png`,fullPage:true})
 await visit('/quality/history');await page.locator('input[aria-label="搜索任务"]').fill(official.name);await page.getByRole('button',{name:'查看详情',exact:true}).click();const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'下载结果',exact:true}).click();const download=await downloadPromise;await download.saveAs(`${output}/quality-result.pdf`)
 const bytes=await readFile(`${output}/quality-result.pdf`);assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>10000);const report=(await db()).quality.evaluations.find(a=>a.id===independent.id);assert.equal(report.summary.conclusion,'评估通过');await writeFile(`${output}/pdf-expected.json`,JSON.stringify({id:report.report.id,name:report.name,score:report.summary.score,metrics:report.metrics.length},null,2))
 await page.screenshot({path:`${output}/1366-history-detail.png`,fullPage:true});console.log('PASS official independent assessment, frozen version and PDF export')
 await writeFile(`${output}/review.json`,JSON.stringify({flows:2,errors,report:report.id},null,2));assert.deepEqual(errors,[])
}catch(error){await page.screenshot({path:`${output}/failure.png`,fullPage:true});await writeFile(`${output}/failure.json`,JSON.stringify({url:page.url(),body:await page.locator('body').innerText(),db:await db(),errors},null,2));throw error}finally{await browser.close()}
