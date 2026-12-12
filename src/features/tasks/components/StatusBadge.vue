<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ status: string }>()
const tone = computed(() => ['成功', '已完成', '执行成功', '校验通过', '已复用', '已消解', '无冲突', '评估通过', '无需消解', '通过'].includes(props.status) ? 'success' : ['失败', '执行失败', '校验失败', '评估未通过', '处理失败', '未通过', '评估失败'].includes(props.status) ? 'danger' : ['待交互', '等待交互', '待确认', '已暂停', '待校验', '待消解', '评估不完整', '局部评估', '缺少输入', '样本不足', '来源失效'].includes(props.status) ? 'warning' : ['运行中', '生成中', '待生成', '消解中', '评估中', '检测中', '复检中'].includes(props.status) ? 'active' : 'neutral')
</script>
<template><a-badge class="task-status" :data-tone="tone"
        :status="tone === 'active' ? 'processing' : tone === 'neutral' ? 'normal' : tone" :text="status" /></template>
