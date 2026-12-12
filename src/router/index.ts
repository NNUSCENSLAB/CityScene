import { createRouter, createWebHashHistory } from 'vue-router'
import { modules, pages } from './catalog'
import type { PageDefinition, ModuleId } from './catalog'

declare module 'vue-router' {
  interface RouteMeta {
    page?: PageDefinition
    module?: ModuleId
    title?: string
    workspaceMode?: 'map'
  }
}

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/build/tasks' },
    ...modules.filter(module => module.id !== 'visualization').map((module) => ({ path: `/${module.id}`, redirect: module.defaultPath })),
    { path: '/visualization/browse', redirect: '/visualization' },
    { path: '/visualization/editor', redirect: '/visualization' },
    {
      path: '/build/tasks/:taskId',
      redirect: (to) => ({ name: 'task-workflow', params: { taskId: to.params.taskId } }),
    },
    ...pages.map((page) => ({
      path: page.path,
      name: page.id,
      component: page.module === 'visualization' ? () => import('../views/VisualizationView.vue') : page.module === 'quality' ? () => import('../views/QualityView.vue') : page.module === 'conflicts' ? () => import('../views/ConflictView.vue') : page.id === 'asset-datasets' ? () => import('../views/DatasetAssetsView.vue') : page.id === 'asset-dataset-detail' ? () => import('../views/DatasetAssetDetailView.vue') : page.id === 'task-list' ? () => import('../views/TaskListView.vue') : page.id === 'task-workflow' ? () => import('../views/TaskWorkflowView.vue') : () => import('../views/WorkspaceView.vue'),
      meta: { page, module: page.module, title: page.title, workspaceMode: page.module === 'visualization' ? 'map' as const : undefined },
    })),
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFoundView.vue'),
      meta: { title: '页面未找到' },
    },
  ],
})

router.afterEach((to) => {
  document.title = `${to.meta.title ?? '工作台'} · CityScene`
})
