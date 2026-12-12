<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { IconPlayArrow, IconCheckCircle, IconArrowLeft } from '@arco-design/web-vue/es/icon'
import { taskDatabase, taskRepository, storageBlocked, savePending } from '../features/tasks/composables/useTasks'
import { requireTask } from '../features/tasks/data/repository'
import { canConfirmRun, archiveTask, assertEditable, clone, completeness, confirmVersion, controlRun, elementNames, elements, exportWorkflow, generationElements, incremental, invalidateDependents, iso, pendingCount, planReady, processingStagesFor, processInteraction, setTargets, startRun, summarize, touchPlan, validatePlan, workingRun } from '../features/tasks/domain/model'
import type { Plan, Run, Task } from '../features/tasks/domain/model'
import StatusBadge from '../features/tasks/components/StatusBadge.vue'
import StorageNotice from '../features/tasks/components/StorageNotice.vue'
import WorkflowCanvas from '../features/tasks/components/WorkflowCanvas.vue'
import NodeDrawer from '../features/tasks/components/NodeDrawer.vue'
import { workflowVisualizationVersion } from '../features/visualization/context'
import { downloadJson } from '../features/tasks/composables/download'
import { confirmAction } from '../features/tasks/composables/confirmAction'
const route = useRoute(); const router = useRouter()
const drawer = ref<InstanceType<typeof NodeDrawer>>()
const stage = ref<HTMLElement>()
const task = computed(() => taskDatabase.value.tasks.find(t => t.id === route.params.taskId))
const view = computed(() => ['plan', 'runs', 'versions'].includes(String(route.query.view)) ? String(route.query.view) : 'plan')
const tabs = [{ id: 'plan', title: '方案配置' }, { id: 'runs', title: '执行记录' }, { id: 'versions', title: '成果与版本' }]
const activeRun = computed(() => task.value ? workingRun(task.value) : undefined)
const selectedRun = computed(() => task.value?.runs.find(r => r.id === route.query.runId) ?? (!route.query.runId ? activeRun.value ?? task.value?.runs.at(-1) : undefined))
const shownRun = computed(() => view.value === 'plan' ? activeRun.value : selectedRun.value)
const visualizationVersion = computed(() => task.value ? workflowVisualizationVersion(task.value, shownRun.value) : undefined)
const nodeDrawerOpen = computed(() => Boolean(selected.value && selected.value !== 'visualization'))
const plan = computed(() => shownRun.value?.snapshot ?? task.value?.plan)
const selected = computed(() => {
  const id = String(route.query.nodeId ?? '')
  return plan.value && ['task', 'scene', 'assemble', ...processingStagesFor(shownRun.value).map(stage => stage.id), 'review', 'visualization', ...generationElements(plan.value)].includes(id) ? id : ''
})
const invalidContext = computed(() => Boolean(route.query.runId && !selectedRun.value) || Boolean(route.query.nodeId && !selected.value))
const locked = computed(() => storageBlocked.value || savePending.value)
const readonly = computed(() => !!task.value?.archived || locked.value || invalidContext.value || Boolean(shownRun.value))
const canConfirm = computed(() => !!task.value && !!shownRun.value && !task.value.archived && !locked.value && shownRun.value.id === activeRun.value?.id && canConfirmRun(shownRun.value) && shownRun.value.disposition === 'open')
const latestVersion = computed(() => task.value?.versions.at(-1))
const baseVersion = computed(() => task.value?.versions.find(v => v.id === plan.value?.baseVersionId))
const baseChoice = ref('')
watch(() => task.value?.id, () => { baseChoice.value = task.value?.versions.at(-1)?.id ?? '' }, { immediate: true })
async function safeToLeave() { return !drawer.value?.dirty || confirmAction('当前配置尚未应用，是否放弃修改？') }
function protectUnload(event: BeforeUnloadEvent) { if (drawer.value?.dirty) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => window.addEventListener('beforeunload', protectUnload))
onUnmounted(() => window.removeEventListener('beforeunload', protectUnload))
onBeforeRouteLeave(() => safeToLeave()); onBeforeRouteUpdate((to, from) => to.fullPath === from.fullPath || safeToLeave())
function navigate(query: Record<string, string | undefined>) { return router.push({ query: { ...route.query, ...query } }) }
function selectNode(id: string) { if (id === 'visualization') { openVisualization(); return }; void navigate({ nodeId: id }) }
function openVisualization() {
  const version=visualizationVersion.value
  if (invalidContext.value) { Message.warning('批次或节点不存在'); return }
  if (!task.value || !version) { Message.warning('当前批次尚未确认成果'); return }
  router.push({path:'/visualization',query:{taskId:task.value.id,datasetId:task.value.datasetId,versionId:version.id}})
}
function mutate(update: (task: Task) => void) { if (!task.value) return; try { taskRepository.transact(db => { const value = requireTask(db, task.value!.id); update(value); value.updatedAt = iso() }); return true } catch (e) { Message.error((e as Error).message); return false } }
async function apply(next: Plan) {
  const old = task.value?.plan; if (!old) return
  if (mutate(t => {
    assertEditable(t); next.positions = clone(t.plan.positions); next.viewport = t.plan.viewport
    if (selected.value === 'task') { /* Metadata does not invalidate generation inputs. */ }
    else if (selected.value === 'scene') { setTargets(next, next.targets); if (next.baseVersionId) for (const e of generationElements(next)) next.configs[e]!.reuse = false }
    else if (elements.includes(selected.value as typeof elements[number])) { const e = selected.value as typeof elements[number]; const reuse = next.configs[e]?.reuse; invalidateDependents(next, e); if (reuse) next.configs[e]!.reuse = true }
    else { touchPlan(next); if (next.baseVersionId) for (const e of generationElements(next)) next.configs[e]!.reuse = false }
    if (!next.taskInfo.name.trim() || next.taskInfo.name.trim().length > 80) throw Error('填写任务名称（最多 80 字）')
    t.name = next.taskInfo.name.trim(); t.description = next.taskInfo.description; t.plan = next; if (selected.value !== 'task') t.draftDirty = true
  })) { await nextTick(); drawer.value?.reset(); Message.success('配置已应用') }
}
function check() { if (mutate(t => { assertEditable(t); validatePlan(t.plan) })) { const issues = task.value!.plan.issues; Message[issues.some(i => i.severity === 'error') ? 'warning' : 'success'](issues.some(i => i.severity === 'error') ? '方案存在待处理问题' : '方案校验通过'); if (issues.length) selectNode(issues[0]!.nodeId) } }
async function start() {
  if (drawer.value?.dirty) { Message.warning('请先应用当前节点配置'); return }
  if (task.value?.plan.issues.some(i => i.severity === 'warning') && !await confirmAction('方案存在警告，是否确认启动？')) return
  let id = ''; if (mutate(t => { id = startRun(t).id })) { navigate({ view: 'runs', runId: id, nodeId: undefined }); Message.success('构建已启动') }
}
async function control(action: 'pause' | 'resume' | 'cancel' | 'retry' | 'discard') {
  const run = shownRun.value; if (!run || run.id !== activeRun.value?.id) return
  if (['cancel', 'discard'].includes(action) && !await confirmAction(action === 'cancel' ? '取消当前批次？已确认版本保持可用。' : '放弃当前批次成果？执行记录将保留。')) return
  mutate(t => { const r = t.runs.find(x => x.id === run.id)!; controlRun(r, action); if (r.disposition === 'discarded') t.currentRunId = undefined })
}
function interaction(id: string, choice: string) { const runId = shownRun.value?.id; if (mutate(t => { const run = t.runs.find(r => r.id === runId); if (!run || run.id !== t.currentRunId) throw Error('交互批次已失效'); processInteraction(run, id, choice) })) Message.success('事项已处理') }
function confirm(note: string) { const runId = shownRun.value?.id; if (mutate(t => { const run = t.runs.find(r => r.id === runId); if (!run) throw Error('批次不存在'); confirmVersion(t, run, note) })) { Message.success('版本已保存'); navigate({ view: 'versions', nodeId: undefined }) } }
function updateVersion() { if (!baseChoice.value) { Message.warning('选择基础版本'); return }; if (mutate(t => incremental(t, baseChoice.value))) navigate({ view: 'plan', runId: undefined, nodeId: 'scene' }) }
function downloadWorkflow() { if (!task.value) return; if (drawer.value?.dirty) { Message.warning('请先应用当前节点配置'); return }; try { downloadJson(`${task.value.name}-workflow.json`, exportWorkflow({ ...task.value, plan: plan.value! })) } catch (e) { Message.warning((e as Error).message) } }
function saveViewport(viewport: { x: number; y: number; zoom: number }) { if (shownRun.value || locked.value || task.value?.archived) return; try { taskRepository.transact(db => { requireTask(db, task.value!.id).plan.viewport = viewport }) } catch { /* StorageNotice reports failures */ } }
async function archive() { if (await confirmAction('归档后任务将变为只读，是否继续？')) mutate(t => archiveTask(t)) }
function openProcessing(stage: 'conflicts' | 'quality') {
  const run = shownRun.value; if (!task.value || !run) return
  const version = task.value.versions.find(item => item.runId === run.id)
  router.push({ path: stage === 'conflicts' ? '/conflicts/detection' : '/quality/start', query: { taskId: task.value.id, datasetId: task.value.datasetId, ...(version ? { versionId: version.id } : { runId: run.id }), nodeId: stage } })
}
function runTitle(run: Run) { return `R${String(run.number).padStart(3, '0')} ${run.type}` }
</script>
<template>
  <div v-if="task && plan" class="task-workflow-page">
    <StorageNotice @error="Message.error" />
    <div class="task-page-heading workflow-heading">
      <div class="workflow-heading-copy">
        <div class="task-breadcrumb">
          <RouterLink to="/build/tasks">任务列表</RouterLink> / {{ task.id }}
        </div>
        <div class="task-title-line">
          <h1>{{ task.name }}</h1>
          <StatusBadge :status="summarize(task)" />
        </div>
        <div class="task-context-meta"><span>数据集 {{ task.datasetId }}</span><span>最新版本 {{ latestVersion ?
          `V${latestVersion.number}` : '—' }}</span><span v-if="baseVersion">基础版本 V{{ baseVersion.number
            }}</span><span v-if="shownRun">{{ runTitle(shownRun) }}</span><span v-if="pendingCount(activeRun)">待处理 {{
              pendingCount(activeRun) }} 项</span></div>
      </div>
      <div class="workflow-actions"><a-button @click="downloadWorkflow">导出工作流</a-button>
        <template v-if="!activeRun && !task.archived && view === 'plan'"><a-button :disabled="locked"
            @click="check"><template #icon>
              <IconCheckCircle />
            </template>校验方案</a-button><a-button type="primary" :disabled="locked || !planReady(task.plan)"
            @click="start"><template #icon>
              <IconPlayArrow />
            </template>启动构建</a-button></template>
        <template v-if="shownRun && shownRun.id === activeRun?.id && !task.archived"><span v-if="shownRun.command"
            class="command-pending">{{ shownRun.command === 'pause' ? '暂停中' : '取消中' }}</span><template v-else><a-button
              v-if="shownRun.status === '已暂停'" :disabled="locked" @click="control('resume')">继续执行</a-button><a-button
              v-if="shownRun.kind !== 'coordination' && ['运行中', '等待交互', '待执行'].includes(shownRun.status)" :disabled="locked"
              @click="control('pause')">暂停</a-button><a-button v-if="shownRun.status === '执行失败'" :disabled="locked"
              type="primary" @click="control('retry')">重试失败节点</a-button><a-button
              v-if="!['执行成功'].includes(shownRun.status)" :disabled="locked"
              @click="control('cancel')">取消批次</a-button><a-button v-if="['执行成功', '执行失败'].includes(shownRun.status)"
              :disabled="locked" @click="control('discard')">放弃批次</a-button><a-button v-if="canConfirm" type="primary"
              @click="selectNode('review')">确认成果</a-button></template></template>
        <a-button v-if="!activeRun && !task.archived" :disabled="locked" @click="archive">归档</a-button>
      </div>
    </div>
    <div v-if="invalidContext" class="task-error" role="alert">所选批次或节点不存在<a-button type="text" size="mini"
        @click="router.replace({ query: { view } })">返回当前任务</a-button></div>
    <section class="surface workflow-workspace">
      <a-tabs class="workflow-tabs" :active-key="view"
        @change="navigate({ view: String($event), nodeId: undefined, runId: undefined })"><a-tab-pane
          v-for="tab in tabs" :key="tab.id" :title="tab.title" /><template #extra><span v-if="task.archived"
            class="readonly-label">已归档 / 只读</span></template></a-tabs>
      <div v-if="view === 'runs'" class="run-toolbar">
        <div class="toolbar-field"><span>执行批次</span><a-select :model-value="selectedRun?.id ?? ''" aria-label="执行批次"
            @change="navigate({ runId: String($event), nodeId: undefined })"><a-option v-if="!task.runs.length"
              value="">暂无执行记录</a-option><a-option v-for="run in [...task.runs].reverse()" :key="run.id"
              :value="run.id">{{
                runTitle(run) }} / {{ run.status }}</a-option></a-select></div>
        <StatusBadge v-if="shownRun" :status="shownRun.status" /><span v-if="shownRun" class="cell-muted">完成 {{
          shownRun.nodes.filter(n => n.status === '成功').length}}/{{ shownRun.nodes.length }} 个节点</span><a-button
          type="text" size="mini" v-if="pendingCount(shownRun)" class="text-action"
          @click="selectNode(shownRun!.interactions.find(i => !i.handledAt)!.nodeId)">处理 {{ pendingCount(shownRun) }}
          项事项</a-button>
      </div>
      <div v-if="view === 'versions'" class="versions-area">
        <div v-if="canConfirm" class="candidate-row">
          <div>
            <StatusBadge status="待确认" /><strong>{{ shownRun && runTitle(shownRun) }}</strong><span>缺失组成 {{ shownRun ?
              completeness(shownRun).length : 0 }} 项</span>
          </div><a-button type="primary" @click="selectNode('review')">检查候选成果</a-button>
        </div>
        <div v-if="task.versions.length" class="version-list">
          <article v-for="version in [...task.versions].reverse()" :key="version.id" class="version-row">
            <div><strong>V{{ version.number }}</strong><span>{{ version.note || '数据集版本' }}</span><span
                class="cell-muted">{{
                  new Date(version.createdAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) }}</span></div>
            <div class="element-tags"><a-tag v-for="e in Object.keys(version.components)" :key="e" size="small">{{
              elementNames[e as keyof typeof elementNames] }}</a-tag></div>
            <div class="version-processing">
              <div class="version-status"><span>冲突处理</span>
                <StatusBadge :status="version.conflict" />
              </div>
              <div class="version-status"><span>质量评估</span>
                <StatusBadge :status="version.quality" />
              </div>
            </div><a-button type="text" size="mini" class="version-actions"
              @click="navigate({ view: 'runs', runId: version.runId, nodeId: 'review' })">查看版本</a-button>
          </article>
        </div>
        <div v-else-if="!canConfirm" class="task-no-results">暂无确认版本</div>
        <div v-if="task.versions.length && !activeRun && !task.archived" class="incremental-toolbar">
          <div class="toolbar-field"><span>基础版本</span><a-select v-model="baseChoice" aria-label="基础版本"><a-option
                value="">请选择</a-option><a-option v-for="version in task.versions" :key="version.id"
                :value="version.id">V{{
                  version.number }}</a-option></a-select></div><a-button :disabled="locked" type="primary"
            @click="updateVersion">创建增量方案</a-button>
        </div>
      </div>
      <div ref="stage" class="workflow-stage"
        :class="{ 'versions-stage': view === 'versions', 'has-node-drawer': nodeDrawerOpen }">
        <div class="workflow-canvas-region" :style="nodeDrawerOpen ? { width: '50%' } : undefined">
          <WorkflowCanvas :key="`${task.id}-${shownRun?.id ?? 'draft'}`" :plan="plan" :run="shownRun"
            :version="task.versions.find(v => v.runId === shownRun?.id)" :visualization-version="visualizationVersion" :readonly="readonly" :selected="selected"
            :layout-key="`${task.id}-${shownRun?.id ?? 'draft'}-${generationElements(plan).join(',')}`"
            @select="selectNode" @viewport="saveViewport" />
        </div>
        <NodeDrawer v-if="nodeDrawerOpen && stage" :container="stage"
          :key="`${task.id}-${shownRun?.id ?? 'draft'}-${selected}`" ref="drawer" :node-id="selected" :plan="plan"
          :run="shownRun" :version="task.versions.find(v => v.runId === shownRun?.id)"
          :readonly="selected === 'review' && canConfirm ? false : readonly" @close="navigate({ nodeId: undefined })"
          @apply="apply" @interaction="interaction" @confirm="confirm" @processing="openProcessing" />
      </div>
    </section>
  </div>
  <div v-else class="task-not-found surface">
    <IconArrowLeft />
    <h1>任务未找到</h1>
    <RouterLink to="/build/tasks">返回任务列表</RouterLink>
  </div>
</template>
