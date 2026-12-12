<script setup lang="ts">
import { computed, ref } from 'vue'
import { parseSpatial } from '../domain/model'
import type { SpatialData } from '../domain/model'
import { downloadJson } from '../composables/download'
const props = defineProps<{ modelValue: SpatialData; example: SpatialData; label: string; types?: string[]; property?: 'width' | 'depth'; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: SpatialData] }>()
const error = ref('')
async function upload(file: File) {
  try { if (file.size > 1048576) throw new Error('空间配置文件不能超过 1 MiB'); const data = parseSpatial(await file.text(), props.label, props.types, props.property); emit('update:modelValue', data); error.value = '' }
  catch (e) { error.value = (e as Error).message }
  return false
}
const rows = computed(() => props.modelValue.features.map((f, i) => ({ id: i + 1, geometry: f.geometry.type, coordinates: f.geometry.type === 'Point' ? f.geometry.coordinates.slice(0, 2).join(', ') : '—', value: props.property ? f.properties[props.property] : f.properties.kind ?? '—' })))
const columns = computed(() => props.property ? [{ title: '采样点', dataIndex: 'id', width: 70 }, { title: '经度、纬度', dataIndex: 'coordinates' }, { title: props.property === 'width' ? '水宽（米）' : '水深（米）', dataIndex: 'value', width: 110 }] : [{ title: '序号', dataIndex: 'id', width: 70 }, { title: '几何类型', dataIndex: 'geometry' }, { title: '特征类型', dataIndex: 'value' }])
</script>
<template>
  <section class="spatial-input">
    <div class="spatial-input-heading"><strong>{{ label }}</strong><a-tag size="small">{{ modelValue.features.length }}
        个要素</a-tag>
      <div v-if="!disabled"><a-upload accept=".json,.geojson,application/json" :show-file-list="false"
          :on-before-upload="upload"><template #upload-button><a-button size="small">导入 {{ label
              }}</a-button></template></a-upload><a-button type="text" size="small"
          @click="downloadJson(`${label}.geojson`, JSON.stringify(example, null, 2))">下载示例</a-button>
      </div>
    </div>
    <a-alert v-if="error" type="error">{{ error }}</a-alert>
    <a-table v-if="rows.length" :columns="columns" :data="rows" :pagination="false" :bordered="false" size="mini"
      :scroll="{ y: 130 }" />
    <div v-else class="spatial-empty">未导入</div>
  </section>
</template>
