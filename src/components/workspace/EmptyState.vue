<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
import type { IconName } from '../../router/catalog'
withDefaults(defineProps<{ title: string; icon?: IconName; compact?: boolean }>(), { icon: 'layers', compact: false })
</script>

<template>
  <div class="empty-state" :class="{ 'empty-state-compact': compact }">
    <div class="empty-illustration" aria-hidden="true"><AppIcon :name="icon" /></div>
    <h3>{{ title }}</h3>
    <slot />
  </div>
</template>
