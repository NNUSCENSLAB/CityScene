<script setup lang="ts">
import { computed } from 'vue'
import type { Element, GenerationSettings } from '../domain/model'
import { defaultSettings } from '../domain/model'
import SpatialInput from './SpatialInput.vue'
const settings = defineModel<GenerationSettings>({ required: true })
const props = defineProps<{ element: Element; disabled: boolean }>()
const example = computed(() => { const current=settings.value;const spatial=current.kind==='terrain'?current.sketch:current.kind==='river'?current.centerline:current.constraints;return spatial.features.length?current:defaultSettings(props.element,true) })
</script>
<template>
  <div class="element-config-editor">
    <template v-if="settings.kind === 'terrain' && example.kind === 'terrain'">
      <section class="element-parameter-section">
        <h3>地形基础信息</h3><a-form :model="settings.base" layout="vertical" :disabled="disabled" class="node-form-grid">
          <a-form-item label="地形名称"><a-input v-model="settings.base.name" :input-attrs="{ 'aria-label': '地形名称' }"
              :max-length="200" /></a-form-item>
          <a-form-item label="最低高程（米）"><a-input-number v-model="settings.base.minimumElevation"
              :input-attrs="{ 'aria-label': '最低高程' }" /></a-form-item>
          <a-form-item label="最高高程（米）"><a-input-number v-model="settings.base.maximumElevation"
              :input-attrs="{ 'aria-label': '最高高程' }" /></a-form-item>
        </a-form>
      </section>
      <SpatialInput v-model="settings.sketch" label="特征草图" :example="example.sketch" :disabled="disabled" />
      <section class="element-parameter-section">
        <h3>扩散生成参数</h3><a-form :model="settings.diffusion" layout="vertical" :disabled="disabled"
          class="node-form-grid">
          <a-form-item label="模型标识"><a-input v-model="settings.diffusion.model"
              :input-attrs="{ 'aria-label': '模型标识' }" /></a-form-item>
          <a-form-item label="扩散步数"><a-input-number v-model="settings.diffusion.steps"
              :input-attrs="{ 'aria-label': '扩散步数' }" :min="1" :max="1000" :precision="0" /></a-form-item>
          <a-form-item label="引导强度"><a-input-number v-model="settings.diffusion.guidance"
              :input-attrs="{ 'aria-label': '引导强度' }" :min="0" :max="50" /></a-form-item>
          <a-form-item label="随机种子"><a-input-number v-model="settings.diffusion.seed"
              :input-attrs="{ 'aria-label': '随机种子' }" :min="0" :max="2147483647" :precision="0" /></a-form-item>
          <a-form-item label="采样器"><a-select v-model="settings.diffusion.sampler" aria-label="采样器"
              :options="['DDIM', 'Euler']" /></a-form-item>
        </a-form>
      </section>
    </template>
    <template v-else-if="settings.kind === 'river' && example.kind === 'river'">
      <section class="element-parameter-section">
        <h3>河流基础信息</h3><a-form :model="settings" layout="vertical" :disabled="disabled" class="node-form-grid">
          <a-form-item label="配置名称"><a-input v-model="settings.name"
              :input-attrs="{ 'aria-label': '配置名称' }" /></a-form-item>
          <a-form-item label="平滑系数"><a-input-number v-model="settings.smoothing" :input-attrs="{ 'aria-label': '平滑系数' }"
              :min="0" :max="1" :step="0.1" /></a-form-item>
          <a-form-item label="随机种子"><a-input-number v-model="settings.seed" :input-attrs="{ 'aria-label': '随机种子' }"
              :min="0" :max="2147483647" :precision="0" /></a-form-item>
        </a-form>
      </section>
      <SpatialInput v-model="settings.centerline" label="河流中心线" :types="['LineString', 'MultiLineString']"
        :example="example.centerline" :disabled="disabled" />
      <div class="river-sample-grid">
        <SpatialInput v-model="settings.widthSamples" label="水宽采样点" :types="['Point']" property="width"
          :example="example.widthSamples" :disabled="disabled" />
        <SpatialInput v-model="settings.depthSamples" label="水深采样点" :types="['Point']" property="depth"
          :example="example.depthSamples" :disabled="disabled" />
      </div>
    </template>
    <template v-else-if="settings.kind === 'generic' && example.kind === 'generic'">
      <section class="element-parameter-section">
        <h3>生成参数</h3><a-form :model="settings" layout="vertical" :disabled="disabled" class="node-form-grid">
          <a-form-item label="配置名称"><a-input v-model="settings.name"
              :input-attrs="{ 'aria-label': '配置名称' }" /></a-form-item>
          <a-form-item label="密度系数"><a-input-number v-model="settings.density" :input-attrs="{ 'aria-label': '密度系数' }"
              :min="0.001" :max="10000" /></a-form-item>
          <a-form-item label="随机种子"><a-input-number v-model="settings.seed" :input-attrs="{ 'aria-label': '随机种子' }"
              :min="0" :max="2147483647" :precision="0" /></a-form-item>
        </a-form>
      </section>
      <SpatialInput v-model="settings.constraints" label="空间约束" :example="example.constraints" :disabled="disabled" />
    </template>
  </div>
</template>
