<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { IconArrowLeft, IconMenuFold, IconMenuUnfold } from '@arco-design/web-vue/es/icon'
import { modules, pages, pathForPage } from '../router/catalog'
import type { PageDefinition } from '../router/catalog'
import AppIcon from '../components/AppIcon.vue'
import { taskDatabase } from '../features/tasks/composables/useTasks'

const props = withDefaults(defineProps<{ collapsed?: boolean; drawer?: boolean }>(), { collapsed: false, drawer: false })
defineEmits<{ toggle: [] }>()
const route = useRoute()
const activeModule = computed(() => modules.find((item) => item.id === route.meta.module))
const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '')
const taskContext = computed(() => Boolean(route.meta.page?.taskScoped && taskId.value))
const currentTask = computed(() => taskDatabase.value.tasks.find(task => task.id === taskId.value))
const menuPages = computed(() => {
  if (!activeModule.value) return []
  return pages.filter((page) => !page.hidden && page.module === activeModule.value?.id && Boolean(page.taskScoped) === taskContext.value)
})
const compact = computed(() => props.collapsed && !props.drawer)
function pageLocation(page: PageDefinition) {
  const path = pathForPage(page, taskId.value)
  return ['conflicts', 'quality'].includes(page.module) ? { path, query: route.query } : path
}
</script>

<template>
  <div class="sidebar-content" :class="{ compact }">
    <div class="sidebar-heading">
      <AppIcon :name="activeModule?.icon ?? 'apps'" />
      <span class="nav-label">{{ activeModule?.title ?? '工作区导航' }}</span>
    </div>
    <template v-if="taskContext">
      <RouterLink to="/build/tasks" class="task-back" aria-label="返回任务列表" :title="compact ? '返回任务列表' : undefined">
        <IconArrowLeft aria-hidden="true" /><span class="nav-label">返回任务列表</span>
      </RouterLink>
      <div class="task-context">
        <AppIcon name="folder" />
        <div class="task-context-copy nav-label">
          <span class="context-caption">当前任务</span>
          <strong :title="currentTask?.name ?? taskId">{{ currentTask?.name ?? '任务未找到' }}</strong>
        </div>
      </div>
    </template>
    <nav class="secondary-navigation" aria-label="二级模块">
      <RouterLink v-for="page in menuPages" :key="page.id" :to="pageLocation(page)" custom
        v-slot="{ href, navigate }">
        <a-tooltip :content="page.title" :disabled="!compact" position="right">
          <a :href="href" class="secondary-link" :class="{ selected: (route.name === page.id || route.meta.page?.menuParent === page.id) }" :aria-label="page.title"
            :aria-current="(route.name === page.id || route.meta.page?.menuParent === page.id) ? 'page' : undefined" @click="navigate">
            <AppIcon :name="page.icon" /><span class="nav-label">{{ page.title }}</span>
          </a>
        </a-tooltip>
      </RouterLink>
      <RouterLink v-if="!activeModule" to="/build/tasks" class="secondary-link" aria-label="返回任务列表">
        <AppIcon name="list" /><span class="nav-label">返回任务列表</span>
      </RouterLink>
    </nav>
    <div v-if="!drawer" class="sidebar-bottom">
      <a-button type="text" size="mini" class="sidebar-toggle" :aria-label="compact ? '展开二级导航' : '收起二级导航'"
        :title="compact ? '展开导航' : undefined" :aria-expanded="!compact" @click="$emit('toggle')">
        <IconMenuUnfold v-if="compact" aria-hidden="true" />
        <IconMenuFold v-else aria-hidden="true" />
        <span class="nav-label">收起导航</span>
      </a-button>
    </div>
  </div>
</template>
