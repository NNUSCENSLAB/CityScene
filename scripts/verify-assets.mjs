import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import ts from 'typescript'
const { chromium } = await import(process.env.CITYSCENE_PLAYWRIGHT ?? 'playwright')
const base = process.env.CITYSCENE_URL ?? 'http://127.0.0.1:5173/'
const output = process.env.CITYSCENE_ASSET_OUTPUT ?? 'artifacts/asset-review/development'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []; const paths = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('[vite]')) errors.push(message.text()) })
let navigationCount = 0
const visit = async path => { await page.goto(`${base}?assetReview=${++navigationCount}#${path}`); await page.locator(['/assets/data','/assets/visualizations'].includes(path) ? '.not-found-panel' : path.split('?')[0] === '/assets/datasets' ? '.dataset-assets-page' : '.dataset-asset-detail,.asset-not-found').first().waitFor() }
const choose = async (label, value) => { await page.getByLabel(label, { exact: true }).click(); await page.locator('.arco-select-option:visible').filter({ hasText: new RegExp(`^${value}$`) }).click() }
const screenshot = name => page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled', fullPage: true })
const pass = name => { paths.push(name); console.log('PASS', name) }
try {
  // 1. Navigation and filtered catalog.
  await visit('/assets/datasets')
  assert.equal(await page.locator('.secondary-navigation .secondary-link').count(), 1)
  assert.ok(await page.locator('.asset-name').count() >= 5)
  await page.getByLabel('搜索数据集名称', { exact: true }).fill('栖霞')
  await choose('资产要素筛选', '树木'); await choose('资产区域筛选', '南京市')
  assert.equal(await page.locator('.asset-name').count(), 1)
  await choose('资产要素筛选', '机动车流'); assert.equal(await page.locator('.asset-name').count(), 0)
  await page.getByRole('button', { name: '清除筛选', exact: true }).first().click()
  assert.ok(await page.locator('.asset-name').count() >= 5)
  await screenshot('1440-catalog')
  for (const path of ['/assets/data', '/assets/visualizations']) { await visit(path); assert.equal(await page.locator('.not-found-panel').count(), 1) }
  pass('导航精简、筛选及旧地址')

  // 2. A self-contained two-version fixture in an isolated browser store.
  const code = ts.transpileModule(await readFile('src/features/tasks/domain/model.ts', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  const m = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  const task = m.createTask('版本切换验收', ['trees']); task.id = 'asset-review-task'; task.datasetId = 'asset-review-dataset'
  Object.assign(task.plan, { region: '南京市', boundary: '118.6,31.9,119.0,32.2' })
  for (const element of m.generationElements(task.plan)) task.plan.configs[element].raw = m.template(element)
  const finish = run => { for (let t = 0; t < 60000 && run.status !== '执行成功'; t += 3000) m.tickRun(run, t) }
  m.validatePlan(task.plan); const r1 = m.startRun(task, 'success', 0); finish(r1); const v1 = m.confirmVersion(task, r1, '初次生成', 0)
  m.incremental(task, v1.id); task.plan.region = '苏州市'; m.validatePlan(task.plan); const r2 = m.startRun(task, 'success', 0); finish(r2); const v2 = m.confirmVersion(task, r2, '区域更新', 100000)
  await page.evaluate(task => { const key = 'cityscene.tasks.v1', db = JSON.parse(localStorage.getItem(key)); db.tasks.push(task); localStorage.setItem(key, JSON.stringify(db)) }, task)
  await visit(`/assets/datasets/${task.datasetId}`); await page.locator('.dataset-asset-detail').waitFor()
  assert.ok(page.url().includes(v2.id)); assert.ok((await page.locator('.asset-information').innerText()).includes('苏州市'))
  await choose('数据集版本', 'V1'); await page.reload(); await page.locator('.dataset-asset-detail').waitFor()
  assert.ok(page.url().includes(v1.id)); assert.ok((await page.locator('.asset-information').innerText()).includes('南京市'))
  await screenshot('1440-detail')
  await page.setViewportSize({ width: 1366, height: 768 }); await screenshot('1366-detail')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.equal(await page.locator('.secondary-link[aria-current=page]').getAttribute('aria-label'), '数据集资产')
  await visit(`/assets/datasets/${task.datasetId}?versionId=wrong`); assert.equal(await page.locator('.asset-not-found').count(), 1)
  pass('版本切换、刷新及无效引用')

  // 3. Archived provenance and browser back.
  await visit('/assets/datasets/dataset-9'); await page.locator('.dataset-asset-detail').waitFor()
  const assetURL = page.url()
  assert.ok((await page.locator('.asset-information').innerText()).includes('已归档'))
  await page.getByRole('button', { name: '查看生产任务', exact: true }).click(); await page.locator('.workflow-node-drawer').waitFor()
  assert.ok(page.url().includes('/task-009/workflow')); assert.ok(page.url().includes('nodeId=review'))
  assert.equal(await page.getByRole('button', { name: '确认保存版本', exact: true }).count(), 0)
  await page.goBack(); await page.locator('.dataset-asset-detail').waitFor(); assert.equal(page.url(), assetURL)
  pass('归档任务溯源及后退恢复')

  // 4. Actual ZIP downloads and an unavailable version.
  assert.equal(await page.getByRole('button', { name: '下载数据集', exact: true }).isDisabled(), true)
  for (const id of ['dataset-5', 'dataset-6']) {
    await visit(`/assets/datasets/${id}`); await page.locator('.dataset-asset-detail').waitFor()
    await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(button => button.textContent.includes('下载数据集'))?.disabled)
    const waiting = page.waitForEvent('download'); await page.getByRole('button', { name: '下载数据集', exact: true }).click(); const download = await waiting
    assert.equal(download.suggestedFilename(), `${id}-v1-sample.zip`)
    const destination = `${output}/${download.suggestedFilename()}`; await download.saveAs(destination)
    const manifest = JSON.parse(execFileSync('python', ['-c', 'import sys,json,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; m=json.loads(z.read("manifest.json")); assert m["sample"] is True; assert len(m["files"])==2; assert m["reports"]==[]; [(json.loads(z.read(f["filename"])),len(z.read(f["filename"]))==f["bytes"] or (_ for _ in ()).throw(Exception("size"))) for f in m["files"]]; print(json.dumps(m))', destination], { encoding: 'utf8' }))
    assert.equal(manifest.datasetId, id); assert.equal(manifest.versionNumber, 1)
  }
  await screenshot('1366-download-ready')
  pass('ZIP 下载核对及未就绪保护')
  assert.deepEqual(errors, [])
} finally {
  await writeFile(`${output}/review.json`, JSON.stringify({ base, paths, errors }, null, 2)); await browser.close()
}
