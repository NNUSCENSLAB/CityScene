<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { IconPlus, IconSearch, IconArrowRight } from '@arco-design/web-vue/es/icon'
import { taskDatabase, taskRepository, storageBlocked, savePending } from '../features/tasks/composables/useTasks'
import { archiveTask, elementNames, elements, pendingCount, summarize, taskStatuses, workingRun } from '../features/tasks/domain/model'
import type { Element, Task } from '../features/tasks/domain/model'
import { confirmAction } from '../features/tasks/composables/confirmAction'
import NewTaskDialog from '../features/tasks/components/NewTaskDialog.vue'
import StatusBadge from '../features/tasks/components/StatusBadge.vue'
import StorageNotice from '../features/tasks/components/StorageNotice.vue'
const router = useRouter()
const search = ref(''); const status = ref(''); const element = ref(''); const page = ref(1)
const creating = ref(false); const dialog = ref<InstanceType<typeof NewTaskDialog>>()
const locked = computed(() => storageBlocked.value || savePending.value)
const filtered = computed(() => taskDatabase.value.tasks.filter(t => t.name.includes(search.value.trim()) && (!status.value || summarize(t) === status.value) && (!element.value || t.plan.targets.includes(element.value as Element))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
watch([search, status, element], () => { page.value = 1 })
const columns = [
  { title: '任务名称', slotName: 'name', width: 240 }, { title: '目标要素', slotName: 'elements', width: 160 },
  { title: '当前状态', slotName: 'status', width: 110 }, { title: '执行情况', slotName: 'progress', width: 170 },
  { title: '最新版本', slotName: 'version', width: 80 }, { title: '更新时间', slotName: 'updated', width: 130 }, { title: '操作', slotName: 'actions', width: 130 },
]
const formatDate = (value: string) => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
function open(task: Task) {
  const state = summarize(task); const run = workingRun(task)
  const view = state === '待确认' || state === '已完成' ? 'versions' : run ? 'runs' : 'plan'
  const nodeId = state === '待交互' ? run?.interactions.find(i => !i.handledAt)?.nodeId : state === '执行失败' ? run?.nodes.find(n => n.status === '失败')?.id : state === '待配置' ? 'scene' : undefined
  router.push({ path: `/build/tasks/${task.id}/workflow`, query: { view, runId: run?.id, nodeId } })
}
function actionLabel(task: Task) { return ({ 待配置: '继续配置', 待生成: '启动构建', 生成中: '查看执行', 待交互: '处理事项', 已暂停: '继续执行', 执行失败: '查看失败', 待确认: '确认成果', 已完成: '查看版本', 已归档: '查看任务' })[summarize(task)] }
function progress(task: Task) { const run = workingRun(task) ?? task.runs.at(-1); if (!run) return summarize(task) === '待生成' ? '校验通过' : '未启动'; if (run.command) return run.command === 'pause' ? '暂停中' : '取消中'; const pending = pendingCount(run); return `${run.nodes.filter(n => n.status === '成功').length}/${run.nodes.length} 个节点${pending ? `，待处理 ${pending} 项` : ''}` }
function create(task: Task) {
  try { taskRepository.transact(db => db.tasks.unshift(task)); creating.value = false; router.push({ path: `/build/tasks/${task.id}/workflow`, query: { view: 'plan', nodeId: task.plan.checkedRevision ? undefined : 'task' } }) }
  catch (e) { dialog.value?.setError((e as Error).message) }
}
function showCreate() { creating.value = true }
async function archive(task: Task) { if (!await confirmAction(`归档“${task.name}”？归档后任务只读。`)) return; try { taskRepository.transact(db => archiveTask(db.tasks.find(t => t.id === task.id)!)); Message.success('任务已归档') } catch (e) { Message.error((e as Error).message) } }
</script>

<template>
  <div class="task-list-page">
    <StorageNotice @error="Message.error" />
    <div class="task-page-heading">
      <div>
        <div class="task-breadcrumb">一站式数据集构建 / 任务列表</div>
        <h1>任务列表</h1>
      </div><a-button type="primary" :disabled="locked" @click="showCreate"><template #icon>
          <IconPlus />
        </template>新建任务</a-button>
    </div>
    <section class="surface task-table-panel">
      <div class="task-filterbar">
        <a-input v-model="search" placeholder="搜索任务名称" :input-attrs="{ 'aria-label': '搜索任务名称' }" allow-clear><template
            #prefix>
            <IconSearch />
          </template></a-input>
        <a-select v-model="status" aria-label="任务状态"><a-option value="">全部状态</a-option><a-option
            v-for="s in taskStatuses" :key="s">{{ s }}</a-option></a-select>
        <a-select v-model="element" aria-label="目标要素筛选"><a-option value="">全部要素</a-option><a-option
            v-for="e in elements" :key="e" :value="e">{{ elementNames[e] }}</a-option></a-select>
        <a-button type="text" size="mini" v-if="search || status || element" class="text-action"
          @click="search = ''; status = ''; element = ''">清除筛选</a-button><span class="task-result-count">共 {{
            filtered.length }} 项</span>
      </div>
      <a-table class="task-table" row-key="id" :columns="columns" :data="filtered" :bordered="false"
        :scroll="{ x: 1120 }" :pagination="{ current: page, pageSize: 8, total: filtered.length, showTotal: true }"
        @page-change="page = $event">
        <template #name="{ record }"><a-button type="text" size="mini" class="task-name-link" @click="open(record)">{{
          record.name }}</a-button><span class="task-row-id">{{ record.id }}</span></template>
        <template #elements="{ record }">
          <div class="element-tags"><a-tag v-for="e in record.plan.targets" :key="e" size="small">{{ elementNames[e as
              Element] }}</a-tag></div>
        </template>
        <template #status="{ record }">
          <StatusBadge :status="summarize(record)" />
        </template>
        <template #progress="{ record }"><span class="cell-muted">{{ progress(record) }}</span></template>
        <template #version="{ record }"><span class="version-value">{{ record.versions.length ?
          `V${record.versions.at(-1).number}` : '—' }}</span></template>
        <template #updated="{ record }"><span class="cell-muted">{{ formatDate(record.updatedAt) }}</span></template>
        <template #actions="{ record }">
          <div class="row-actions"><a-button type="text" size="mini" class="text-action" @click="open(record)">{{
            actionLabel(record) }}
              <IconArrowRight />
            </a-button><a-button type="text" size="mini" v-if="!record.archived && !workingRun(record)"
              class="text-action muted-action" :disabled="locked" @click="archive(record)">归档</a-button></div>
        </template>
        <template #empty>
          <div class="task-no-results">暂无匹配任务<a-button type="text" size="mini" v-if="search || status || element"
              class="text-action" @click="search = ''; status = ''; element = ''">清除筛选</a-button></div>
        </template>
      </a-table>
    </section>
    <NewTaskDialog ref="dialog" :visible="creating" :locked="locked" @cancel="creating = false" @create="create" />
  </div>
</template>
