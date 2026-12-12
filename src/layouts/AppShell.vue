<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { IconMenu } from '@arco-design/web-vue/es/icon'
import { useMediaQuery } from '../composables/useMediaQuery'
import TopNavigation from './TopNavigation.vue'
import SideNavigation from './SideNavigation.vue'

const route = useRoute()
const mapWorkspace = computed(() => route.meta.workspaceMode === 'map')
const narrow = useMediaQuery('(max-width: 1023px)')
const collapsed = ref(false)
const drawerOpen = ref(false)
const workarea = ref<HTMLElement>()
watch(() => route.fullPath, async () => {
  drawerOpen.value = false
  await nextTick()
  if (workarea.value) workarea.value.scrollTop = 0
})
watch(narrow, () => { drawerOpen.value = false })
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#workspace">跳至主要内容</a>
    <TopNavigation />
    <div class="app-body">
      <aside v-if="!narrow && !mapWorkspace" class="sidebar" :class="{ collapsed }">
        <SideNavigation :collapsed="collapsed" @toggle="collapsed = !collapsed" />
      </aside>
      <div class="main-column">
        <div v-if="narrow && !mapWorkspace" class="mobile-section-bar">
          <a-button type="text" aria-label="打开二级导航" :aria-expanded="drawerOpen" @click="drawerOpen = true">
            <template #icon>
              <IconMenu />
            </template>模块导航
          </a-button>
          <span>{{ route.meta.title ?? '工作区' }}</span>
        </div>
        <main id="workspace" ref="workarea" tabindex="-1" class="workarea" :class="{ 'workarea-map': mapWorkspace }">
          <RouterView />
        </main>
      </div>
    </div>
    <a-drawer v-if="!mapWorkspace" v-model:visible="drawerOpen" title="模块导航" placement="left" :width="272" :footer="false"
      :esc-to-close="true" :mask-closable="true" :unmount-on-close="true" class="navigation-drawer">
      <SideNavigation drawer />
    </a-drawer>
  </div>
</template>
