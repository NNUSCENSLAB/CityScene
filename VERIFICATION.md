# 前端验收记录

## 数据集资产

日期：2026-12-11（Asia/Shanghai）。变更 implement-dataset-assets。

- 资产管理仅保留数据集资产；列表以逻辑数据集聚合正式版本，提供名称、要素、区域组合筛选和分页。直接使用现有五个带正式版本的任务，候选成果不入目录，不复制或重置用户仓储。
- 独立详情支持版本选择与刷新恢复，基本信息直接显示来源任务，页签为数据组成、版本记录、生产溯源。信息来自版本快照，来源任务跳转准确定位对应批次的成果确认，归档任务可只读查看。无效引用显示未找到。
- 植被与交通 Mock 基础版本有两份实际 ZIP，包含合法 GeoJSON 与 manifest，来源明确标记示例；文件大小和 SHA-256 与索引核对。仅精确匹配的版本可下载，其他版本文件未就绪。无已有报告时不生成虚构报告。
- 验证保持规划范围：仅新增三项核心逻辑测试，npm test 合计 46 项通过（含既有 43 项回归）；最终 npm run build 包含类型检查并通过，OpenSpec 严格校验通过。MapLibre 既有体积提示保留。
- 开发环境与最终生产预览 4180 均通过四条相同浏览器路径：导航/筛选/旧地址；版本切换/刷新/无效引用；归档来源任务/后退；实际下载/解压/未就绪。运行异常与组件警告为 0。1440×900 与 1366×768 截图已检查，浏览器使用隔离数据。
- 原软件设计报告 SHA-256 保持 9B65FD7DF747857E48DD12279A696C8AEA5D94DB158724C4F263373599ED495E。

证据：

- [四条验收路径](artifacts/asset-review/production/review.json)
- [1440 资产目录](artifacts/asset-review/production/1440-catalog.png)
- [1440 版本详情](artifacts/asset-review/production/1440-detail.png)
- [1366 版本详情](artifacts/asset-review/production/1366-detail.png)
- [1366 可下载样例](artifacts/asset-review/production/1366-download-ready.png)
- [植被示例包](public/datasets/dataset-5-v1-sample.zip)、[交通示例包](public/datasets/dataset-6-v1-sample.zip)

以下为此前变更的验收记录，其中已移除资产入口及旧测试计数以本节为准。

## 保留手动处理节点与统一成果确认

日期：2026-12-11（Asia/Shanghai）。本节按用户澄清修正，覆盖下方将冲突消解、质量评估移出画布的旧描述。

- 画布完整保留生成 → 成果集成 → 冲突消解 → 质量评估 → 成果确认；两个手动节点与自动执行图分开，自动只运行至成果集成，不伪造手动处理成功状态。
- 集成前手动节点入口禁用；集成后可通过节点抽屉携带当前候选成果进入模块，无需先建正式版本。正式版本也通过同一节点入口访问。模块侧栏切换保留上下文，返回恢复执行批次与节点。
- 成果确认列出数据集、冲突消解报告、质量评估报告。已有报告引用和本批次处理结论随版本确认冻结，报告缺失显示未生成；未处理时仍允许保存未检测/未评估版本，尚未接入真实处理及报告服务，不生成虚构产物。
- 成果与版本保留冲突处理和质量评估状态，只保留查看版本操作，删除额外冲突检测、质量评估按钮。模块上下文区域也删除跨模块快捷按钮，仅保留返回工作流。
- 领域验证：`npm test` 43 项通过，涵盖自动执行边界、手动节点保留、候选成果上下文与误引用拒绝、正式版本上下文、三类成果引用冻结、无效报告保护及增量不继承报告。
- 构建：`npm run build` 类型检查及生产构建通过，保留 MapLibre 既有大文件提示。

- 最终生产预览 4180：124 项真实浏览器检查通过，运行异常、组件警告均为 0。覆盖 1440×900、1366×768、完整手动节点链路、集成前禁用、候选与正式版本跳转、返回定位、按钮移除、三类产物、缺失及已有报告展示。已有报告展示使用隔离测试数据，未写入日常浏览器。

证据：

- [完整工作流](artifacts/manual-stage-review/production-final/1440-full-workflow.png)
- [冲突消解节点入口](artifacts/manual-stage-review/production-final/1440-conflicts-entry.png)
- [候选成果的质量模块](artifacts/manual-stage-review/production-final/1440-quality-candidate.png)
- [成果确认](artifacts/manual-stage-review/production-final/1440-deliverables-confirm.png)
- [1366 成果确认](artifacts/manual-stage-review/production-final/1366-deliverables-confirm.png)
- [移除列表按钮](artifacts/manual-stage-review/production-final/1440-version-states.png)
- [报告展示测试数据](artifacts/manual-stage-review/production-final/1440-confirmed-reports.png)
- [检查明细](artifacts/manual-stage-review/production-final/review.json)


## 节点状态与版本后处理边界

日期：2026-12-11（Asia/Shanghai）。本节为当前实现，下方保留历史记录；此前自动执行冲突消解、质量评估的描述已由本节取代。

- 节点保留固定布局和现有交互，使用左侧状态条、底色、边框和 Arco Badge 强化状态：运行蓝、成功绿、待交互/待确认橙、失败红、等待灰色虚线。选中外轮廓与执行颜色分开，状态文字保留，支持减少动态效果设置。
- 新批次自动执行仅包含要素生成与成果集成，成功后用户确认版本。冲突检测、消解、质量评估在独立模块针对正式版本手动开展；不再计入新批次执行进度。旧批次保留并按实际节点完成原执行链。
- 成果与版本分开展示冲突处理、质量评估，新增 conflict 状态。新版本默认未检测、未评估，不继承基础版本的处理结论；旧记录无 conflict 时补未检测，不把历史模拟节点成功当作已消解。合法已知结论保留，非法状态触发存储保护。
- 版本行提供冲突检测、质量评估入口。三个标识 taskId、datasetId、versionId 共同校验，进入模块显示准确版本，继续进入冲突处理或返回版本列表均保留来源。访问页面不修改状态，不产生虚构报告；实际规则、消解及评估服务待后续实现。
- `npm test`：40 项领域测试通过，涵盖执行边界、旧链兼容、版本状态独立性、历史默认值及三重归属校验。
- `npm run build`：类型检查和生产构建通过。开发环境 112 项浏览器检查通过；最终生产预览 4173 的 115 项检查通过，运行异常及组件警告为 0。覆盖 1440×900、1366×768、节点不同状态、版本状态与跨模块跳转、半宽抽屉、折叠动画、地图、导入和增量版本。MapLibre 原有大文件提示保留，地图与 Worker 按需加载。

已查看最终生产截图：

- [运行与等待](artifacts/execution-status-review/production/1440-running-waiting.png)
- [成功与运行](artifacts/execution-status-review/production/1440-success-running.png)
- [待交互与选中状态](artifacts/execution-status-review/production/1440-interaction.png)
- [失败与成功](artifacts/execution-status-review/production/1440-failure.png)
- [1440 版本状态](artifacts/execution-status-review/production/1440-version-states.png)
- [1366 版本状态](artifacts/execution-status-review/production/1366-version-states.png)
- [质量模块版本上下文](artifacts/execution-status-review/production/1440-quality-context.png)
- [生产检查明细](artifacts/execution-status-review/production/review.json)

## 生成依赖与右侧半宽抽屉

日期：2026-12-11（Asia/Shanghai）。本轮按用户更正后的需求执行，不包含此前误发的构建原理文字。

- 河流/湖泊依赖地形生成结果；树木、田地、草地同时依赖地形与河流生成结果。自动补齐前置节点，共享上游不重复生成；目标组成保持用户选择。
- 节点启动前检查两个上游的实际成果引用，记录于 inputs，并在抽屉“输入成果”展示。上游失败或待交互时，下游保持等待；独立交通分支继续运行。
- 增量复用区分正式目标 components 与前置引用 intermediates。修改地形使河流及植被失效，修改河流使植被失效，旧版本不被覆盖。
- Arco Drawer 从工作流面板右侧展开，固定占面板宽度的一半且全高显示，左侧画布占另一半。移除高度滑块，表单使用两列，河流采样纵向排列，地图图层栏在面板内换行。
- 新批次后处理顺序为成果汇总 → 冲突消解 → 质量评估 → 成果确认。旧批次保留实际执行过的步骤及冻结输入；模拟质量节点不会生成正式质量结论。
- 最终 `npm run build`（包含类型检查）通过；37 项领域测试通过；开发环境及最终生产预览 4173 各 104 项真实浏览器操作通过，错误与组件警告为 0。覆盖 1440×900、1366×768 的半宽全高、画布避让、选中节点可见、侧栏折叠及 MapLibre 预览；完整植被流程验证了执行顺序、实际输入绑定和 V2 重建。

最终生产产物截图已复核；另实际导入静态植被示例，确认生成 10 个节点（含前置节点与后处理）。MapLibre 大文件构建提示仍保留，地图按需加载。

证据与示例：

- [检查明细](artifacts/dependency-drawer-review/review.json)
- [完整依赖链总览](artifacts/dependency-drawer-review/1440-dependency-overview.png)
- [1440 右侧抽屉](artifacts/dependency-drawer-review/1440-workflow.png)
- [1366 右侧抽屉](artifacts/dependency-drawer-review/1366-workflow.png)
- [植被配置与双输入](artifacts/dependency-drawer-review/1440-vegetation-inputs.png)
- [运行中的实际输入引用](artifacts/dependency-drawer-review/1440-vegetation-execution.png)
- [右侧河流地图](artifacts/dependency-drawer-review/1440-river-map.png)
- [完整植被工作流示例](public/examples/vegetation-workflow-v2.json)

以下保留此前验收历史，底部抽屉或高度滑块的旧记录不代表当前界面。

## 双入口创建、固定工作流与空间配置

日期：2026-12-11。本轮以桌面端 1440×900、1366×768 为准。

- 新建任务支持手动配置和完整工作流 v2 导入；自然、人文及水文、植被分组与用户命名一致。文件先校验再创建，无效文件不产生任务。
- 固定任务信息、场景信息前置节点，目标组成并入场景；不再提供独立目标、参考资源节点或节点拖动。场景目标增删同步重建配置及依赖。
- 地形提供基础信息、草图和扩散参数表单；河流提供中心线、水宽和水深采样表单与 GeoJSON 导入；其他要素提供通用参数及空间约束入口。
- 地图为 MapLibre GL JS 6.21.0，独立 Worker 经 Vite 打包，按需加载；验收等待 GeoJSON 数据源完成加载。真实截图已复核草图线、河道线和两类采样点。默认无网络底图，OSM 作为可选项。
- 支持完整方案导出、配置修改后刷新恢复及导入后执行确认；旧记录补齐任务信息，保留原冻结配置、状态和版本。
- 无后台地形扩散、真实河流生成或成果文件产出；地图仅展示输入配置。专业服务字段仍需按实际接口对接，示例数据是演示数据。

本轮检查覆盖：28 项领域测试；开发环境 85 项浏览器操作（完整导入、非法文件原子拒绝、任务名称描述、场景增删要素、节点拖动锁定、地形扩散表单、空属性 GeoJSON、MapLibre Worker/数据源加载、河流采样值、图层开关、导出、刷新恢复和版本确认），均通过。最终生产构建（含类型检查）通过，生产预览 4173 的 85 项操作全部通过，无运行异常或组件警告；另复核了表单标题布局和 Arco 上传按钮。MapLibre 大文件构建提示保留，地图及 Worker 已分开并按需加载。截图与本节检查明细均来自最终生产产物。

- [工作流示例](public/examples/cityscene-workflow-v2.json)
- [创建方式与分组](artifacts/workflow-config-review/1440-create-manual.png)
- [完整导入摘要](artifacts/workflow-config-review/1440-create-import.png)
- [地形表单](artifacts/workflow-config-review/1440-terrain-form.png)
- [扩散参数](artifacts/workflow-config-review/1440-terrain-diffusion.png)
- [地形草图地图](artifacts/workflow-config-review/1440-terrain-map.png)
- [河流约束地图](artifacts/workflow-config-review/1440-river-map.png)
- [浏览器检查明细](artifacts/workflow-config-review/review.json)

## Arco 组件统一与桌面端约定

日期：2026-12-11。根据用户反馈，当前任务界面优先复用 Arco Design Vue，后续不再新增移动端适配或要求移动端验收。

- 任务操作和导航折叠使用 Button；筛选和配置使用 Form、Input、InputNumber、Select、Checkbox、Upload；页签、标签和状态使用 Tabs、Tag、Badge。
- 节点面板改为 Arco Drawer，业务封装只保留配置缓冲、校验、导入、执行与版本操作；新建弹窗使用 Modal，归档、取消和未保存配置确认使用 Modal.confirm。
- 业务操作不调用浏览器原生 confirm、alert 或 prompt；浏览器刷新/关闭时保留 beforeunload 未保存保护。
- 修复下拉框外层 label 引发的重复点击，清理旧基础控件样式和任务界面移动端样式。
- 开发约定已记录在 AGENTS.md、README.md 和 docs/task-workflow.md。

本轮验证：21 项领域测试通过；`npm run build`（含 Vue/TypeScript 类型检查）通过。开发服务与最终生产预览分别通过 61 项浏览器检查，无运行异常或组件警告，业务操作触发浏览器原生弹窗为 0。桌面尺寸为 1440×900、1366×768，检查抽屉操作区、画布尺寸、选中节点可见性，以及 8 次折叠中的 24 个采样帧。另实测节点抽屉内下拉选项可正常点击。

最终生产预览证据：

- [61 项检查明细](artifacts/arco-review/review.json)
- [任务列表](artifacts/arco-review/1440-task-list.png)
- [1440 工作流抽屉](artifacts/arco-review/1440-workflow.png)
- [1366 工作流抽屉](artifacts/arco-review/1366-workflow.png)
- [Arco 新建任务弹窗](artifacts/arco-review/1440-new-task.png)

以下为历次验收记录，其中移动端检查仅保留为历史证据，不作为后续要求。

## 任务列表与工作流（组件统一前的验收历史）

日期：2026-12-11（Asia/Shanghai）。对应 OpenSpec 变更：`implement-task-workflow`。

环境：Node.js 24.22.2、Vue 3.5.47、Arco Design Vue 2.59.0、Vue Flow Core 1.48.2、Vite 8.4.2；使用 Playwright 和本机 Chrome 验证真实页面。Vue Flow 采用与当前工程兼容并锁定的 v1 API，不混用新版包命名和导入。

| 验证项 | 结果 |
|---|---|
| `npm run test` | 21 项领域测试全部通过 |
| `npm run build`，包含 `npm run typecheck` | 通过 |
| `npm ci --dry-run --ignore-scripts --no-audit --no-fund` | 通过 |
| `npm ls --depth=0` | 依赖完整、版本与锁文件对应 |
| 开发服务 5174 浏览器集成检查 | 60 项通过 |
| 最终生产预览 4173 浏览器集成检查 | 60 项通过，错误及组件警告为 0 |
| 1440×900、1366×768、390×844 | 无外层横向溢出，画布有可用尺寸，抽屉操作在视口内，选中节点未被抽屉遮挡 |
| 8 次连续侧栏折叠、24 个动画采样帧 | 内轨保持裁切，标签单行，无外层越界 |
| OpenSpec 变更与两份主规格严格校验 | 通过 |
| 旧任务标识和分支搜索 | `frontend/src` 无旧任务页面 id、布局示例标识及专属链接类 |

领域验证覆盖任务状态、重复启动、输入快照冻结、IO 依赖、资源替代、校验失效、人工分支等待、暂停恢复、原输入重试、取消后的迟到事件、幂等版本确认、候选成果放弃、增量引用复用、历史不可变、归档只读、存储失败重试和损坏数据保护。

浏览器实际操作路径：创建任务 → 配置场景 → 引用 DEM → 导入错误配置并定位反馈 → 应用有效模板 → 校验 → 启动 → 执行成功但版本为空 → 确认 V1 → 从 V1 建立增量方案 → 更新河流 → 确认 V2 → 检查 V1 配置只读且内容未变 → 归档任务。另验证人工候选选择、失败重试、暂停和取消、名称/状态/要素筛选、分页、取消创建无残留、刷新恢复、未提交配置保护、深链接与浏览器后退、跨任务批次拒绝、未知任务不自动创建、六个旧地址失效，以及其余十个独立页面。

源代码与验证入口：`tests/tasks.test.mjs`、`scripts/verify-browser.mjs`。浏览器脚本使用独立上下文，未修改日常浏览器记录；最终证据来自 `http://127.0.0.1:4173/` 的生产产物。

- [任务列表](artifacts/workflow-review/1440-task-list.png)
- [1440 工作流和底部抽屉](artifacts/workflow-review/1440-workflow.png)
- [1366 工作流和底部抽屉](artifacts/workflow-review/1366-workflow.png)
- [390 窄屏工作流和底部抽屉](artifacts/workflow-review/390-workflow.png)
- [60 项浏览器检查明细](artifacts/workflow-review/review.json)

当前任务执行及成果引用为本地模拟，未接入真实算法、地理文件或质量评分。新版本仅在用户确认后形成，默认质量为未评估。原《软件设计.md》的 SHA-256 仍为 `9B65FD7DF747857E48DD12279A696C8AEA5D94DB158724C4F263373599ED495E`。

## 外壳验收历史

日期：2026-12-10。对应 OpenSpec 变更：`initialize-frontend-shell`。

## 当前界面：企业平台风格

- 使用 frontend-design 技能调整，后续界面约定已保存到 `AGENTS.md`。
- 深海军蓝顶栏 `#142640`、品牌蓝 `#165DFF`、白色侧栏和中性灰工作区 `#F4F6F9`。
- 删除页面介绍句、宣传语、原型标识和开发阶段说明；界面保留名称、字段、简短状态与操作。
- 侧栏采用固定文字排版、外层裁切和延迟显字；折叠时保持图标位置与菜单行高度，点击区域跟随可见菜单宽度。
- 最终 `npm run build`（包含类型检查）通过。生产预览的 30 项浏览器检查全部通过，覆盖 16 页、文字清理、主题色、键盘与鼠标操作、桌面及窄屏；449 个折叠动画采样帧中无文字换行、图标位移或内容越界，浏览器无运行错误。

本轮截图与详细记录：

- [质量评估页面](artifacts/enterprise-review/1440-发起评估.png)
- [任务列表](artifacts/enterprise-review/1440-任务列表.png)
- [收起后的侧栏](artifacts/enterprise-review/collapsed.png)
- [窄屏数据浏览](artifacts/enterprise-review/390-数据浏览.png)
- `artifacts/enterprise-review/review.json`

## 原始骨架验收（历史记录）

以下记录对应首次骨架交付；当前视觉以本轮截图和界面约定为准。

## 环境

- Windows，Node.js 24.22.2，npm 11.19.1。
- 浏览器：Chrome 158.0.8127.108，通过 Playwright 实际加载页面进行检查。
- Vue 3.5.47、Vue Router 4.6.5、Arco Design Vue 2.59.0。
- TypeScript 5.9.3、Vite 8.4.2、vue-tsc 3.4.1。

## 检查结果

| 检查 | 结果 |
|---|---|
| 模块名称、排列顺序与 16 个唯一页面定义 | 通过 |
| 开发服务实际运行 | 通过 |
| `npm run preview` 运行构建产物 | 通过 |
| 依赖锁文件包版本与安装结果对应、包校验信息完整 | 通过 |
| `npm ci --dry-run --ignore-scripts --no-audit --no-fund` | 通过 |
| 33 项浏览器集成检查（开发服务及最终生产预览） | 全部通过 |
| 浏览器运行异常与 Vue 警告 | 无 |
| `npm run build`（包含 Vue 单文件组件类型检查） | 通过 |

浏览器检查覆盖：16 个二级页面直接访问及刷新、五个模块默认页、任务示例入口、任务引用保持、独立模块直达、两级导航同步、键盘切换、侧栏折叠、前进后退、模块及任务根路径跳转、未知路径恢复、窄屏导航及辅助抽屉。

入口只注册实际使用的八类 Arco 组件。最终构建主脚本约 326.41 KB（gzip 101.00 KB），公共 CSS 约 412.09 KB（gzip 52.85 KB），业务视图按路由加载。生产构建没有大脚本体积警告。

## 视觉检查

检查 1440×900、1366×768、390×844 三种视口下的任务列表、需求配置、冲突处理，已查看截图。桌面完整展示五个一级名称；窄屏可以滚动访问末尾模块，二级导航及空间工作台辅助区域通过抽屉打开，页面主体未出现横向溢出。

- [桌面任务列表](artifacts/1440-任务列表.png)
- [桌面需求配置](artifacts/1440-需求配置.png)
- [桌面空间工作台](artifacts/1440-冲突处理.png)
- [笔记本任务列表](artifacts/1366-任务列表.png)
- [窄屏任务列表](artifacts/390-任务列表.png)
- [窄屏需求配置](artifacts/390-需求配置.png)
- [窄屏空间工作台](artifacts/390-冲突处理.png)

详细检查结果保存在 `artifacts/verification.json`，最终检查针对 `http://127.0.0.1:4173/` 的生产构建产物。截图和机器检查结果是本地验收产物，`artifacts/` 默认不纳入版本控制。

## 本期边界

业务内容保留占位。任务、配置导入、数据保存、冲突检测、质量评估、地图与后台 API 均未实现；相关业务按钮禁用或隐藏。任务布局示例不会创建任务或数据集。当前交付用于查看完整界面架构与导航。

根目录《软件设计.md》的 SHA-256 保持为 `9B65FD7DF747857E48DD12279A696C8AEA5D94DB158724C4F263373599ED495E`，原设计资料未被覆盖。


## 冲突检测与消解（2026-12-11）

- 领域：npm test，48 项通过（保留已有 46 项，新增 2 组集中场景）。覆盖规则必要输入、显式检测确认、部分失败、持久化恢复、任务占用、候选内部处理、协调批次及旧版本保护；资产来源和示例包映射继续通过。
- 浏览器：node scripts/verify-conflicts.mjs，隔离浏览器存储，两条闭环（候选→检测→消解→确认；正式版本→检测→协调→报告→新版本），检查消解中刷新恢复、逐项不重复、地图定位、1440×900 与 1366×768、侧栏连续折叠、新成果文件未就绪禁用下载。记录 artifacts/conflict-review/review.json，无页面或控制台错误。CITYSCENE_URL 可指定预览地址，CITYSCENE_PLAYWRIGHT 指定本地 Playwright 模块。
- 报告：实际下载 artifacts/conflict-review/resolution-report.pdf，中文文本提取、来源和统计核对，并用 PyMuPDF 逐页渲染检查。字体完整嵌入，避免部分阅读器对子集中文字的错误显示。
- 初次与存量仓储仅追加固定身份的南京公开数据演示任务及检测记录，重复加载不重复添加；原有用户任务、版本和历史记录保持不变。来源有误不自动替换；归档只读；正式版本的独立检测不回写旧版本状态。
- 返回工作流恢复来源批次和冲突节点；消解完成后前往成果确认，正式版本处理形成新协调版本。质量评估业务仍沿用已有入口，数据改变使旧质量结论失效。


### 报告与公开数据样例调整

PDF 已取消地图，按来源、规则、严重程度统计、逐项冲突及消解前后参数对比表组织。参数含单位、判据和数值来源；旧记录缺参数时如实显示未记录。公开地理样例为南京秦淮河—钟山片区 915 个 OSM 河流、水域与道路对象，保留源标识、名称、EPSG:4326 与 ODbL 来源；冲突为可控场景构造，水位/高程/坡度为非实测设定，距离由对应几何计算。新增验证沿用原有两组集中领域场景，不增加独立测试套件。浏览器额外查看公开数据样例与表格式 PDF，导出文件 artifacts/conflict-review/nanjing-parameter-report.pdf。

最终复核：两条浏览器闭环通过，review.json 为 flows=2、errors=[]；南京参数报告共 8 页、0 张图片，已逐页渲染检查中文与参数表。npm test 48 项通过，npm run build 及最终 Vite 构建通过。


## 多维质量评估（2026-12-11）

页面入口 `/quality/start`（多维质量评估）、`/quality/history`（评估记录）；隐藏详情携带 assessmentId，工作流跳转保留 taskId、datasetId 和明确 runId/versionId，返回恢复质量节点。默认方案、分子分母、问题统计和 JSON 结果均来自冻结记录；模拟依据作为必要字段展示。候选评估期间阻止确认，失败/取消解除限制；完整评估仅回写当前修订，正式版本只添加独立记录。数据变化不复用旧质量结论。

沿用原 Node 测试框架，新增两组集中断言覆盖评分/缺测/阻塞判据及恢复/版本保护，不增加独立测试套件。桌面验收以 1440×900、1366×768 为准。


本次验收结果：`npm test` 50 项通过（原 48 项加两组质量集中场景），评分与事务回归包括生成新批次时旧版本仍可评估、失败不覆盖有效报告、冲突调整后旧报告失效。`node scripts/verify-quality.mjs` 在隔离浏览器存储完成两条业务闭环，含失败重试及评估中刷新恢复；`artifacts/quality-review/review.json` 为 flows=2、errors=[]。实际下载并解析 `quality-result.json`（34 KB），核对原始计数、评分公式、权重、来源及结论。1440×900、1366×768 下截图检查概览、指标表、明细抽屉和侧栏连续折叠，无横向溢出；截图位于同目录。脚本 CITYSCENE_URL 可指定地址，默认 5182；CITYSCENE_PLAYWRIGHT 可指定本地 Playwright 模块。验收只使用独立浏览器上下文，不覆盖用户当前浏览器数据。

最终核对：npm run build（含 vue-tsc）通过，OpenSpec 严格校验通过；两条闭环复核同时覆盖目标被筛选隐藏时禁止启动评估。原《软件设计.md》的 SHA-256 保持不变。


### 质量报告 PDF 调整（2026-12-12）

质量结果下载由 JSON 改为中文 PDF，复用已有 pdf-lib、fontkit 与离线 Noto Sans SC 全量嵌入字体，按需加载生成器。报告包括来源、综合及双层得分、覆盖率、评分公式和权重、各指标合规/应检样本、阈值、问题数、业务判据及问题明细，不含地图。导出按钮提供加载状态，失败显示错误，不改变冻结记录或质量结论。此前 JSON 下载检查属于上一版验收，当前以实际 PDF 下载和逐页渲染复核为准。

PDF 最终验收：50 项测试、npm run build（含类型检查）和最终 Vite 构建通过；两条浏览器闭环通过，errors=[]。实际下载 quality-result.pdf 为 5 页，已逐页渲染检查，中文清晰、表头跨页重复、无地图图片或空说明尾页；文本提取核对报告编号、任务名和综合评分与面板一致。检查记录 artifacts/quality-review/pdf-review.json。


## 数据集可视化（2026-12-12）

变更：`implement-map-visualization`。使用 frontend-design 技能，Arco 工具控件、弹窗和滑块；深蓝顶栏下完整 MapLibre 地图，无二级侧栏或页面标题区。

- `npm test`：52/52 通过，新增两组集中断言，覆盖量测数值与无效几何、绘制状态，以及场景并发去重、失败重试、视图/图层状态及卸载中止。
- `npm run build`：类型检查和生产构建通过。MapLibre、字体/PDF 等现有较大分包仍触发构建体积提示；可视化独立按需加载，没有新增依赖。
- `node scripts/verify-visualization.mjs`：一次桌面联动验收通过。检查实际地图已绘制对象、默认 915 个公开要素及 35 个体块，加载 160 个树木点；图层显隐、透明度、定位、移除/重载，二三维复用同一画布并保留状态；测距和面积实际选点、预览、完成、取消、清除及手势恢复。
- 1440×900、1366×768 地图铺满，浮层滚动、折叠可操作且署名未被遮挡。旧地址重定向、刷新、前进后退与返回重建默认场景通过；原冲突地图和工作流配置地图仍能绘制，侧栏在其他模块恢复。
- 隔离上下文中的完整地图操作未创建或改写 localStorage 业务数据。模拟 GeoJSON 503 后仍保留体块并可重试；图形上下文中断提示可重建地图。验收结束无非预期浏览器异常。

截图：[二维默认场景](artifacts/visualization-review/1440-default.png)、[三维拉伸](artifacts/visualization-review/1440-3d.png)、[距离与面积](artifacts/visualization-review/1440-measurements.png)、[1366 图层布局](artifacts/visualization-review/1366-layers.png)。检查记录：[review.json](artifacts/visualization-review/review.json)。

本期只加载本地公开参考与构造示例，三维没有 DEM；量测为浏览近似，无真实数据上传、业务成果解析或场景持久化。实现边界见 README 的“地图可视化”。


### 在线底图补充（2026-12-12）

按后续要求默认启用在线 OpenStreetMap 栅格底图，置于本地业务图层之下。浏览器实际加载 48 个成功瓦片响应，南京道路、地名、建筑与绿地背景可见；单独模拟瓦片 503 后，业务图层仍完成加载，独立重试成功。验证底图显隐、切换三维保持显隐及 1366×768 布局，生产构建与类型检查通过。此补充更新了此前仅本地参考背景的范围，在线底图需要网络连接，本地业务矢量仍可独立显示。

截图：[默认底图](artifacts/visualization-review/1440-basemap.png)、[三维底图](artifacts/visualization-review/1366-basemap-3d.png)；[底图检查记录](artifacts/visualization-review/basemap-review.json)。


### 工作流数据集可视化入口（2026-12-12）

成果确认后追加查看节点，不改变调度与任务状态。53/53 领域测试通过；新增一条集中断言验证精确已确认批次、未确认不回退、三标识匹配、文件哈希及只读性。桌面 Chrome 完成一次联动检查：从旧 V1 所属批次一键进入树木/草地 Mock 文件地图，刷新保持 V1，返回恢复查看节点且无配置抽屉；当前暂停批次不跳旧 V1；文件未就绪及错误 datasetId 不加载无关示例；独立地图保持默认场景。核对来源任务完整序列化内容未变，浏览器无页面异常。

截图及记录：[工作流节点](artifacts/visualization-handoff/workflow.png)、[指定版本地图](artifacts/visualization-handoff/dataset.png)、[未就绪版本](artifacts/visualization-handoff/unready.png)、[检查记录](artifacts/visualization-handoff/review.json)。


### 深圳公开数据默认模板（2026-12-12）

下载深圳公开几何并选取 265 个对象作为统一演示数据，替换默认工作流和植被模板内的简单线条。任务名为“深圳市福田罗湖自然及人文数据集生成任务”。配置预览、冲突检测/处理和正式版本地图沿用相同来源；采样参数、冲突及生成算法仍为模拟，DEM 未接入。

领域测试新增一项集中检查：模板真实河网、来源导入/导出、候选生成、13 条冲突规则、消解、确认及对应的 7 类可视化文件/校验值；另检查改动边界后不复用固定深圳成果。原有测试保留。

`node scripts/verify-shenzhen.mjs` 从界面下载示例文件并导入新任务，查看河流配置地图，实际启动执行、检测 13 项冲突、逐项消解、确认版本、一键进入版本地图及刷新恢复；1440×900 与 1366×768 均实际绘制。新任务只创建一个正式版本，状态已消解，7 类图层就绪；完整流程没有浏览器页面异常，也没有存储配额失败。无日常浏览器数据重置。

截图：[配置预览](artifacts/shenzhen-review/01-river-configuration.png)、[深圳冲突检测](artifacts/shenzhen-review/02-detection.png)、[消解结果](artifacts/shenzhen-review/03-resolution.png)、[版本地图](artifacts/shenzhen-review/04-dataset.png)、[1366 版本地图](artifacts/shenzhen-review/05-dataset-1366.png)。[验收记录](artifacts/shenzhen-review/review.json)。

深圳模板补充验证：54/54 领域测试、类型检查、生产构建及 OpenSpec 严格校验均通过。构建仍有大分包体积提示，本地公开几何使默认数据包增大，未增加前端运行依赖。
