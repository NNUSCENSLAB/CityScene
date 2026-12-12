export type ModuleId = 'build' | 'assets' | 'conflicts' | 'quality' | 'visualization'
export type WorkspaceKind = 'list' | 'config' | 'spatial'
export type IconName = 'apps' | 'folder' | 'layers' | 'check' | 'eye' | 'list' | 'settings' | 'upload' | 'play' | 'file' | 'search' | 'history'

export interface ModuleDefinition {
  id: ModuleId
  title: string
  icon: IconName
  defaultPath: string
}

export interface PageDefinition {
  id: string
  module: ModuleId
  title: string
  path: string
  layout: WorkspaceKind
  icon: IconName
  sectionTitle: string
  sections: string[]
  action?: string
  hidden?: boolean
  menuParent?: string
  taskScoped?: boolean
}

export const modules: ModuleDefinition[] = [
  { id: 'build', title: '一站式数据集构建', icon: 'apps', defaultPath: '/build/tasks' },
  { id: 'assets', title: '资产管理', icon: 'folder', defaultPath: '/assets/datasets' },
  { id: 'conflicts', title: '数据集冲突消解', icon: 'layers', defaultPath: '/conflicts/detection' },
  { id: 'quality', title: '数据集质量评估', icon: 'check', defaultPath: '/quality/start' },
  { id: 'visualization', title: '数据集可视化', icon: 'eye', defaultPath: '/visualization' },
]

export const pages: PageDefinition[] = [
  { id: 'task-list', module: 'build', title: '任务列表', path: '/build/tasks', layout: 'list', icon: 'list', sectionTitle: '构建任务', sections: ['任务名称', '目标要素', '当前状态', '最新版本', '更新时间', '操作'], action: '新建任务' },
  { id: 'task-workflow', module: 'build', title: '任务工作流', path: '/build/tasks/:taskId/workflow', layout: 'config', icon: 'layers', taskScoped: true, sectionTitle: '任务工作流', sections: [] },
  { id: 'asset-datasets', module: 'assets', title: '数据集资产', path: '/assets/datasets', layout: 'list', icon: 'folder', sectionTitle: '数据集目录', sections: ['数据集名称', '要素组成', '空间范围', '最新版本', '更新时间', '操作'] },
  { id: 'asset-dataset-detail', module: 'assets', title: '数据集详情', path: '/assets/datasets/:datasetId', layout: 'config', icon: 'folder', sectionTitle: '数据集详情', sections: [], hidden: true, menuParent: 'asset-datasets' },
  { id: 'conflict-detection', module: 'conflicts', title: '冲突检测', path: '/conflicts/detection', layout: 'config', icon: 'search', sectionTitle: '检测设置', sections: ['检测对象', '耦合规则范围', '固定数据约束', '检测结果'], action: '开始检测' },
  { id: 'conflict-resolution', module: 'conflicts', title: '冲突处理', path: '/conflicts/resolution', layout: 'spatial', icon: 'layers', sectionTitle: '冲突对象', sections: ['待处理冲突', '影响范围', '消解方案', '复检结果'], action: '执行消解' },
  { id: 'conflict-history', module: 'conflicts', title: '消解管理', path: '/conflicts/history', layout: 'list', icon: 'history', sectionTitle: '协调历史', sections: ['记录名称', '数据对象', '处理方式', '处理状态', '执行时间', '操作'] },
  { id: 'conflict-detection-detail', module: 'conflicts', title: '冲突检测详情', path: '/conflicts/detection/:recordId', layout: 'spatial', icon: 'layers', sectionTitle: '冲突检测详情', sections: [], hidden: true, menuParent: 'conflict-detection' },
  { id: 'conflict-resolution-detail', module: 'conflicts', title: '冲突处理详情', path: '/conflicts/resolution/:recordId', layout: 'spatial', icon: 'layers', sectionTitle: '冲突处理详情', sections: [], hidden: true, menuParent: 'conflict-resolution' },
  { id: 'conflict-history-detail', module: 'conflicts', title: '消解管理详情', path: '/conflicts/history/:recordId', layout: 'spatial', icon: 'layers', sectionTitle: '消解管理详情', sections: [], hidden: true, menuParent: 'conflict-history' },
  { id: 'quality-start', module: 'quality', title: '多维质量评估', path: '/quality/start', layout: 'config', icon: 'check', sectionTitle: '评估设置', sections: ['评估对象', '评估范围', '适用指标', '指标阈值'], action: '开始评估' },
  { id: 'quality-panel', module: 'quality', title: '质量评估面板', path: '/quality/start/:assessmentId', layout: 'config', icon: 'check', sectionTitle: '指标评分', sections: [], hidden: true, menuParent: 'quality-start' },
  { id: 'quality-history-detail', module: 'quality', title: '评估记录详情', path: '/quality/history/:assessmentId', layout: 'config', icon: 'history', sectionTitle: '指标评分', sections: [], hidden: true, menuParent: 'quality-history' },
  { id: 'quality-history', module: 'quality', title: '评估记录', path: '/quality/history', layout: 'list', icon: 'history', sectionTitle: '评估历史', sections: ['评估名称', '数据对象', '评估范围', '评估结论', '评估时间', '操作'] },
  { id: 'visualization-map', module: 'visualization', title: '数据集可视化', path: '/visualization', layout: 'spatial', icon: 'eye', sectionTitle: '地图', sections: [], hidden: true },
]

export function pathForPage(page: PageDefinition, taskId?: string) {
  if (page.taskScoped && !taskId) return '/build/tasks'
  return page.path.replace(':taskId', encodeURIComponent(taskId ?? ''))
}
