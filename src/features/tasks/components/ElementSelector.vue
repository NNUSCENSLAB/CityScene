<script setup lang="ts">
import { computed } from 'vue'
import { elementGroups, elementNames, requiredElements } from '../domain/model'
import type { Element } from '../domain/model'
const props = withDefaults(defineProps<{ modelValue: Element[]; disabled?: boolean; showDependencies?: boolean }>(), { showDependencies: true })
const dependencies = computed(() => requiredElements(props.modelValue).filter(e => !props.modelValue.includes(e)))
const emit = defineEmits<{ 'update:modelValue': [value: Element[]] }>()
</script>
<template>
  <a-checkbox-group class="grouped-elements" :model-value="modelValue" :disabled="disabled"
    @update:model-value="emit('update:modelValue', $event as Element[])">
    <section v-for="category in elementGroups" :key="category.name" class="element-category">
      <h4>{{ category.name }}</h4>
      <div class="element-category-body">
        <div v-for="group in category.groups" :key="group.name" class="element-subgroup"><span v-if="group.name"
            class="element-subgroup-name">{{ group.name }}</span>
          <div class="element-options"><a-checkbox v-for="e in group.elements" :key="e" :value="e">{{ elementNames[e]
              }}</a-checkbox></div>
        </div>
      </div>
    </section>
    <div v-if="showDependencies !== false && dependencies.length" class="element-dependencies"><span>前置生成</span><a-tag
        v-for="e in dependencies" :key="e" size="small">{{ elementNames[e] }}</a-tag></div>
  </a-checkbox-group>
</template>
