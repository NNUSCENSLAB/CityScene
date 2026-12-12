<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { IconSearch } from '@arco-design/web-vue/es/icon'
import { Message } from '@arco-design/web-vue'
import { taskDatabase } from '../features/tasks/composables/useTasks'
import { elementNames, elements } from '../features/tasks/domain/model'
import type { Element } from '../features/tasks/domain/model'
import { datasetAssets, filterAssets, formatAssetDate } from '../features/assets/model'
import type { DatasetAsset } from '../features/assets/model'
import { useAssetDownloads } from '../features/assets/useAssetDownloads'
import StatusBadge from '../features/tasks/components/StatusBadge.vue'
import StorageNotice from '../features/tasks/components/StorageNotice.vue'
import '../styles/assets.css'
const route = useRoute(); const router = useRouter()
const search = ref(typeof route.query.search === 'string' ? route.query.search : '')
const element = ref(typeof route.query.element === 'string' ? route.query.element : '')
const region = ref(typeof route.query.region === 'string' ? route.query.region : '')
const page = ref(Math.max(1, Number(route.query.page) || 1))
const assets = computed(() => datasetAssets(taskDatabase.value))
const regions = computed(() => [...new Set(assets.value.map(asset => asset.latest.plan.region))].sort())
const filtered = computed(() => filterAssets(assets.value, search.value, element.value, region.value))
const { ready, download, downloading, checking } = useAssetDownloads()
watch([search, element, region], () => { page.value = 1 })
watch([search, element, region, page], () => router.replace({ query: { search: search.value || undefined, element: element.value || undefined, region: region.value || undefined, page: page.value > 1 ? String(page.value) : undefined } }))
watch(() => filtered.value.length, total => { page.value = Math.min(page.value, Math.max(1, Math.ceil(total / 8))) }, { immediate: true })
function open(asset: DatasetAsset) { router.push({ name: 'asset-dataset-detail', params: { datasetId: asset.id }, query: { versionId: asset.latest.id } }) }
function clear() { search.value = ''; element.value = ''; region.value = '' }
const columns = [
  { title: '数据集名称', slotName: 'name', width: 220 }, { title: '要素组成', slotName: 'elements', width: 170 },
  { title: '所属区域', slotName: 'region', width: 95 }, { title: '最新版本', slotName: 'version', width: 85 },
  { title: '冲突处理', slotName: 'conflict', width: 95 }, { title: '质量评估', slotName: 'quality', width: 105 },
  { title: '更新时间', slotName: 'updated', width: 150 }, { title: '操作', slotName: 'actions', width: 180 },
]
</script>
<template>
  <div class="asset-page dataset-assets-page">
    <StorageNotice @error="Message.error" />
    <header class="task-page-heading"><div><div class="task-breadcrumb">资产管理 / 数据集资产</div><h1>数据集资产</h1></div></header>
    <section class="surface asset-catalog">
      <div class="asset-filterbar">
        <a-input v-model="search" allow-clear placeholder="搜索数据集名称" :input-attrs="{ 'aria-label': '搜索数据集名称' }"><template #prefix><IconSearch /></template></a-input>
        <a-select v-model="element" aria-label="资产要素筛选"><a-option value="">全部要素</a-option><a-option v-for="e in elements" :key="e" :value="e">{{ elementNames[e] }}</a-option></a-select>
        <a-select v-model="region" aria-label="资产区域筛选"><a-option value="">全部区域</a-option><a-option v-for="name in regions" :key="name" :value="name">{{ name }}</a-option></a-select>
        <a-button v-if="search || element || region" type="text" @click="clear">清除筛选</a-button><span class="asset-result-count">共 {{ filtered.length }} 个数据集</span>
      </div>
      <a-table class="asset-table" row-key="id" :columns="columns" :data="filtered" :bordered="false" :scroll="{ x: 1200 }" :pagination="{ current: page, pageSize: 8, total: filtered.length, showTotal: true }" @page-change="page = $event">
        <template #name="{ record }"><a-button type="text" class="asset-name" @click="open(record)">{{ record.name }}</a-button><span class="asset-secondary">{{ record.id }}</span></template>
        <template #elements="{ record }"><div class="element-tags"><a-tag v-for="e in Object.keys(record.latest.components)" :key="e" size="small">{{ elementNames[e as Element] }}</a-tag></div></template>
        <template #region="{ record }">{{ record.latest.plan.region }}</template>
        <template #version="{ record }"><strong class="asset-version">V{{ record.latest.number }}</strong></template>
        <template #conflict="{ record }"><StatusBadge :status="record.latest.conflict" /></template>
        <template #quality="{ record }"><StatusBadge :status="record.latest.quality" /></template>
        <template #updated="{ record }"><span class="cell-muted">{{ formatAssetDate(record.latest.createdAt) }}</span></template>
        <template #actions="{ record }"><div class="asset-row-actions"><a-button type="text" size="small" @click="open(record)">查看详情</a-button><a-button type="text" size="small" :disabled="!ready(record, record.latest) || downloading" @click="download(record, record.latest)">下载</a-button></div><span v-if="!ready(record, record.latest)" class="asset-secondary">{{ checking ? '检查文件中' : '文件未就绪' }}</span></template>
        <template #empty><div class="task-no-results">暂无匹配的数据集<a-button v-if="search || element || region" type="text" @click="clear">清除筛选</a-button></div></template>
      </a-table>
    </section>
  </div>
</template>
