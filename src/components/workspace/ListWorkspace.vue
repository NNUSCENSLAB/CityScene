<script setup lang="ts">
import { computed } from 'vue'
import { IconSearch } from '@arco-design/web-vue/es/icon'
import type { PageDefinition } from '../../router/catalog'
import EmptyState from './EmptyState.vue'
const props = defineProps<{ page: PageDefinition }>()
const columns = computed(() => props.page.sections.map((title, index) => ({ title, dataIndex: `column${index}` })))
</script>

<template>
  <section class="list-workspace surface" aria-label="列表工作区">
    <div class="workspace-toolbar">
      <div class="section-heading"><h2>{{ page.sectionTitle }}</h2></div>
      <slot name="toolbar">
        <div class="list-filters">
          <a-input :placeholder="`搜索${page.sectionTitle}`" disabled :aria-label="`搜索${page.sectionTitle}`">
            <template #prefix><IconSearch /></template>
          </a-input>
          <a-select placeholder="全部状态" disabled aria-label="状态筛选" />
        </div>
      </slot>
    </div>
    <slot>
      <a-table :columns="columns" :data="[]" :pagination="false" :bordered="false" :scroll="{ x: 720 }" class="placeholder-table">
        <template #empty>
          <EmptyState :icon="page.icon" title="暂无数据" />
        </template>
      </a-table>
    </slot>
  </section>
</template>
