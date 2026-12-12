<script setup lang="ts">
import { useRoute } from 'vue-router'
import { modules } from '../router/catalog'
import AppIcon from '../components/AppIcon.vue'
import brandMark from '../assets/brand.svg'
const route = useRoute()
</script>

<template>
  <header class="topbar">
    <RouterLink to="/build/tasks" class="brand" aria-label="CityScene 城市自然及人文环境数据集构建平台，返回任务列表">
      <img :src="brandMark" width="34" height="34" alt="" />
      <span class="brand-copy"><strong>CityScene</strong><span>城市环境数据集平台</span></span>
    </RouterLink>
    <nav class="module-navigation" aria-label="一级模块">
      <RouterLink v-for="module in modules" :key="module.id" :to="module.defaultPath" custom
        v-slot="{ href, navigate }">
        <a :href="href" class="module-link" :class="{ selected: route.meta.module === module.id }"
          :aria-current="route.meta.module === module.id ? 'location' : undefined" @click="navigate">
          <AppIcon :name="module.icon" /><span>{{ module.title }}</span>
        </a>
      </RouterLink>
    </nav>
  </header>
</template>
