# Waymark Desk

面向开发者与技术学习者的个人学习路线管理平台。采用本地优先（Local-First）架构，单用户、纯前端 SPA，无需账号与后端服务，学习数据保存在浏览器 IndexedDB 中。

围绕「路线规划 → 阶段拆解 → 任务打卡 → 自动统计 → 笔记与成果沉淀」打通个人学习闭环，帮助你清晰回答三个问题：

- 我正在学习什么？
- 我目前完成了多少？
- 接下来应该做什么？

## 功能规划

### M1（P0 核心闭环）

- **学习总览 Dashboard**：活跃路线数、总有效任务数、已完成任务数、总体完成率、近期任务打卡、最近完成、备份提醒。
- **学习路线管理**：多路线 CRUD、状态管理（进行中 / 已完成 / 归档）。
- **阶段管理**：阶段 CRUD、目标 / 交付物 / 验收标准、上下移排序、阶段进度。
- **任务管理**：回车快速创建任务、4 种状态切换、优先级、上下移排序、全局任务详情抽屉。
- **自动进度统计**：阶段与路线完成率由任务状态自动计算，排除 skipped 任务，不提供手动修改。
- **冷启动辅助**：首次访问预置示例路线、AI Prompt 模板复制、树形 JSON 快捷导入。
- **数据管理**：全量 JSON 导出 / 校验导入、S3 兼容存储云同步（用户自配）、手机配对二维码（扫码免手输 S3 配置）、清空重置、示例重置。

### M2（P1 体验增强）

- [x] Markdown 学习笔记（关联阶段 / 任务，`@uiw/react-md-editor` 中文工具栏 + 明暗主题）
- [x] 参考资料链接管理（文档 / 教程 / GitHub / 其他，自动补全协议与外链跳转）
- [x] 项目成果卡片（名称、图片、链接，本地图片自动压缩至最长边 ≤ 800px 且 ≤ 200KB）
- [x] 计划日期与逾期统计（任务抽屉计划完成日期、阶段计划日期与逾期高亮）
- [x] ECharts 学习趋势与多路线对比图表（按需引入 `echarts/core`，适配明暗主题）
- [x] Playwright E2E 测试（核心主流程、异常边界兜底、移动端冒烟、S3 云同步、手机配对）
- [x] S3 云同步（用户自配 AWS S3 / R2 / MinIO，手动上传全量快照、从云端恢复，ETag 冲突提示）
- [x] 手机配对（电脑端生成 6 位配对码加密的二维码，手机扫码免手输配置恢复；单写端约定：手机端写入独立 `mobile/` 目录；覆盖本地数据前自动写入 `pre-restore-*` 云端历史快照）

暂不开发（P2）：账号登录、多人协作、AI 自动生成路线、消息推送、插件市场等。

## 技术栈

| 类别 | 技术 |
|---|---|
| 框架与语言 | React 19 + TypeScript（strict） |
| 构建工具 | Vite |
| 样式与 UI | Tailwind CSS v4 + shadcn/ui + lucide-react |
| 路由 | React Router |
| 本地持久化 | Dexie.js + IndexedDB + dexie-react-hooks |
| UI 状态管理 | Zustand（仅存纯内存 UI 状态） |
| 表单与校验 | React Hook Form + Zod |
| Markdown 编辑 | @uiw/react-md-editor（中文工具栏，跟随明暗主题） |
| 图表 | ECharts（按需引入 `echarts/core`，仅统计页打包柱状图 / 环形图） |
| 测试 | Vitest（单元测试）+ Playwright（E2E） |

## 快速开始

```bash
pnpm install      # 安装依赖
pnpm dev          # 启动开发服务器
pnpm build        # 生产构建（含类型检查）
pnpm start        # 构建并启动生产预览（监听 PORT，默认 3000）
pnpm typecheck    # TypeScript 严格检查
pnpm test         # 运行 Vitest 单元测试
pnpm test:e2e     # 构建后运行 Playwright E2E（首次需 pnpm exec playwright install chromium）
```

## 项目结构

```text
src/
├── app/                    # 路由、全局 Provider、AppLayout
├── modules/                # 业务模块页面与组件
│   ├── dashboard/
│   ├── roadmaps/
│   ├── notes/              # Markdown 笔记与编辑器
│   ├── resources/          # 参考资料管理
│   ├── projects/           # 项目成果卡片
│   ├── statistics/         # 学习统计页与 ECharts 图表组件
│   └── data-management/
├── components/ui/          # shadcn/ui 基础组件
├── components/common/      # 通用组件（ErrorBoundary、确认弹窗、空状态、徽标）
├── components/charts/      # ECharts 封装（初始化、ResizeObserver、销毁）
├── database/
│   ├── db.ts               # Dexie 数据库与索引
│   ├── seed.ts             # 首次启动示例数据
│   ├── storage-health.ts   # 启动时 IndexedDB 可用性探测与降级信息
│   └── repositories/       # 数据访问层（CRUD / 级联删除 / 排序）
├── services/               # 纯 TypeScript 业务逻辑（进度、逾期、统计聚合、导入导出、S3 同步、配对加密）
├── stores/                 # Zustand（仅 UI 状态）
├── types/                  # 实体接口与 Zod Schema
├── hooks/                  # useLiveQuery 封装
└── utils/                  # 通用工具函数（含错误文案映射 errors.ts、S3 配置安全存储 sync-storage.ts）
tests/e2e/                  # Playwright 端到端测试（核心主流程 / 异常兜底 / 移动端 / S3 云同步 / 手机配对）
```

## 架构约定

- **单一数据源**：业务数据只存于 IndexedDB，通过 `useLiveQuery` 响应式读取，禁止镜像到 Zustand。
- **写入统一走 Repository**：`src/database/repositories/*.repo.ts` 是唯一直接操作 `db` 的层。
- **级联删除事务化**：删除 Roadmap / Phase / Task 均在 Dexie 事务内清理关联的 Note、Resource、Project。
- **纯函数服务**：`progress.service.ts`、`time.service.ts`、`statistics.service.ts`、`import-export.service.ts` 与 `s3-sync.service.ts` 不依赖 React 或 DOM，便于单元测试。
- **S3 云同步**：浏览器直连 S3 兼容存储（`aws4fetch` 做 SigV4 签名），手动上传 `<prefix>/latest.json` 并保留 `history/` 快照；上传前用 ETag（`If-Match`）与云端 `exportedAt` 判定冲突，不静默覆盖；恢复前用 Zod 校验并二次确认；密钥默认存 localStorage，可切换为仅 sessionStorage。
- **手机配对与单写端**：电脑端把 S3 配置用 6 位配对码（PBKDF2-SHA256 + AES-GCM，WebCrypto）加密进 `/pair#p=<token>` 二维码，token 放 hash 不发送到服务端，手机端本地解密后以 `companion` 角色保存；单写端约定下手机端上传写入 `<prefix>/mobile/latest.json` 与 `mobile/history/`，不覆盖电脑端备份；所有覆盖本地数据的恢复操作前都会自动把本机现有数据上传为 `pre-restore-*.json` 历史快照，备份失败会再次确认；`/pair` 为独立路由，不显示侧边栏，配对成功后清除地址栏 token。
- **进度规则**：有效任务排除 skipped；有效任务数为 0 时完成率返回 0。
- **任务完成时间**：状态切换为 done 时自动写入 `completedAt`，离开 done 时清空。
- **逾期口径**：仅 `todo` / `doing` 且 `plannedDate` 早于本地今天的任务算逾期；统计与 Dashboard 一致，排除已归档路线。
- **异常兜底**：启动时探测 IndexedDB 可用性，不可用直接展示降级页；渲染异常与懒加载分包失败由全局 / 页面级 `ErrorBoundary` 接管；存储类异常经 `utils/errors.ts` 映射为中文指引，UI 操作 `try/catch + toast`，未捕获的存储拒绝由全局监听兜底；成果图片上传前拦截类型不符与超过 20MB 的文件。

## 部署（静态托管）

`pnpm build` 产出纯静态 `dist/`。项目使用 history 路由（`createBrowserRouter`），已内置各平台的 SPA 子路由刷新兜底，直接访问或刷新 `/statistics`、`/roadmaps/:roadmapId`、`/data` 等子路由不会 404：

| 托管平台 | 兜底方式 | 仓库位置 |
|---|---|---|
| Cloudflare Pages / Netlify | `_redirects`：`/* /index.html 200` | `public/_redirects`（构建时复制到 `dist/`） |
| Vercel | `rewrites` 将非 `assets/` 路径重写到 `/index.html` | `vercel.json` |
| GitHub Pages 等纯静态托管 | 构建时复制 `index.html` 为 `404.html` | `vite.config.ts` 的 `spaFallback404` 插件 |
| Nginx / 宝塔 | `try_files $uri $uri/ /index.html;` | `deploy/nginx.conf` |

- 部署到子路径（如 GitHub Pages 项目站点 `https://<user>.github.io/waymark-desk/`）时，需将 Vite 的 `base` 设为该前缀，否则 `/assets/*` 会 404。
- 构建后 `dist/` 应包含 `_redirects` 与内容一致的 `404.html`；`tests/e2e/spa-fallback.spec.ts` 覆盖了子路由直接访问 / 刷新与构建产物检查。

## 当前状态

- [x] M1 Week 1：工程基建、UI 组件底座、路由与布局、主题切换、数据模型、Dexie 与 Repository、Seed 示例数据、进度计算服务与单测
- [x] M1 Week 2：Hooks 封装、Dashboard、路线与阶段管理
- [x] M1 Week 3：任务交互、全局 TaskSheet、数据导入导出与 AI 辅助
- [x] M2 Week 4：Markdown 学习笔记、参考资料管理与项目成果卡片
- [x] M2 Week 5：计划日期与逾期统计、ECharts 学习统计页、响应式与交互打磨
- [x] M2 Week 6：Playwright E2E 测试、异常边界兜底与全量验收（MVP v1.0）