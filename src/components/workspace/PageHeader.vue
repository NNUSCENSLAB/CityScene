<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { IconRight } from '@arco-design/web-vue/es/icon'
import { modules } from '../../router/catalog'
defineProps<{ title: string; action?: string }>()
const route = useRoute()
const moduleTitle = computed(() => modules.find((item) => item.id === route.meta.module)?.title ?? '工作区')
</script>

<template>
  <header class="page-header">
    <div class="breadcrumb" aria-label="当前位置"><span>{{ moduleTitle }}</span><IconRight aria-hidden="true" /><span>{{ title }}</span></div>
    <div class="page-heading-row">
      <h1>{{ title }}</h1>
      <div class="page-actions">
        <slot name="actions">
          <a-tooltip v-if="action" content="暂不可用">
            <span><a-button type="primary" disabled>{{ action }}</a-button></span>
          </a-tooltip>
        </slot>
      </div>
    </div>
  </header>
</template>
