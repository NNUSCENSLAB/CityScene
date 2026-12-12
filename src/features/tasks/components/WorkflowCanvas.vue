<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { VueFlow, Handle, Position, useVueFlow } from '@vue-flow/core'
import type { Node, Edge, ViewportTransform } from '@vue-flow/core'
import type { Plan, Run, Version } from '../domain/model'
import { integrated, elementNames, generationDependencies, generationElements, planReady, processingResults, processingStagesFor } from '../domain/model'
import StatusBadge from './StatusBadge.vue'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
const props = defineProps<{ plan: Plan; run?: Run; version?: Version; visualizationVersion?: Version; selected?: string; layoutKey: string; readonly?: boolean }>()
const emit = defineEmits<{ select: [id: string]; viewport: [viewport: ViewportTransform] }>()
const flowId = `workflow-${Math.random().toString(36).slice(2)}`
const { fitView, setCenter, zoomIn, zoomOut, getNodes } = useVueFlow(flowId)
const ready = ref(false)
const host = ref<HTMLElement>()
let observer: ResizeObserver | undefined
let focusRevision = 0
let centerSelected = Boolean(props.selected)
const generated = computed(() => props.run?.kind === 'coordination' ? [] : generationElements(props.plan))
const stages = computed(() => processingStagesFor(props.run))
const specs = computed(() => {
  const status = (id: string) => props.run ? (['task', 'scene'].includes(id) ? '已冻结' : props.run.nodes.find(n => n.id === id)?.status ?? (props.plan.configs[id as keyof typeof props.plan.configs]?.reuse ? '已复用' : '待执行')) : props.plan.issues.some(i => i.nodeId === id && i.severity === 'error') ? '校验失败' : planReady(props.plan) ? '校验通过' : '待校验'
  const generation = generated.value.map(e => ({ id: e, name: `${elementNames[e]}${props.plan.configs[e]?.reuse ? '复用' : '生成'}`, category: props.plan.targets.includes(e) ? '目标生成' : '前置生成', detail: props.plan.configs[e]?.reuse ? '基础版本数据' : generationDependencies(props.plan, e).length ? `输入：${generationDependencies(props.plan, e).map(parent => elementNames[parent]).join('、')}生成结果` : '服务配置与输入', status: status(e) }))
  return [
    { id: 'task', name: '任务信息', category: '任务配置', detail: props.plan.taskInfo.name, status: status('task') },
    { id: 'scene', name: '场景信息', category: '场景配置', detail: `${props.plan.region || '待设置区域'} / ${props.plan.targets.length} 类要素`, status: status('scene') },
    ...generation,
    { id: 'assemble', name: props.run?.kind === 'coordination' ? '基础版本' : props.run?.nodes.find(n => n.id === 'assemble')?.name ?? '成果集成', category: '成果处理', detail: '汇集目标组成', status: props.run?.kind === 'coordination' ? '已复用' : status('assemble') },
    ...stages.value.map(stage => ({ ...stage, category: props.run?.nodes.some(n => n.id === stage.id) ? '成果处理' : '人工处理', status: props.run?.nodes.some(n => n.id === stage.id) ? status(stage.id) : !props.run || !integrated(props.run) ? '等待上游' : stage.id === 'conflicts' ? processingResults(props.run, props.version).conflict : !props.version&&props.run?.qualityEvaluationId?'评估中':processingResults(props.run, props.version).quality })),
    { id: 'visualization', name: '数据集可视化', category: '成果查看', detail: props.visualizationVersion ? `V${props.visualizationVersion.number} 数据集` : '等待成果确认', status: props.visualizationVersion ? '可查看' : '未就绪' },
    { id: 'review', name: '成果确认', category: '成果处理', detail: '数据集与处理报告', status: props.run?.versionId ? '已完成' : props.run?.status === '执行成功' ? '待确认' : '待执行' },
  ]
})
const layout = computed(() => {
  const result: Record<string, { x: number; y: number }> = { task: { x: 20, y: 100 }, scene: { x: 300, y: 100 } }
  const levels: Record<string, number> = {}; const used: Record<number, number> = {}
  const levelOf = (e: keyof typeof levels): number => {
    if (levels[e] !== undefined) return levels[e]!
    const parents = generationDependencies(props.plan, e as typeof props.plan.targets[number])
    return levels[e] = parents.length ? Math.max(...parents.map(parent => levelOf(parent))) + 1 : 1
  }
  for (const e of generated.value) levelOf(e)
  const max = Math.max(1, ...Object.values(levels))
  for (const e of generated.value) { const level = levels[e]!; const index = used[level] ?? 0; result[e] = { x: (level + 1) * 280 + 20, y: 30 + index * 170 }; used[level] = index + 1 }
  result.assemble = { x: (max + 2) * 280 + 20, y: 100 }
  stages.value.forEach((stage, i) => { result[stage.id] = { x: (max + 3 + i) * 280 + 20, y: 100 } })
  result.review = { x: (max + 3 + stages.value.length) * 280 + 20, y: 100 }
  result.visualization = { x: result.review.x + 280, y: 100 }
  return result
})
const nodes = computed<Node[]>(() => specs.value.map(spec => ({ id: spec.id, type: 'business', position: layout.value[spec.id]!, selected: props.selected === spec.id, data: spec, draggable: false })))
const edges = computed<Edge[]>(() => {
  const links: [string, string, boolean][] = props.run?.kind === 'coordination' ? [['task', 'scene', true], ['scene', 'assemble', true]] : [['task', 'scene', true]]
  for (const e of generated.value) {
    const parents = generationDependencies(props.plan, e)
    if (parents.length) for (const parent of parents) links.push([parent, e, false])
    else links.push(['scene', e, true])
    if (props.plan.targets.includes(e)) links.push([e, 'assemble', false])
  }
  const chain = ['assemble', ...stages.value.map(stage => stage.id), 'review']
  for (let i = 1; i < chain.length; i++) links.push([chain[i - 1]!, chain[i]!, false])
  links.push(['review', 'visualization', true])
  return links.map(([source, target, config]) => ({ id: `${source}-${target}`, source, target, type: 'smoothstep', style: { stroke: config ? '#c9d1dd' : '#8c9fb9', strokeWidth: 1.5, strokeDasharray: config ? '4 4' : undefined }, animated: false }))
})
async function fit(release = true) { if (release) { centerSelected = false; focusRevision++ }; await nextTick(); await fitView({ padding: 0.15, duration: 0, maxZoom: 0.9 }) }
async function focus(id?: string) { if (!id || !ready.value || !centerSelected) return; const revision = focusRevision; await nextTick(); await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); if (revision !== focusRevision || id !== props.selected || !centerSelected) return; const node = getNodes.value.find(n => n.id === id); const rect = host.value?.getBoundingClientRect(); const zoom = rect ? Math.max(0.25, Math.min(0.85, (rect.height - 20) / 124, (rect.width - 20) / 224)) : 0.85; if (node) await setCenter(node.position.x + 112, node.position.y + 62, { zoom, duration: 0 }) }
watch(() => props.selected, id => { centerSelected = Boolean(id); focusRevision++; focus(id) })
watch(() => props.layoutKey, () => { fit(false) })
function onReady() { ready.value = true; const revision = focusRevision; fit(false).then(() => { if (revision === focusRevision) focus(props.selected) }) }
onMounted(() => { observer = new ResizeObserver(() => { if (props.selected) focus(props.selected) }); if (host.value) observer.observe(host.value) })
onUnmounted(() => observer?.disconnect())
</script>
<template>
  <div ref="host" class="workflow-canvas" aria-label="任务工作流">
    <VueFlow :id="flowId" :nodes="nodes" :edges="edges" :nodes-draggable="false" :nodes-connectable="false" :edges-updatable="false" :delete-key-code="null" :min-zoom="0.1" :max-zoom="1.5" :default-viewport="plan.viewport" fit-view-on-init @nodes-initialized="onReady" @node-click="emit('select', $event.node.id)" @move-end="emit('viewport', $event.flowTransform)">
      <template #node-business="{ data, selected: active }">
        <div class="business-node" role="button" tabindex="0" :aria-label="`打开${data.name}`" :data-status="data.status" :class="{ 'node-selected': active, 'node-view-link': data.id === 'visualization', 'node-failed': data.status === '失败' || data.status === '校验失败' }" @keydown.enter.stop.prevent="emit('select', data.id)" @keydown.space.stop.prevent="emit('select', data.id)">
          <Handle type="target" :position="Position.Left" /><div class="node-type">{{ data.category }}</div><strong>{{ data.name }}</strong><span class="node-detail">{{ data.detail }}</span><StatusBadge :status="data.status" /><Handle v-if="data.id !== 'visualization'" type="source" :position="Position.Right" />
        </div>
      </template>
    </VueFlow>
    <div class="canvas-controls"><a-button type="text" size="mini" aria-label="放大画布" @click="zoomIn()">+</a-button><a-button type="text" size="mini" aria-label="缩小画布" @click="zoomOut()">−</a-button><a-button type="text" size="mini" aria-label="适应全部节点" @click="fit()">适应</a-button></div>
    <span class="canvas-legend">实线：执行依赖　虚线：配置关联 / 查看入口</span>
  </div>
</template>
