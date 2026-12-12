<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '../components/workspace/PageHeader.vue'
import ListWorkspace from '../components/workspace/ListWorkspace.vue'
import ConfigWorkspace from '../components/workspace/ConfigWorkspace.vue'
import SpatialWorkspace from '../components/workspace/SpatialWorkspace.vue'
import VersionContextPanel from '../features/tasks/components/VersionContextPanel.vue'
import { taskDatabase } from '../features/tasks/composables/useTasks'
import { resolveProcessingContext } from '../features/tasks/domain/versionContext'

const route = useRoute()
const page = computed(() => route.meta.page)
const processing = computed(() => page.value?.module === 'conflicts' || page.value?.module === 'quality')
const context = computed(() => processing.value ? resolveProcessingContext(taskDatabase.value, route.query.taskId, route.query.datasetId, route.query.versionId, route.query.runId) : undefined)
</script>

<template>
  <div v-if="page" :key="page.id" class="workspace-page" :class="`workspace-page-${page.layout}`" :data-page="page.id">
    <PageHeader :title="page.title" :action="page.action" />
    <VersionContextPanel v-if="processing" />
    <ListWorkspace v-if="page.layout === 'list'" :page="page" />
    <ConfigWorkspace v-else-if="page.layout === 'config'" :page="page"
      :dataset-label="context ? `${context.plan.taskInfo.name} ${context.label}` : undefined" />
    <SpatialWorkspace v-else :page="page" />
  </div>
</template>
