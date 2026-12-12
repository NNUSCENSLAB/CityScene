<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Descriptions as ADescriptions, DescriptionsItem as ADescriptionsItem, Message } from '@arco-design/web-vue'
import { IconArrowLeft, IconDownload, IconLink } from '@arco-design/web-vue/es/icon'
import { taskDatabase } from '../features/tasks/composables/useTasks'
import { elementNames, services } from '../features/tasks/domain/model'
import type { Element } from '../features/tasks/domain/model'
import { datasetAssets, selectedAssetVersion, productionRun, formatAssetDate, formatBytes } from '../features/assets/model'
import { sampleFor } from '../features/assets/files'
import { useAssetDownloads } from '../features/assets/useAssetDownloads'
import StorageNotice from '../features/tasks/components/StorageNotice.vue'
import StatusBadge from '../features/tasks/components/StatusBadge.vue'
import '../styles/assets.css'
const route = useRoute(); const router = useRouter()
const asset = computed(() => datasetAssets(taskDatabase.value).find(item => item.id === route.params.datasetId))
const version = computed(() => selectedAssetVersion(asset.value, route.query.versionId))
const run = computed(() => asset.value && version.value ? productionRun(asset.value, version.value) : undefined)
const baseVersion = computed(() => { const value = version.value; return asset.value?.versions.find(item => item.id === value?.baseVersionId) })
const sample = computed(() => asset.value && version.value ? sampleFor(asset.value, version.value) : undefined)
const { ready, download, downloading, checking } = useAssetDownloads()
const tabs = [{ id: 'composition', title: '数据组成' }, { id: 'versions', title: '版本记录' }, { id: 'provenance', title: '生产溯源' }]
const tab = computed(() => tabs.some(item => item.id === route.query.tab) ? String(route.query.tab) : 'composition')
watch([asset, () => route.query.versionId], () => { if (asset.value && route.query.versionId === undefined) router.replace({ query: { ...route.query, versionId: asset.value.latest.id } }) }, { immediate: true })
function choose(id: string) { router.push({ query: { ...route.query, versionId: id } }) }
function trace() { if (!asset.value || !run.value) return; router.push({ name: 'task-workflow', params: { taskId: asset.value.task.id }, query: { view: 'runs', runId: run.value.id, nodeId: 'review' } }) }
const rows = computed(() => version.value ? Object.entries(version.value.components).map(([key, reference]) => {
  const element = key as Element; const file = sample.value?.files.find(item => item.element === element)
  return { element, name: elementNames[element], reference, filename: file?.filename ?? '—', format: file?.format ?? services[element].format, size: formatBytes(file?.bytes), source: file ? 'Mock 示例数据' : '生成成果引用' }
}) : [])
const columns = [{ title: '要素', dataIndex: 'name', width: 100 }, { title: '文件名称', dataIndex: 'filename', width: 200 }, { title: '格式', dataIndex: 'format', width: 100 }, { title: '大小', dataIndex: 'size', width: 100 }, { title: '来源', dataIndex: 'source', width: 140 }, { title: '成果引用', dataIndex: 'reference' }]
const reports = computed(() => ([{ key: 'conflicts', name: '冲突消解报告' }, { key: 'quality', name: '质量评估报告' }] as const).map(item => ({ ...item, report: version.value?.reports?.[item.key] })))
</script>
<template>
  <div v-if="asset && version" class="asset-page dataset-asset-detail">
    <StorageNotice @error="Message.error" />
    <header class="task-page-heading"><div class="asset-title"><div class="task-breadcrumb"><RouterLink to="/assets/datasets">资产管理 / 数据集资产</RouterLink> / {{ asset.id }}</div><h1>{{ version.plan.taskInfo.name }}</h1></div><div class="asset-detail-actions"><a-select :model-value="version.id" aria-label="数据集版本" @change="choose(String($event))"><a-option v-for="v in asset.versions" :key="v.id" :value="v.id">V{{ v.number }}</a-option></a-select><a-button :disabled="!ready(asset, version) || downloading" :loading="downloading" type="primary" @click="download(asset, version)"><template #icon><IconDownload /></template>下载数据集</a-button><a-button @click="router.push('/assets/datasets')"><template #icon><IconArrowLeft /></template>返回列表</a-button></div></header>
    <section class="surface asset-information" aria-label="数据集基本信息">
      <div class="asset-section-heading"><h2>基本信息</h2><a-tag :color="ready(asset, version) ? 'green' : 'gray'">{{ ready(asset, version) ? '文件已就绪' : checking ? '检查文件中' : '文件未就绪' }}</a-tag></div>
      <a-descriptions :column="3" :label-style="{ color: '#86909c' }" :value-style="{ color: '#334c6b' }">
        <a-descriptions-item label="数据集编号">{{ asset.id }}</a-descriptions-item><a-descriptions-item label="当前版本">V{{ version.number }}</a-descriptions-item><a-descriptions-item label="确认时间">{{ formatAssetDate(version.createdAt) }}</a-descriptions-item>
        <a-descriptions-item label="所属区域">{{ version.plan.region }}</a-descriptions-item><a-descriptions-item label="坐标系统">{{ version.plan.crs }}</a-descriptions-item><a-descriptions-item label="参考时期">{{ version.plan.period }}</a-descriptions-item>
        <a-descriptions-item label="空间边界">{{ version.plan.boundary }}</a-descriptions-item><a-descriptions-item label="公共精度">{{ version.plan.resolution }} 米</a-descriptions-item><a-descriptions-item label="生产批次">{{ run ? `R${String(run.number).padStart(3, '0')} ${run.type}` : '来源不可用' }}</a-descriptions-item>
        <a-descriptions-item label="来源任务"><div class="asset-source-task"><span>{{ asset.task.name }}</span><a-tag v-if="asset.task.archived" size="small">已归档</a-tag><a-button type="text" size="mini" :disabled="!run" @click="trace"><template #icon><IconLink /></template>查看生产任务</a-button></div></a-descriptions-item><a-descriptions-item label="冲突处理"><StatusBadge :status="version.conflict" /></a-descriptions-item><a-descriptions-item label="质量评估"><StatusBadge :status="version.quality" /></a-descriptions-item>
      </a-descriptions>
    </section>
    <section class="surface asset-detail-body">
      <a-tabs :active-key="tab" @change="router.push({ query: { ...route.query, tab: String($event) } })"><a-tab-pane v-for="item in tabs" :key="item.id" :title="item.title" /></a-tabs>
      <div v-if="tab === 'composition'" class="asset-tab-content">
        <a-table class="asset-files-table" :columns="columns" :data="rows" row-key="element" :bordered="false" :pagination="false" :scroll="{ x: 860 }" />
        <div class="asset-report-list"><div v-for="item in reports" :key="item.key" class="asset-report-row"><strong>{{ item.name }}</strong><a-tag :color="item.report ? 'green' : 'gray'">{{ item.report ? '已生成' : '未生成' }}</a-tag><span>{{ item.report?.name ?? '—' }}</span><time v-if="item.report">{{ formatAssetDate(item.report.createdAt) }}</time></div></div>
        <div v-if="sample" class="asset-file-package"><span>文件包</span><strong>{{ sample.filename }}</strong><a-tag size="small">Mock 示例数据</a-tag><span>{{ formatBytes(sample.bytes) }}</span></div>
      </div>
      <div v-else-if="tab === 'versions'" class="asset-version-list"><article v-for="v in asset.versions" :key="v.id" :class="{ 'asset-current-version': v.id === version.id }"><strong>V{{ v.number }}</strong><span>{{ v.note || '数据集版本' }}</span><time>{{ formatAssetDate(v.createdAt) }}</time><StatusBadge :status="v.conflict" /><StatusBadge :status="v.quality" /><a-button type="text" size="small" :disabled="v.id === version.id" @click="choose(v.id)">{{ v.id === version.id ? '当前版本' : '查看版本' }}</a-button></article></div>
      <div v-else class="asset-tab-content asset-provenance">
        <a-alert v-if="!run" type="warning">生产来源缺失或引用不匹配</a-alert>
        <a-descriptions :column="2"><a-descriptions-item label="任务编号">{{ asset.task.id }}</a-descriptions-item><a-descriptions-item label="批次编号">{{ version.runId }}</a-descriptions-item><a-descriptions-item label="基础版本">{{ baseVersion ? `V${baseVersion.number}` : '—' }}</a-descriptions-item><a-descriptions-item label="版本说明">{{ version.note || '—' }}</a-descriptions-item><a-descriptions-item label="任务描述" :span="2">{{ version.plan.taskInfo.description || '—' }}</a-descriptions-item></a-descriptions>
        <h3>生成配置摘要</h3><div v-for="row in rows" :key="row.element" class="asset-config-row"><strong>{{ row.name }}</strong><span>{{ version.plan.configs[row.element]?.serviceId }}</span><span>{{ version.plan.configs[row.element]?.precision }} 米</span><a-tag size="small">{{ version.plan.configs[row.element]?.reuse ? '复用基础版本' : '生成' }}</a-tag></div>
        <h3>前置成果引用</h3><div v-if="Object.keys(version.intermediates ?? {}).length" class="asset-intermediates"><div v-for="(reference, key) in version.intermediates" :key="key"><span>{{ elementNames[key as Element] }}</span><code>{{ reference }}</code></div></div><span v-else class="cell-muted">无前置成果引用</span>
      </div>
    </section>
  </div>
  <div v-else class="asset-page asset-not-found surface"><h1>数据集或版本未找到</h1><RouterLink class="recovery-link" to="/assets/datasets">返回数据集资产</RouterLink></div>
</template>
