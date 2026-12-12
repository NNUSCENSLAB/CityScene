<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { IconArrowLeft, IconDownload, IconRefresh, IconCheckCircle, IconInfoCircle } from '@arco-design/web-vue/es/icon'
import { taskDatabase, taskRepository, storageBlocked, savePending } from '../features/tasks/composables/useTasks'
import { clone, elementNames, elements, processingResults, summarize } from '../features/tasks/domain/model'
import type { Element } from '../features/tasks/domain/model'
import type { Assessment, Metric, Source } from '../features/quality/types'
import { cancelAssessment, context, retryAssessment, sourceProblem, sourceState, startAssessment } from '../features/quality/domain'
import { formatScore, scoreMetric, summarizeQuality } from '../features/quality/catalog'
import StatusBadge from '../features/tasks/components/StatusBadge.vue'
import StorageNotice from '../features/tasks/components/StorageNotice.vue'
import { confirmAction } from '../features/tasks/composables/confirmAction'
import '../styles/quality.css'
const route=useRoute(),router=useRouter(),db=taskDatabase
const dateRange=ref<string[]>([])
const exporting=ref(false)
const history=computed(()=>route.path.startsWith('/quality/history'))
const assessment=computed(()=>db.value.quality?.evaluations.find(a=>a.id===route.params.assessmentId))
const locked=computed(()=>storageBlocked.value||savePending.value)
const search=ref(''),elementFilter=ref(''),statusFilter=ref(''),selected=ref(''),layer=ref('语义层次'),metricResult=ref(''),metricId=ref(''),rulesOpen=ref(false)
watch(()=>route.fullPath,()=>{search.value='';elementFilter.value='';statusFilter.value='';dateRange.value=[];metricResult.value='';metricId.value='';layer.value='语义层次'})
function querySource():Source|undefined { const q=route.query;if(!['taskId','datasetId','versionId','runId'].some(k=>q[k]!==undefined))return;return {taskId:String(q.taskId??''),datasetId:String(q.datasetId??''),...(q.versionId!==undefined?{versionId:String(q.versionId)}:{}),...(q.runId!==undefined?{runId:String(q.runId)}:{})} }
const boundSource=computed(querySource)
const boundProblem=computed(()=>{if(!boundSource.value)return '';try{const c=context(db.value,boundSource.value);return c.task.archived?'任务已归档':''}catch(e){return (e as Error).message}})
const allTargets=computed(()=>db.value.tasks.flatMap(task=>{
 const sources:Source[]=task.versions.map(v=>({taskId:task.id,datasetId:task.datasetId,versionId:v.id}))
 if(task.currentRunId)sources.push({taskId:task.id,datasetId:task.datasetId,runId:task.currentRunId})
 if(!sources.length)sources.push({taskId:task.id,datasetId:task.datasetId})
 return sources.map(source=>{let reason='',label='无正式版本';const version=task.versions.find(v=>v.id===source.versionId),run=task.runs.find(r=>r.id===source.runId);try{label=context(db.value,source).label}catch(e){reason=(e as Error).message}
 if(task.archived)reason='任务已归档'
 const plan=version?.plan??run?.snapshot??task.plan
 return {id:source.versionId??source.runId??task.id,source,name:task.name,label,region:plan.region||'—',targets:plan.targets,quality:processingResults(run,version).quality,taskStatus:summarize(task),reason:reason==='评估来源无效'?'尚无完整成果':reason}
 })
}))
const targets=computed(()=>allTargets.value.filter(t=>(!search.value||`${t.name} ${t.region}`.includes(search.value))&&(!elementFilter.value||t.targets.includes(elementFilter.value as Element))&&(!statusFilter.value||t.quality===statusFilter.value)))
const chosen=computed(()=>boundSource.value?targets.value.find(t=>t.id===(boundSource.value!.versionId??boundSource.value!.runId)&&t.source.taskId===boundSource.value!.taskId&&t.source.datasetId===boundSource.value!.datasetId):targets.value.find(t=>t.id===selected.value))
const records=computed(()=>(db.value.quality?.evaluations??[]).filter(a=>(!search.value||`${a.name} ${a.id}`.includes(search.value))&&(!elementFilter.value||a.plan.targets.includes(elementFilter.value as Element))&&(!statusFilter.value||a.status===statusFilter.value||a.summary?.conclusion===statusFilter.value)&&(!dateRange.value?.length||(a.createdAt.slice(0,10)>=dateRange.value[0]!&&a.createdAt.slice(0,10)<=dateRange.value[1]!))))
const sum=computed(()=>assessment.value?assessment.value.summary??summarizeQuality(assessment.value.metrics,assessment.value.profile):undefined)
const metrics=computed(()=>assessment.value?.metrics.filter(m=>m.layer===layer.value&&(!elementFilter.value||m.elements.includes(elementFilter.value as Element))&&(!metricResult.value||metricStatus(m)===metricResult.value))??[])
const selectedMetric=computed(()=>assessment.value?.metrics.find(m=>m.id===metricId.value))
const isComplete=computed(()=>assessment.value?.status==='已完成')
const unavailable=computed(()=>assessment.value?sourceProblem(db.value,assessment.value):'')
const targetColumns=[{title:'选择',slotName:'select',width:54},{title:'任务 / 数据集',slotName:'task',width:235},{title:'版本',dataIndex:'label',width:140},{title:'目标要素',slotName:'elements'},{title:'质量状态',slotName:'quality',width:124},{title:'可用状态',slotName:'availability',width:185}]
const historyColumns=[{title:'评估任务',slotName:'name',width:220},{title:'来源',dataIndex:'label',width:130},{title:'综合分',slotName:'score',width:92},{title:'评估结论',slotName:'conclusion',width:130},{title:'执行状态',slotName:'state',width:110},{title:'评估时间',slotName:'time',width:165},{title:'操作',slotName:'actions',width:85}]
const metricColumns=[{title:'指标名称',slotName:'metric',width:205},{title:'涉及要素',slotName:'elements',width:130},{title:'指标值',slotName:'value',width:90},{title:'得分',slotName:'score',width:110},{title:'通过阈值',slotName:'threshold',width:85},{title:'问题数',slotName:'problems',width:75},{title:'状态',slotName:'state',width:110},{title:'操作',slotName:'actions',width:65}]
function date(value?:string){return value?new Date(value).toLocaleString('zh-CN',{hour12:false}):'—'}
function metricStatus(m:Metric){const score=scoreMetric(m);return score===undefined?m.state:score>=m.threshold?'通过':'未通过'}
function tone(value?:number){return value===undefined?'var(--subtle)':value>=80?'var(--quality-good)':'var(--quality-bad)'}
function transaction(action:()=>void){try{action()}catch(e){Message.error((e as Error).message)}}
function start(source=chosen.value?.source){if(!source)return;transaction(()=>{const id=taskRepository.transact(data=>startAssessment(data,source).id);router.push(`/quality/start/${id}`)})}
function reopen(a:Assessment){router.push(`/quality/${history.value?'history':'start'}/${a.id}`)}
async function cancel(){const a=assessment.value;if(a&&await confirmAction('取消本次质量评估？已保存的有效报告保持不变。'))transaction(()=>taskRepository.transact(data=>cancelAssessment(data,a.id)))}
function retry(){const a=assessment.value;if(a)transaction(()=>taskRepository.transact(data=>retryAssessment(data,a.id)))}
async function download(){const a=assessment.value;if(!a||exporting.value)return;exporting.value=true;try{const snapshot=clone(a);const {downloadQualityReport}=await import('../features/quality/pdf');await downloadQualityReport(snapshot)}catch(e){Message.error((e as Error).message)}finally{exporting.value=false}}
function returnWorkflow(){const a=assessment.value;if(!a)return;const task=db.value.tasks.find(t=>t.id===a.source.taskId),runId=a.source.runId??task?.versions.find(v=>v.id===a.source.versionId)?.runId;router.push({path:`/build/tasks/${a.source.taskId}/workflow`,query:{view:'runs',runId,nodeId:'quality'}})}
function clearSource(){selected.value='';router.replace('/quality/start')}
</script>
<template>
<div class="quality-page">
 <StorageNotice @error="Message.error"/>
 <template v-if="!route.params.assessmentId">
  <div class="task-page-heading"><div><h1>{{history?'评估记录':'多维质量评估'}}</h1><div class="quality-heading-meta">{{history?`共 ${records.length} 条记录`:`可用目标 ${allTargets.filter(t=>!t.reason).length} 项`}}</div></div><a-button v-if="history" type="primary" @click="router.push('/quality/start')">新建评估</a-button></div>
  <a-alert v-if="boundProblem" type="error" class="quality-alert">{{boundProblem}}<template #action><a-button @click="clearSource">返回目标列表</a-button></template></a-alert>
  <section class="surface quality-catalog">
   <div class="quality-toolbar"><a-input-search v-model="search" allow-clear :placeholder="history?'搜索评估任务':'搜索任务或区域'" :input-attrs="{'aria-label':'搜索任务'}"/><a-select v-model="elementFilter" allow-clear placeholder="全部要素" aria-label="要素筛选"><a-option v-for="e in elements" :key="e" :value="e">{{elementNames[e]}}</a-option></a-select><a-select v-model="statusFilter" allow-clear placeholder="全部状态" aria-label="状态筛选"><a-option v-for="s in history?['评估中','已完成','评估失败','已取消','来源失效','评估通过','评估未通过','评估不完整','局部评估']:['未评估','评估通过','评估未通过']" :key="s" :value="s">{{s}}</a-option></a-select><a-range-picker v-if="history" v-model="dateRange" aria-label="评估日期范围" allow-clear/><a-button v-if="!history" type="primary" :disabled="locked||!chosen||!!chosen.reason||!!boundProblem" @click="start()">质量评估</a-button><a-button v-if="boundSource&&!boundProblem" @click="clearSource">取消来源绑定</a-button></div>
   <a-table v-if="!history" :data="targets" :columns="targetColumns" row-key="id" :pagination="{pageSize:8,showTotal:true}" :bordered="false">
    <template #select="{record}"><a-radio :model-value="boundSource?chosen?.id: selected" :value="record.id" :disabled="!!record.reason||!!boundSource" :aria-label="`选择 ${record.name} ${record.label}`" @change="selected=record.id"/></template>
    <template #task="{record}"><strong class="quality-task-name">{{record.name}}</strong><span class="quality-secondary">{{record.region}} / {{record.taskStatus}}</span></template>
    <template #elements="{record}"><div class="element-tags"><a-tag v-for="e in record.targets" :key="e" size="small">{{elementNames[e as Element]}}</a-tag></div></template>
    <template #quality="{record}"><StatusBadge :status="record.quality"/></template><template #availability="{record}"><span :class="record.reason?'quality-unavailable':'quality-available'">{{record.reason||'可评估'}}</span></template>
   </a-table>
   <a-table v-else :data="records" :columns="historyColumns" row-key="id" :pagination="{pageSize:8,showTotal:true}" :bordered="false">
    <template #name="{record}"><a-button type="text" class="quality-record-name" @click="reopen(record)">{{record.name}}</a-button><span class="quality-secondary">{{record.profile.name}}</span></template><template #score="{record}"><strong class="quality-table-score">{{formatScore(record.summary?.score)}}</strong><span v-if="record.summary?.coverage<1" class="quality-secondary">部分得分</span></template><template #conclusion="{record}"><StatusBadge v-if="record.summary" :status="record.summary.conclusion"/><span v-else>—</span></template><template #state="{record}"><StatusBadge :status="record.status"/></template><template #time="{record}">{{date(record.createdAt)}}</template><template #actions="{record}"><a-button type="text" @click="reopen(record)">查看详情</a-button></template>
   </a-table>
  </section>
 </template>
 <template v-else-if="assessment&&sum">
  <div class="task-page-heading quality-panel-heading"><div><div class="task-breadcrumb">{{history?'评估记录':'多维质量评估'}} / {{assessment.id}}</div><h1>质量评估面板</h1><div class="quality-panel-meta"><strong>{{assessment.name}}</strong><a-tag>{{assessment.label}}</a-tag><span>{{assessment.plan.region}}</span><StatusBadge :status="assessment.status"/></div></div><div class="quality-actions"><a-button @click="router.push(history?'/quality/history':'/quality/start')"><template #icon><IconArrowLeft/></template>返回列表</a-button><a-button @click="returnWorkflow">返回工作流</a-button><a-button v-if="assessment.status==='评估中'" :disabled="locked" @click="cancel">取消评估</a-button><a-button v-else-if="assessment.status==='评估失败'" type="primary" :disabled="locked||!!unavailable" @click="retry">重试剩余指标</a-button><a-button v-else :disabled="locked||!!unavailable" @click="start(assessment.source)"><template #icon><IconRefresh/></template>重新评估</a-button><a-button type="primary" :loading="exporting" :disabled="!isComplete" @click="download"><template #icon><IconDownload/></template>下载结果</a-button></div></div>
  <a-alert v-if="assessment.error" :type="assessment.status==='来源失效'?'warning':'error'" class="quality-alert">{{assessment.error}}</a-alert>
  <section class="surface quality-scoreboard">
   <div class="quality-overall"><div class="quality-score-label">{{sum.coverage<1?'综合评分 / 部分得分':'综合评分'}}</div><div class="quality-main-number" :style="{color:tone(sum.score)}">{{formatScore(sum.score)}}<small v-if="sum.score!==undefined">/ 100</small></div><StatusBadge :status="isComplete?sum.conclusion:assessment.status"/></div>
   <div v-for="item in [{name:'语义层次',value:sum.semantic,weight:assessment.profile.semanticWeight},{name:'关系层次',value:sum.relation,weight:assessment.profile.relationWeight}]" :key="item.name" class="quality-layer-score"><div class="quality-score-label">{{item.name}}<span>权重 {{item.weight*100}}%</span></div><strong>{{formatScore(item.value)}}</strong><a-progress :percent="(item.value??0)/100" :show-text="false" :color="tone(item.value)"/><span class="quality-secondary">{{item.name==='语义层次'?'要素自身属性':'要素间关系'}}</span></div>
   <div class="quality-coverage"><div class="quality-score-label">指标覆盖率</div><strong>{{Math.round(sum.coverage*100)}}<small>%</small></strong><span>完成 {{sum.completed}} / {{sum.applicable}}</span><span class="quality-secondary">不适用 {{sum.excluded}} 项 / 阻塞项失败 {{sum.blockingFailures}} 项</span><a-progress v-if="assessment.status==='评估中'" :percent="sum.coverage" :show-text="false" status="normal"/></div>
  </section>
  <div class="quality-evidence"><span><IconInfoCircle/>数据依据：{{assessment.dataOrigin}}</span><a-button type="text" size="small" @click="rulesOpen=true">{{assessment.profile.name}} / 评分规则</a-button><span>{{sourceState(db,assessment)}}</span></div>
  <section class="surface quality-metric-panel">
   <div class="quality-metric-toolbar"><a-tabs v-model:active-key="layer"><a-tab-pane key="语义层次" title="语义层次"/><a-tab-pane key="关系层次" title="关系层次"/></a-tabs><div><a-select v-model="elementFilter" allow-clear placeholder="全部要素" aria-label="指标要素筛选"><a-option v-for="e in assessment.plan.targets" :key="e" :value="e">{{elementNames[e]}}</a-option></a-select><a-select v-model="metricResult" allow-clear placeholder="全部指标状态" aria-label="指标状态筛选"><a-option v-for="s in ['通过','未通过','待评估','缺少输入','样本不足','不适用','执行失败']" :key="s" :value="s">{{s}}</a-option></a-select></div></div>
   <a-table class="quality-metrics" :data="metrics" :columns="metricColumns" row-key="id" :pagination="{pageSize:8,showTotal:true}" :bordered="false">
    <template #metric="{record}"><strong>{{record.name}}</strong><span class="quality-secondary">{{record.domain}} / {{record.category}}</span></template><template #elements="{record}">{{record.elements.map((e:Element)=>elementNames[e]).join('、')}}</template><template #value="{record}"><span class="quality-numeric">{{record.score===undefined?'—':record.score.toFixed(2)+'%'}}</span></template><template #score="{record}"><strong class="quality-table-score" :style="{color:tone(record.score)}">{{formatScore(record.score)}}</strong><a-progress v-if="record.score!==undefined" :percent="record.score/100" :show-text="false" :color="tone(record.score)" size="small"/></template><template #threshold="{record}">≥ {{record.threshold}}<span v-if="record.blocking" class="quality-secondary">阻塞项</span></template><template #problems="{record}">{{record.total===undefined?'—':record.total-record.passed}}</template><template #state="{record}"><StatusBadge :status="metricStatus(record)"/></template><template #actions="{record}"><a-button type="text" size="small" @click="metricId=record.id">明细</a-button></template>
   </a-table>
  </section>
  <div class="quality-footer-meta"><span>评估时间 {{date(assessment.createdAt)}}</span><span>完成时间 {{date(assessment.completedAt)}}</span><span>方案 {{assessment.profile.id}}</span></div>
  <a-drawer :visible="!!selectedMetric" :width="560" title="指标明细" :footer="false" @cancel="metricId=''">
   <template v-if="selectedMetric"><div class="quality-detail-title"><h2>{{selectedMetric.name}}</h2><StatusBadge :status="metricStatus(selectedMetric)"/></div><a-descriptions :column="1" bordered><a-descriptions-item label="所属层次">{{selectedMetric.layer}} / {{selectedMetric.category}}</a-descriptions-item><a-descriptions-item label="涉及字段">{{selectedMetric.fields}}</a-descriptions-item><a-descriptions-item label="业务判据">{{selectedMetric.criterion}}</a-descriptions-item><a-descriptions-item label="评分公式">{{selectedMetric.method}}</a-descriptions-item><a-descriptions-item label="合规 / 应检样本">{{selectedMetric.passed??'—'}} / {{selectedMetric.total??'—'}}</a-descriptions-item><a-descriptions-item label="原始指标值">{{selectedMetric.score??'—'}} {{selectedMetric.unit}}</a-descriptions-item><a-descriptions-item label="得分 / 通过阈值">{{formatScore(selectedMetric.score)}} / ≥ {{selectedMetric.threshold}}</a-descriptions-item><a-descriptions-item label="数据依据">{{selectedMetric.origin}}</a-descriptions-item><a-descriptions-item label="适用条件">{{selectedMetric.requiredInputs.map(g=>g.map(k=>k==='roads'?'道路':elementNames[k as Element]).join(' / ')).join(' + ')}}</a-descriptions-item><a-descriptions-item label="执行次数">{{selectedMetric.attempts}}</a-descriptions-item></a-descriptions><a-alert v-if="selectedMetric.reason" class="quality-alert">{{selectedMetric.reason}}</a-alert><h3 class="quality-problem-title">问题明细</h3><a-table :data="selectedMetric.problems" :columns="[{title:'统计对象',dataIndex:'object',width:130},{title:'问题',dataIndex:'description'}]" :pagination="false" size="small"/></template>
  </a-drawer>
  <a-modal v-model:visible="rulesOpen" title="评分规则" :footer="false" :width="640"><div class="quality-rules"><a-descriptions :column="1" bordered><a-descriptions-item label="方案">{{assessment.profile.name}}</a-descriptions-item><a-descriptions-item label="指标评分">通过样本数 / 应检样本数 × 100</a-descriptions-item><a-descriptions-item label="语义层权重">目标要素等权；要素内指标等权</a-descriptions-item><a-descriptions-item label="关系层权重">适用指标等权</a-descriptions-item><a-descriptions-item label="综合评分">语义层次 × 50% + 关系层次 × 50%</a-descriptions-item><a-descriptions-item label="通过条件">综合分及各层 ≥ 80；覆盖率 100%；阻塞项通过</a-descriptions-item><a-descriptions-item label="阻塞项">属性类型规范率、空间或轨迹有效率，阈值 100</a-descriptions-item><a-descriptions-item label="单层 / 缺测">局部评估 / 评估不完整；不发布综合通过结论</a-descriptions-item><a-descriptions-item label="方案依据">本项目模拟约定</a-descriptions-item></a-descriptions></div></a-modal>
 </template>
 <section v-else class="surface quality-not-found"><IconCheckCircle/><h1>评估记录不存在</h1><a-button @click="router.push('/quality/history')">返回评估记录</a-button></section>
</div>
</template>
