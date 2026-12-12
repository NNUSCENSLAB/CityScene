<script setup lang="ts">
import PageHeader from '../components/workspace/PageHeader.vue'
import EmptyState from '../components/workspace/EmptyState.vue'
</script>

<template>
  <div class="workspace-page">
    <PageHeader title="页面未找到" />
    <section class="surface not-found-panel">
      <EmptyState icon="search" title="页面不存在">
        <RouterLink to="/build/tasks" class="recovery-link">返回任务列表</RouterLink>
      </EmptyState>
    </section>
  </div>
</template>
