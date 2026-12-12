<script setup lang="ts">
import zhCN from '@arco-design/web-vue/es/locale/lang/zh-cn'
import AppShell from '../layouts/AppShell.vue'
</script>

<template>
  <a-config-provider :locale="zhCN"><AppShell /></a-config-provider>
</template>
