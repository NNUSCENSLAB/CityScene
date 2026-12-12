<script setup lang="ts">
import { ref } from 'vue'
import { IconLayers, IconInfoCircle, IconMenuFold, IconMenuUnfold, IconLeft, IconRight } from '@arco-design/web-vue/es/icon'
import type { PageDefinition } from '../../router/catalog'
import { useMediaQuery } from '../../composables/useMediaQuery'
import EmptyState from './EmptyState.vue'
defineProps<{ page: PageDefinition }>()
const narrow = useMediaQuery('(max-width: 1199px)')
const objectsOpen = ref(false)
const detailsOpen = ref(false)
const objectsCollapsed = ref(false)
const detailsCollapsed = ref(false)
</script>

<template>
  <section class="spatial-workspace surface" aria-label="空间工作台">
    <div class="spatial-toolbar">
      <div class="section-heading"><h2>空间工作区</h2></div>
      <div class="spatial-toggles">
        <a-button size="small" :aria-expanded="narrow ? objectsOpen : !objectsCollapsed"
          @click="narrow ? objectsOpen = true : objectsCollapsed = !objectsCollapsed">
          <template #icon><IconLayers /></template>{{ narrow ? page.sectionTitle : (objectsCollapsed ? '展开对象区' : '收起对象区') }}
        </a-button>
        <a-button size="small" :aria-expanded="narrow ? detailsOpen : !detailsCollapsed"
          @click="narrow ? detailsOpen = true : detailsCollapsed = !detailsCollapsed">
          <template #icon><IconInfoCircle /></template>{{ narrow ? '详情' : (detailsCollapsed ? '展开详情区' : '收起详情区') }}
        </a-button>
      </div>
    </div>
    <div class="spatial-body">
      <aside v-if="!narrow" class="spatial-objects" :class="{ 'panel-collapsed': objectsCollapsed }">
        <div class="spatial-panel-heading"><h3 v-if="!objectsCollapsed">{{ page.sectionTitle }}</h3>
          <a-button type="text" :aria-label="objectsCollapsed ? '展开对象列表' : '收起对象列表'" @click="objectsCollapsed = !objectsCollapsed">
            <template #icon><IconMenuUnfold v-if="objectsCollapsed" /><IconMenuFold v-else /></template>
          </a-button>
        </div>
        <slot v-if="!objectsCollapsed" name="objects"><div class="spatial-list-placeholder"><IconLayers aria-hidden="true" /><p>暂无对象</p></div></slot>
      </aside>
      <div class="spatial-canvas">
        <slot name="canvas"><EmptyState icon="layers" title="暂无空间数据" /></slot>
        <span class="canvas-label">空间视图</span>
      </div>
      <aside v-if="!narrow" class="spatial-details" :class="{ 'panel-collapsed': detailsCollapsed }">
        <div class="spatial-panel-heading"><h3 v-if="!detailsCollapsed">属性与详情</h3>
          <a-button type="text" :aria-label="detailsCollapsed ? '展开属性详情' : '收起属性详情'" @click="detailsCollapsed = !detailsCollapsed">
            <template #icon><IconLeft v-if="detailsCollapsed" /><IconRight v-else /></template>
          </a-button>
        </div>
        <slot v-if="!detailsCollapsed" name="details"><div class="detail-placeholder"><IconInfoCircle aria-hidden="true" /><h4>未选择对象</h4></div></slot>
      </aside>
    </div>
    <div class="spatial-status"><span>未加载数据</span><span>坐标：—</span></div>
    <a-drawer v-model:visible="objectsOpen" :title="page.sectionTitle" placement="left" :width="280" :footer="false" :esc-to-close="true">
      <slot name="objects"><EmptyState compact icon="layers" title="暂无对象" /></slot>
    </a-drawer>
    <a-drawer v-model:visible="detailsOpen" title="属性与详情" :width="300" :footer="false" :esc-to-close="true">
      <slot name="details"><EmptyState compact icon="file" title="未选择对象" /></slot>
    </a-drawer>
  </section>
</template>
