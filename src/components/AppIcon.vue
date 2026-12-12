<script setup lang="ts">
import {
  IconApps, IconFolder, IconLayers, IconCheckCircle, IconEye, IconList,
  IconSettings, IconUpload, IconPlayArrow, IconFile, IconSearch, IconHistory,
} from '@arco-design/web-vue/es/icon'
import type { IconName } from '../router/catalog'

defineProps<{ name: IconName }>()
const icons = {
  apps: IconApps, folder: IconFolder, layers: IconLayers, check: IconCheckCircle,
  eye: IconEye, list: IconList, settings: IconSettings, upload: IconUpload,
  play: IconPlayArrow, file: IconFile, search: IconSearch, history: IconHistory,
}
</script>

<template>
  <component :is="icons[name]" aria-hidden="true" />
</template>
