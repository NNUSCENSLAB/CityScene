<script setup lang="ts">
import { ref, watch } from 'vue'
import { Modal } from '@arco-design/web-vue'
import { IconUpload } from '@arco-design/web-vue/es/icon'
import { clone, createTask, elementNames, generationElements, importWorkflow, workflowTemplate } from '../domain/model'
import type { Element, Task } from '../domain/model'
import { downloadJson } from '../composables/download'
import ElementSelector from './ElementSelector.vue'
const props = defineProps<{ visible: boolean; locked: boolean }>()
const emit = defineEmits<{ cancel: []; create: [task: Task] }>()
const mode = ref('manual'); const name = ref(''); const description = ref(''); const targets = ref<Element[]>([])
const error = ref(''); const imported = ref<Task>(); const filename = ref(''); const reading = ref(false)
let revision = 0
watch(() => props.visible, () => { revision++; mode.value = 'manual'; name.value = ''; description.value = ''; targets.value = []; imported.value = undefined; filename.value = ''; error.value = ''; reading.value = false })
watch(mode, () => { error.value = '' })
async function readWorkflow(file: File) {
  const current = ++revision; reading.value = true; error.value = ''; imported.value = undefined; filename.value = ''
  try { if (file.size > 5 * 1048576) throw new Error('工作流文件不能超过 5 MiB'); const task = importWorkflow(await file.text()); if (current === revision) { imported.value = task; filename.value = file.name } }
  catch (e) { if (current === revision) error.value = (e as Error).message }
  finally { if (current === revision) reading.value = false }
  return false
}
function create() {
  if (props.locked || reading.value) return
  try {
    const task = mode.value === 'import' ? imported.value : createTask(name.value, targets.value)
    if (!task) throw new Error('选择有效的工作流配置文件')
    if (mode.value === 'manual') { task.description = description.value; task.plan.taskInfo.description = description.value }
    emit('create', clone(task))
  } catch (e) { error.value = (e as Error).message }
}
defineExpose({ setError: (value: string) => { error.value = value } })
</script>
<template>
  <Modal :visible="visible" title="新建任务" :width="680" :footer="false" @cancel="emit('cancel')">
    <a-radio-group v-model="mode" type="button" class="creation-mode" aria-label="创建方式"><a-radio
        value="manual">手动配置</a-radio><a-radio value="import">导入工作流</a-radio></a-radio-group>
    <a-alert v-if="error" type="error" class="creation-error">{{ error }}</a-alert>
    <a-form v-if="mode === 'manual'" :model="{ name, targets, description }" layout="vertical" class="task-form"
      @submit-success="create">
      <a-form-item field="name" label="任务名称" :rules="[{ required: true, message: '填写任务名称' }]"
        :validate-trigger="['blur']"><a-input v-model="name" :input-attrs="{ 'aria-label': '任务名称' }"
          :max-length="80" /></a-form-item>
      <a-form-item field="description" label="任务描述"><a-textarea v-model="description"
          :textarea-attrs="{ 'aria-label': '任务描述' }" :max-length="1000"
          :auto-size="{ minRows: 2, maxRows: 3 }" /></a-form-item>
      <a-form-item field="targets" label="目标要素"
        :rules="[{ type: 'array', required: true, minLength: 1, message: '至少选择一个目标要素' }]">
        <ElementSelector v-model="targets" />
      </a-form-item>
      <div class="task-form-actions"><a-button @click="emit('cancel')">取消</a-button><a-button type="primary"
          html-type="submit" :disabled="locked">创建任务</a-button></div>
    </a-form>
    <div v-else class="workflow-import">
      <div class="workflow-import-heading"><span>工作流配置</span><a-button type="text" size="small"
          @click="downloadJson('cityscene-workflow-v2.json', workflowTemplate())">下载示例配置</a-button></div>
      <a-upload draggable accept=".json,application/json" :show-file-list="false" :on-before-upload="readWorkflow"
        :disabled="locked || reading"><template #upload-button>
          <div class="workflow-upload-content">
            <IconUpload /><strong>{{ reading ? '正在校验' : filename || '选择工作流 JSON' }}</strong><span>JSON · 最大 5 MiB</span>
          </div>
        </template></a-upload>
      <div v-if="imported" class="import-summary">
        <div><span>任务名称</span><strong>{{ imported.name }}</strong><a-tag color="green" size="small">校验通过</a-tag></div>
        <div><span>目标区域</span><strong>{{ imported.plan.region }}</strong></div>
        <div><span>目标要素</span>
          <div class="element-tags"><a-tag v-for="e in imported.plan.targets" :key="e" size="small">{{ elementNames[e]
              }}</a-tag></div>
        </div>
        <div><span>生成配置</span><strong>{{ generationElements(imported.plan).length }} 项</strong></div>
      </div>
      <div class="task-form-actions"><a-button @click="emit('cancel')">取消</a-button><a-button type="primary"
          :disabled="locked || !imported || reading" @click="create">导入并创建</a-button></div>
    </div>
  </Modal>
</template>
