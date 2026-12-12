<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { taskDatabase } from '../composables/useTasks'
import { resolveProcessingContext } from '../domain/versionContext'
import StatusBadge from './StatusBadge.vue'

const route = useRoute(); const router = useRouter()
const context = computed(() => resolveProcessingContext(taskDatabase.value, route.query.taskId, route.query.datasetId, route.query.versionId, route.query.runId))
const requested = computed(() => ['taskId', 'datasetId', 'versionId', 'runId'].some(key => route.query[key] !== undefined))
</script>

<template>
  <section v-if="context" class="version-context surface" aria-label="当前数据集版本">
    <div class="version-context-identity"><span>数据集版本</span><strong>{{ context.plan.taskInfo.name }}</strong><a-tag
        color="arcoblue">{{ context.label }}</a-tag></div>
    <div class="version-processing">
      <div class="version-status"><span>冲突处理</span>
        <StatusBadge :status="context.conflict" />
      </div>
      <div class="version-status"><span>质量评估</span>
        <StatusBadge :status="context.quality" />
      </div>
    </div>
    <a-button size="small" class="version-actions"
      @click="router.push({ name: 'task-workflow', params: { taskId: context.task.id }, query: { view: 'runs', runId: context.run.id, nodeId: route.query.nodeId === 'quality' ? 'quality' : 'conflicts' } })">返回工作流</a-button>
  </section>
  <a-alert v-else-if="requested" type="warning">成果不存在或来源引用不匹配</a-alert>
</template>

<style scoped>
.version-context {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 20px;
  padding: 16px 20px;
  flex-shrink: 0;
}

.version-context-identity {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.version-context-identity>span {
  color: #6b7785;
  font-size: 12px;
}

.version-context-identity strong {
  font-size: 14px;
  font-weight: 600;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
