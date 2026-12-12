<script setup lang="ts">
import { ref } from 'vue'
import { IconDown, IconUp } from '@arco-design/web-vue/es/icon'
import type { PageDefinition } from '../../router/catalog'
import AppIcon from '../AppIcon.vue'
import EmptyState from './EmptyState.vue'
defineProps<{ page: PageDefinition; datasetLabel?: string }>()
const auxiliaryOpen = ref(true)
</script>

<template>
  <div class="config-workspace" aria-label="配置工作区">
    <section class="surface configuration-panel">
      <div class="workspace-toolbar"><div class="section-heading"><h2>{{ page.sectionTitle }}</h2></div></div>
      <slot>
        <div class="configuration-sections">
          <div v-for="section in page.sections" :key="section" class="configuration-section">
            <div class="section-symbol"><AppIcon :name="page.icon" /></div>
            <div class="configuration-section-copy"><h3>{{ section }}</h3></div>
            <span class="pending-label">未配置</span>
          </div>
        </div>
      </slot>
    </section>
    <aside class="surface configuration-auxiliary">
      <div class="workspace-toolbar"><h2>数据预览</h2>
        <a-button type="text" :aria-label="auxiliaryOpen ? '收起辅助预览' : '展开辅助预览'" :aria-expanded="auxiliaryOpen" @click="auxiliaryOpen = !auxiliaryOpen">
          <template #icon><IconUp v-if="auxiliaryOpen" /><IconDown v-else /></template>
        </a-button>
      </div>
      <div v-if="auxiliaryOpen" class="configuration-preview">
        <slot name="auxiliary">
          <EmptyState compact icon="eye" title="暂无预览" />
          <div class="preview-context"><span>数据集</span><strong>{{ datasetLabel ?? '未选择' }}</strong></div>
        </slot>
      </div>
    </aside>
  </div>
</template>
