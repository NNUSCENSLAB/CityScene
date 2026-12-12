<script setup lang="ts">
import { confirmAction } from '../composables/confirmAction'
import { taskRepository, storageError, storageBlocked, savePending } from '../composables/useTasks'
const emit = defineEmits<{ error: [message: string] }>()
function retry() { try { taskRepository.retrySave() } catch (e) { emit('error', (e as Error).message) } }
function reload() { window.location.reload() }
async function reset() { if (await confirmAction('恢复初始任务将替换当前任务记录，是否继续？')) { try { taskRepository.reset() } catch (e) { emit('error', (e as Error).message) } } }
</script>
<template><div v-if="storageError" class="task-error" role="alert"><span>{{ storageError }}</span><a-button type="text" size="mini" v-if="savePending && !storageBlocked" @click="retry">重试保存</a-button><a-button type="text" size="mini" v-if="storageBlocked" @click="reset">恢复初始任务</a-button><a-button type="text" size="mini" v-if="storageBlocked" @click="reload">重新加载</a-button></div></template>
