<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { taskDatabase } from '../composables/useTasks'
import { formatScore } from '../../quality/catalog'
import { effectiveOutputs, integrated, canConfirmRun, clone, defaultSettings, elementNames, elements, generationDependencies, generationElements, parseConfig, processingResults, resources, serializeConfig, services, template } from '../domain/model'
import type { Element, GenerationSettings, Plan, Run, Version } from '../domain/model'
import StatusBadge from './StatusBadge.vue'
import ElementSelector from './ElementSelector.vue'
import ElementConfigEditor from './ElementConfigEditor.vue'
const ConfigurationMap = defineAsyncComponent(() => import('./ConfigurationMap.vue'))

const props = defineProps<{ nodeId: string; plan: Plan; run?: Run; version?: Version; readonly: boolean; container: HTMLElement }>()
const emit = defineEmits<{ close: []; apply: [plan: Plan]; interaction: [id: string, choice: string]; confirm: [note: string]; processing: [stage: 'conflicts' | 'quality'] }>()
const qualityRouter=useRouter()
const qualityRecords=computed(()=>taskDatabase.value.quality?.evaluations??[])
const qualityActive=computed(()=>!props.version?qualityRecords.value.find(a=>a.id===props.run?.qualityEvaluationId):undefined)
const qualityReport=computed(()=>{const id=processing.value.reports.quality?.id;return id?qualityRecords.value.find(a=>a.report?.id===id):undefined})
const qualityLatest=computed(()=>props.version?qualityRecords.value.find(a=>a.source.versionId===props.version!.id):props.run?qualityRecords.value.find(a=>a.source.runId===props.run!.id):undefined)
function openQuality(id:string){qualityRouter.push(`/quality/history/${id}`)}
const buffer = ref<Plan>(clone(props.plan))
const settings = ref<GenerationSettings>(defaultSettings('terrain')); const preview = ref('form')
const original = ref(''); const error = ref(''); const choice = ref(''); const note = ref('')
const element = computed(() => elements.includes(props.nodeId as Element) ? props.nodeId as Element : undefined)
const config = computed(() => element.value ? buffer.value.configs[element.value] : undefined)
const state = () => JSON.stringify({ plan: buffer.value, settings: settings.value })
function reset() {
  buffer.value = clone(props.plan); error.value = ''; choice.value = ''; note.value = ''
  if (element.value) { try { settings.value = parseConfig(config.value!.raw, element.value).settings } catch { settings.value = defaultSettings(element.value) } }
  original.value = state()
}
watch(() => [props.nodeId, props.plan.revision, props.run?.id], reset, { immediate: true })
const dirty = computed(() => !props.readonly && state() !== original.value)
defineExpose({ dirty, reset })
const title = computed(() => element.value ? `${elementNames[element.value]}${config.value?.reuse ? '复用' : '生成'}` : props.run?.nodes.find(n => n.id === props.nodeId)?.name ?? ({ task: '任务信息', scene: '场景信息', assemble: '成果集成', conflicts: '冲突消解', quality: '质量评估', check: '基础检查', review: '成果确认' } as Record<string, string>)[props.nodeId])
const pending = computed(() => props.run?.interactions.find(i => i.nodeId === props.nodeId && !i.handledAt))
const execution = computed(() => props.run?.nodes.find(n => n.id === props.nodeId))
const processing = computed(() => processingResults(props.run, props.version))
const manualStage = computed(() => props.nodeId === 'conflicts' || props.nodeId === 'quality')
const canProcess = computed(() => Boolean(props.version || props.run?.status === '执行成功' && props.run.disposition === 'open') && integrated(props.run))
const stageStatus = computed(() => props.nodeId === 'conflicts' ? processing.value.conflict : qualityActive.value?'评估中':processing.value.quality)
const datasetReady = computed(() => { const run = props.run; return Boolean(run && props.plan.targets.every(element => effectiveOutputs(run)[element])) })
const reports = computed(() => ([{ id: 'conflicts', name: '冲突消解报告' }, { id: 'quality', name: '质量评估报告' }] as const).map(item => ({ ...item, report: processing.value.reports[item.id] })))
const logs = computed(() => execution.value?.logs.map(line => line.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z/, value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }))).join('\n') || '暂无日志')
const input = computed(() => element.value ? services[element.value].input : undefined)
const dependencies = computed(() => element.value ? generationDependencies(buffer.value, element.value) : [])
const inputs = computed(() => [
  ...resources.filter(r => r.type === input.value).map(r => ({ value: r.id, label: `${r.name} ${r.version}` })),
  ...(input.value === 'dem' && generationElements(buffer.value).includes('terrain') && element.value !== 'terrain' ? [{ value: 'node:terrain', label: '地形生成结果' }] : []),
])
function fillTemplate() { if (!element.value || !config.value) return; config.value.raw = template(element.value,buffer.value); settings.value = parseConfig(config.value.raw, element.value).settings; config.value.precision = 10; error.value = '' }
async function importFile(file: File): Promise<boolean> {
  if (!element.value || !config.value) return false
  try { if (file.size > 1048576) throw new Error('配置文件不能超过 1 MiB'); const raw = await file.text(); const parsed = parseConfig(raw, element.value); config.value.raw = raw; config.value.precision = parsed.precision; settings.value = parsed.settings; error.value = '' }
  catch (e) { error.value = (e as Error).message }
  return false
}
function apply() {
  try { if (element.value && config.value && !config.value.reuse) { config.value.raw = serializeConfig(element.value, config.value.precision, settings.value); parseConfig(config.value.raw, element.value) }; if (props.nodeId === 'scene' && !buffer.value.targets.length) throw new Error('至少选择一个目标要素'); emit('apply', clone(buffer.value)) }
  catch (e) { error.value = (e as Error).message }
}
</script>

<template>
  <a-drawer class="workflow-node-drawer" :visible="true" placement="right" width="50%" :popup-container="container" :mask="false" :mask-closable="false" :esc-to-close="true" body-class="node-drawer-body" @cancel="emit('close')">
    <template #title><div class="node-drawer-title"><strong>{{ title }}</strong><StatusBadge v-if="manualStage && !execution" :status="canProcess ? stageStatus : '等待上游'" /><StatusBadge v-else-if="execution" :status="execution.status" /><span v-else-if="readonly" class="readonly-label">只读</span><a-radio-group v-if="element" v-model="preview" type="button" size="small" class="configuration-view-toggle" aria-label="配置展示方式"><a-radio value="form">表单配置</a-radio><a-radio value="map">地图预览</a-radio></a-radio-group></div></template>
    <div v-if="error" class="field-error" role="alert">{{ error }}</div>
    <div v-if="pending" class="interaction-panel"><h3>待处理事项</h3><div class="key-values"><span>处理内容</span><strong>{{ pending.reason }}</strong></div><a-form :model="{ choice }" layout="vertical"><a-form-item label="候选方案"><a-select v-model="choice" aria-label="候选方案" :options="pending.options" placeholder="请选择" :disabled="run?.status === '已暂停' || !!run?.command" /></a-form-item></a-form><a-button type="primary" :disabled="!choice || run?.status === '已暂停' || !!run?.command" @click="emit('interaction', pending.id, choice)">确认并继续</a-button></div>
    <a-form v-if="nodeId === 'task'" :model="buffer.taskInfo" layout="vertical" :disabled="readonly"><a-form-item label="任务名称"><a-input v-model="buffer.taskInfo.name" :input-attrs="{ 'aria-label': '任务名称' }" :max-length="80" /></a-form-item><a-form-item label="任务描述"><a-textarea v-model="buffer.taskInfo.description" :textarea-attrs="{ 'aria-label': '任务描述' }" :max-length="1000" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item></a-form>
    <a-form v-else-if="nodeId === 'scene'" :model="buffer" layout="vertical" class="node-form-grid" :disabled="readonly">
      <a-form-item label="目标区域" field="region"><a-input v-model="buffer.region" :input-attrs="{ 'aria-label': '目标区域' }" placeholder="区域名称" /></a-form-item>
      <a-form-item label="空间边界" field="boundary"><a-input v-model="buffer.boundary" :input-attrs="{ 'aria-label': '空间边界' }" placeholder="xmin,ymin,xmax,ymax" /></a-form-item>
      <a-form-item label="坐标系统" field="crs"><a-input v-model="buffer.crs" :input-attrs="{ 'aria-label': '坐标系统' }" /></a-form-item>
      <a-form-item label="参考时期" field="period"><a-input v-model="buffer.period" :input-attrs="{ 'aria-label': '参考时期' }" /></a-form-item>
      <a-form-item label="公共精度（米）" field="resolution"><a-input-number v-model="buffer.resolution" :min="0.01" :input-attrs="{ 'aria-label': '公共精度' }" /></a-form-item>
      <a-form-item class="scene-elements" label="目标要素"><ElementSelector v-model="buffer.targets" :disabled="readonly" :show-dependencies="buffer.dependencyVersion === 2" /></a-form-item>
    </a-form>
    <template v-else-if="element && config">
      <ConfigurationMap v-if="preview === 'map'" :settings="settings" :plan="buffer" />
      <div v-else class="node-config-fields">
        <div class="configuration-file-heading"><span>生成配置</span><div v-if="!readonly && !config.reuse"><a-upload accept=".json,application/json" :show-file-list="false" :on-before-upload="importFile"><template #upload-button><a-button size="small">导入配置</a-button></template></a-upload><a-button type="text" size="small" @click="fillTemplate">使用配置模板</a-button></div></div>
        <a-form :model="config" layout="vertical" :disabled="readonly || config.reuse" class="node-form-grid generation-common-fields">
          <a-form-item label="生成服务"><a-select v-model="config.serviceId" aria-label="生成服务" :options="[{ value: services[element].id, label: services[element].name }]" /></a-form-item>
          <a-form-item label="输出精度（米）"><a-input-number v-model="config.precision" :input-attrs="{ 'aria-label': '精度参数' }" :min="0.001" /></a-form-item>
          <a-form-item v-if="input && !dependencies.length" label="输入来源"><a-select v-model="config.source" aria-label="输入来源" :options="inputs" placeholder="请选择" /></a-form-item>
        </a-form>
        <div v-if="dependencies.length" class="generation-inputs"><span>依赖输入</span><a-tag v-for="parent in dependencies" :key="parent" size="small">{{ elementNames[parent] }}生成结果</a-tag></div>
        <a-checkbox v-if="buffer.baseComponents[element]" v-model="config.reuse" :disabled="readonly">复用基础版本数据</a-checkbox>
        <ElementConfigEditor v-model="settings" :element="element" :disabled="readonly || config.reuse" />
      </div>
    </template>
    <div v-else-if="manualStage" class="manual-processing-panel">
      <div v-if="nodeId==='quality'" class="quality-node-results"><div v-if="qualityLatest" class="deliverable-row"><strong>{{version?'最新独立评估':'最近评估'}}</strong><StatusBadge :status="qualityLatest.status==='已完成'?qualityLatest.summary?.conclusion??qualityLatest.status:qualityLatest.status"/><span v-if="qualityLatest.summary">{{formatScore(qualityLatest.summary.score)}} 分</span><a-button type="text" size="small" @click="openQuality(qualityLatest.id)">查看评估记录</a-button></div><div v-if="qualityReport" class="deliverable-row"><strong>有效报告评分</strong><span>{{formatScore(qualityReport.summary?.score)}} 分</span><a-button type="text" size="small" @click="openQuality(qualityReport.id)">查看报告</a-button></div></div>
      <div class="key-values"><span>数据集</span><strong>{{ plan.taskInfo.name }}</strong><span>处理状态</span><StatusBadge :status="stageStatus" /></div>
      <div class="deliverable-row"><strong>{{ nodeId === 'conflicts' ? '冲突消解报告' : '质量评估报告' }}</strong><a-tag :color="processing.reports[nodeId as 'conflicts' | 'quality'] ? 'green' : 'gray'">{{ processing.reports[nodeId as 'conflicts' | 'quality'] ? '已生成' : '未生成' }}</a-tag><span>{{ processing.reports[nodeId as 'conflicts' | 'quality']?.name ?? '—' }}</span></div>
      <div v-if="!canProcess" class="field-warning">{{ run?.disposition === 'discarded' ? '批次已结束' : '成果集成完成后可进入处理模块' }}</div>
    </div>
    <div v-else-if="['review', 'assemble', 'check'].includes(nodeId)" class="result-composition">
      <div class="result-summary"><span>目标组成 {{ plan.targets.length }} 项</span><template v-if="nodeId === 'review'"><span>冲突处理：{{ processing.conflict }}</span><span>质量评估：{{ processing.quality }}</span></template><span v-else-if="execution">处理状态：{{ execution.status }}</span></div>
      <div v-if="nodeId === 'review'" class="deliverable-row"><strong>数据集</strong><a-tag :color="datasetReady ? 'green' : 'gray'">{{ datasetReady ? version ? '已确认' : '待确认' : '未就绪' }}</a-tag><span>{{ plan.taskInfo.name }}</span></div>
      <div v-for="e in plan.targets" :key="e" class="composition-row"><strong>{{ elementNames[e] }}</strong><span>{{ (run ? effectiveOutputs(run)[e] : undefined) ? '已就绪' : '尚无成果' }}</span><code>{{ (run ? effectiveOutputs(run)[e] : undefined) || '—' }}</code></div>
      <div v-if="nodeId === 'review'" class="confirmation-reports"><div v-for="item in reports" :key="item.id" class="deliverable-row"><strong>{{ item.name }}</strong><a-tag :color="item.report ? 'green' : 'gray'">{{ item.report ? version ? '已确认' : '待确认' : '未生成' }}</a-tag><span>{{ item.report?.name ?? '—' }}</span></div></div>
      <a-form v-if="nodeId === 'review' && run && canConfirmRun(run) && run.disposition === 'open'" :model="{ note }" layout="vertical" class="version-note"><a-form-item label="变更说明"><a-input v-model="note" :input-attrs="{ 'aria-label': '变更说明' }" :max-length="200" /></a-form-item></a-form>
    </div>
    <div v-if="plan.issues.some(i => i.nodeId === nodeId)" class="node-issues"><div v-for="(issue, index) in plan.issues.filter(i => i.nodeId === nodeId)" :key="index" :class="issue.severity === 'error' ? 'field-error' : 'field-warning'">{{ issue.message }}</div></div>
    <div v-if="run?.qualityEvaluationId&&!version&&['review','quality'].includes(nodeId)" class="field-warning">质量评估进行中<a-button type="text" size="small" @click="openQuality(run.qualityEvaluationId)">返回评估</a-button></div><a-button v-if="nodeId==='review'&&qualityReport" type="text" @click="openQuality(qualityReport.id)">查看质量评估报告</a-button>
      <div v-if="execution" class="execution-detail"><div class="key-values"><span>尝试次数</span><strong>{{ execution.attempt }}</strong><span v-if="execution.error">异常</span><strong v-if="execution.error" class="field-error">{{ execution.error }}</strong></div><div v-if="execution.inputs && Object.keys(execution.inputs).length" class="execution-inputs"><h3>输入成果</h3><div v-for="(reference, parent) in execution.inputs" :key="parent" class="execution-input-row"><span>{{ elementNames[parent as Element] }}</span><code>{{ reference }}</code></div></div><h3>运行日志</h3><pre class="execution-log">{{ logs }}</pre></div>
    <template #footer><div class="node-drawer-footer"><a-button @click="emit('close')">关闭</a-button><a-button v-if="manualStage" type="primary" :disabled="!canProcess" @click="emit('processing', nodeId as 'conflicts' | 'quality')">{{ nodeId === 'conflicts' ? '前往冲突消解' : '前往质量评估' }}</a-button><a-button v-if="!readonly && ['task', 'scene', ...elements].includes(nodeId)" type="primary" @click="apply">应用配置</a-button><a-button v-if="nodeId === 'review' && run && canConfirmRun(run) && run.disposition === 'open' && !readonly" type="primary" @click="emit('confirm', note)">确认保存版本</a-button></div></template>
  </a-drawer>
</template>
