<div align="center">

# 西红柿标签页 · Tomato Tabs

### 会呼吸的光学新标签页与个人效率工作台

融合 Win 11 Acrylic & Mica 光学材质、莫奈壁纸动态取色、二十四节气物理氛围引擎、零防抖 `/` 斜杠指令台、Notion 工作空间集成与 Supabase 云原生同步。

https://github.com/user-attachments/assets/66627637-b57b-4973-8f68-977905b84fd1

<p align="center">
  <a href="https://opensource.org/licenses/Apache-2.0"><img src="https://img.shields.io/badge/License-Apache_2.0-2563EB?style=for-the-badge" alt="Apache 2.0 许可证" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18.3-087EA4?style=for-the-badge&logo=react&logoColor=white" alt="React 18.3" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.7" /></a>
  <a href="https://vitejs.dev/"><img src="https://img.shields.io/badge/Vite-6.2-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6.2" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-3.4-0EA5E9?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3.4" /></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-Enabled-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" /></a>
</p>

<p align="center">
  <a href="https://jiangjiang.cc"><strong>在线演示</strong></a> ·
  <a href="https://jiangjiang.cc/help/"><strong>使用手册</strong></a> ·
  <a href="https://github.com/jiangjianghong/tomato-tab/issues"><strong>报告问题</strong></a> ·
  <a href="https://github.com/jiangjianghong/tomato-tab/issues"><strong>功能建议</strong></a>
</p>

**[ [English](README.md) | 简体中文 ]**

</div>

---

## 目录

- [产品理念](#产品理念)
- [核心能力](#核心能力)
  - [光学界面与莫奈动态取色](#光学界面与莫奈动态取色)
  - [四季节气氛围与表面物理引擎](#四季节气氛围与表面物理引擎)
  - [全能搜索框与斜杠指令台](#全能搜索框与斜杠指令台)
  - [效率套件与云原生底座](#效率套件与云原生底座)
- [斜杠指令与快捷键](#斜杠指令与快捷键)
- [技术栈](#技术栈)
- [系统架构](#系统架构)
  - [全链路架构图](#全链路架构图)
  - [多端同步与缓存协作流程](#多端同步与缓存协作流程)
  - [目录结构](#目录结构)
- [快速开始](#快速开始)
  - [环境要求与安装](#环境要求与安装)
  - [环境变量说明](#环境变量说明)
  - [常用脚本](#常用脚本)
- [部署与 Supabase 配置](#部署与-supabase-配置)
- [演进路线图](#演进路线图)
- [参与贡献](#参与贡献)
- [Star 趋势](#star-趋势)
- [贡献者](#贡献者)
- [许可证](#许可证)

---

## 产品理念

大多数浏览器起始页只是静态的链接网格。**西红柿标签页**把每次打开新标签页的瞬间，打造成一个**克制、顺手、富有生命力的个人数字工作台**——将实时毛玻璃光学、随节气呼吸的物理粒子、毫秒级键盘操作与多端无感同步融为一体。

全站围绕 **60 fps 稳态性能** 进行工程打磨：颜色采样直接复用已解码的壁纸 DOM 元素，鼠标追光仅通过单例 `requestAnimationFrame` 更新指针正下方的单个玻璃元素，拼音词典在首次聚焦搜索框时按需懒加载，云端同步则先比对轻量的 `last_sync` 时间戳再决定是否拉取完整快照。

---

## 核心能力

### 光学界面与莫奈动态取色

- **Win 11 Acrylic & Mica 光学体系** — 离屏生成的浅/深双套微米级磨砂噪点贴图（`acrylicEngine.ts`）搭配指针液态追光高光层，零全屏 `mask-composite` 离屏合成，兼顾通透质感与流畅帧率。
- **莫奈壁纸动态取色** — 在 `36×36` 离屏 Canvas 上对当前壁纸（每日必应高清、自定义上传图片、MP4 动态视频当前帧）进行 24 色相桶 HSL 聚类采样，自动派生浅/深双模强调色、辅助色、亚克力玻璃染色基色与 4 色预览色板并缓存 7 天（`imageColorAnalyzer.ts`）。在外观设置中手动点选色块时，会自动切回手动配色。
- **智能亮度暗角遮罩** — 自动采样时钟与搜索栏背后的中上部区域明暗度，提供「关闭 / 始终 / 智能」三种对比度保护策略。
- **景深视差与 3D 交互** — 帧率无关指数阻尼壁纸视差（搜索聚焦、移动端或弹窗开启时自动停机），卡片支持 `react-parallax-tilt` 3D 倾斜反光，并可自由切换「简约平滑 / 灵动弹簧」动效风格。
- **四模式主题引擎** — 支持跟随系统、始终深色、始终浅色与按时段自动切换（默认 `22:00–06:00`），内置跨午夜时段判定。

### 四季节气氛围与表面物理引擎

- **全年二十四节气自动流转** — 365/366 天无缝衔接，长期挂起标签页支持跨天与恢复可见时自动切换（`solarTerms.ts`）：
  | 季节 | 近似日期区间 | 匹配氛围 |
  | :--- | :--- | :--- |
  | 春季 | 2 月 5 日 – 5 月 4 日 | 樱花飘落 (`cherry`) |
  | 夏季 | 5 月 5 日 – 8 月 6 日 | 萤火微光 (`firefly`) |
  | 秋季 | 8 月 7 日 – 11 月 6 日 | 落叶纷飞 (`leaf`) |
  | 冬季 | 11 月 7 日 – 2 月 4 日 | 雪花飘落 (`snow`) |
- **UI 表面物理交互引擎** — 雪花、樱花花瓣与落叶会在搜索框及书签卡片顶边自然落点、堆叠停驻（`atmosphereSurfacePhysics.ts`），并真实响应搜索框弹簧伸缩、打字微震、卡片 3D 倾斜滑落、按压抖落与拖拽甩空。
- **时间慢放彩蛋** — 在主页空白区域按住鼠标左键，全部氛围粒子平滑减速至 10% 慢动作；松手即刻恢复。
- **平滑交接与智能暂停** — 切换氛围时旧粒子加速退场、新粒子渐入补满；打开弹窗或设置时自动暂停重绘以节省 GPU 资源。

### 全能搜索框与斜杠指令台

- **全拼 / 首字母 / 模糊拼音检索** — 基于按需懒加载的 `pinyin-pro`（`pinyinLoader.ts`），同时检索书签卡片、Notion 工作空间条目与 AI 助手（如输入 `bd` 直达百度），支持标签、域名、备注与编辑距离模糊加权。
- **极光 AI 直达卡片** — 内置 9 大旗舰 AI 入口（ChatGPT、Gemini、DeepSeek、Kimi、Grok、Claude、Xiaomi MiMo、智谱清言、通义千问），支持极光光学联想卡片、拖拽自定义排序及圆形环绕 / 网格下拉两种展开样式。
- **多搜索引擎与 URL 直达** — 支持启停内置搜索引擎与自定义 `{query}` 模板（自动解析域名图标），按 `Tab` 伴随彩带粒子切换引擎；输入域名、`IP` 或 `localhost:端口` 自动识别为直达链接。
- **零防抖 `/` 斜杠指令菜单** — 普通搜索词（如输入「工作空间」「设置」「番茄」）彻底回归正常搜索，不再被误拦截；输入 `/` 即可零防抖唤起指令面板（`searchCommands.ts`），支持中英文/别名/拼音模糊筛选、`Tab` 补全、子指令展开与无匹配回退搜索。

### 效率套件与云原生底座

- **Notion 工作空间** — 独立的桌面级模态窗，提供左侧分类导航轨、卡片 / 列表双视图、全键盘导航、图标缓存以及基于 `notion-proxy` Edge Function 的跨域代理同步。
- **时钟与打工人倒计时** — 可独立组合年、月、日、星期与精确秒数，悬停时间区域即可查看距离午休或下班的实时倒计时。
- **横线信纸风待办（TODO）** — 点击时间数字或输入 `/todo` 即可唤起，支持最多 30 条未完成任务、楷体记事本式多行编辑，以及勾选完成时的彩色粒子抛射庆祝效果。
- **每日诗词与年度使用报告** — 搜索框聚焦时淡入的一言（Hitokoto）古诗词（本地 30 分钟缓存 + 离线兜底）；内置全屏滚屏叙事 `AnnualReport`，呈现相遇日期、连续天数、最常访问站点、24 小时活跃高峰与搜索总量。
- **多级缓存与 PWA 离线就绪** — 内存 + IndexedDB 双层缓存图标与壁纸，内置离线状态横幅；Service Worker 版本号由构建脚本自动注入 Git SHA，并与壁纸缓存解耦，发版不丢壁纸。
- **完整 `/admin` 管理控制台** — 由数据库 `user_profiles.role` 字段严格鉴权（`user` / `admin` / `super_admin`），提供数据看板、用户管理（封禁/解封）、活跃分析、Realtime 在线监控、公告发布、审计日志与系统健康检测。管理员仅能查看聚合统计，无法访问用户个人书签数据。

---

## 斜杠指令与快捷键

### `/` 斜杠指令速查

| 指令 | 别名示例 | 功能说明 |
| :--- | :--- | :--- |
| `/todo` | `/td`、`/待办` | 打开待办清单弹窗 |
| `/todo <内容>` | `/todo 买牛奶`、`/待办:<内容>` | 无需打开弹窗，回车直接添加一条待办 |
| `/workspace` | `/ws`、`/work`、`/工作空间` | 打开 Notion 工作空间面板 |
| `/settings` | `/set`、`/config`、`/设置` | 打开系统设置面板 |
| `/theme` | `/dark`、`/light`、`/主题` | 切换深浅模式，支持子参数 `dark` / `light` / `system` |
| `/monet` | `/color`、`/palette`、`/莫奈` | 开启 / 关闭莫奈壁纸动态取色 |
| `/atmosphere` | `/atmos`、`/fx`、`/雪花`、`/樱花` | 切换氛围：`auto` · `snow` · `cherry` · `leaf` · `firefly` · `off` |
| `/sync` | `/cloud`、`/同步` | 立即触发一次云端数据同步 |
| `/rain` | `/tomato`、`/番茄雨` | 触发番茄雨解压彩蛋 |
| `/help` | `/doc`、`/guide`、`/帮助` | 打开完整使用文档（`/help/`） |
| `/me` | `/author`、`/developer`、`/作者` | 查看开发者信息（`/me/`） |

### 快捷键与手势

| 按键 / 手势 | 生效场景 | 功能 |
| :--- | :--- | :--- |
| `Space` | 全局（非输入态） | 聚焦搜索框（空输入时再按一次取消聚焦） |
| `Tab` | 搜索框（`/` 指令模式） | 补全当前高亮指令 |
| `Tab` | 全局 / 搜索框（常规模式） | 切换至下一个已启用的搜索引擎 |
| `↑` / `↓` | 搜索下拉 / 设置面板 | 切换候选项或左侧设置分组 |
| `Enter` | 搜索框 | 执行指令、打开选中卡片/链接或发起搜索 |
| `Esc` | 任意下拉 / 弹窗 | 收起建议、清空搜索或关闭当前窗口 |
| 按住鼠标左键 | 主页空白区域 | 氛围粒子进入 10% 慢动作模式 |

---

## 技术栈

| 分层 | 核心技术 |
| :--- | :--- |
| **框架与构建** | React 18.3 · TypeScript 5.7 · Vite 6.2 · `vite-tsconfig-paths` |
| **样式与动效** | Tailwind CSS 3.4 · Win 11 Acrylic/Mica CSS · Framer Motion 12 · `react-parallax-tilt` |
| **交互与检索** | React DnD (HTML5 Backend) · `pinyin-pro`（按需懒加载）· Sonner |
| **路由与状态** | React Router DOM 7 · 分层 React Context（`Transparency`、`SearchEngine`、`Workspace`、`Auth`、`Sync`、`Admin`、`UserProfile`） |
| **后端与边缘计算** | Supabase JS 2 · PostgreSQL + RLS · Realtime · Storage · Deno Edge Functions |
| **工程质量与部署** | ESLint 9 · TypeScript（`tsc --noEmit`）· Prettier · GitHub Actions → GitHub Pages |

---

## 系统架构

### 全链路架构图

```mermaid
flowchart TD
    User(["用户浏览器"]) -->|HTTPS| CDN["CDN / GitHub Pages / Vercel"]
    CDN --> App["React 18 SPA (Vite 6)"]

    subgraph Client["客户端运行时"]
        App --> Contexts["React Context 状态层"]
        App --> Optics["光学与物理引擎\n(Acrylic / 莫奈取色 / 表面物理)"]
        App --> Palette["全能搜索框与 / 指令台\n(懒加载拼音 + AI 直达)"]
        Contexts --> Cache["多级本地缓存\n(Memory + IndexedDB + LocalStorage)"]
        Cache --> SW["离线优先 Service Worker\n(壁纸缓存与发版解耦)"]
    end

    subgraph Backend["Supabase 后端平台"]
        App --> SupaClient["supabase-js 客户端"]
        SupaClient --> Auth["Supabase Auth (邮箱 / OAuth)"]
        SupaClient --> PG[("PostgreSQL + 行级安全 RLS")]
        SupaClient --> RT["Supabase Realtime"]
        SupaClient --> Edge["Edge Functions (Deno)\nfavicon · wallpaper · notion-proxy · delete-user"]
    end
```

### 多端同步与缓存协作流程

```mermaid
sequenceDiagram
    participant TabA as 标签页 A
    participant Local as LocalStorage / IndexedDB
    participant BC as BroadcastChannel
    participant Supa as Supabase (PG + Realtime)
    participant TabB as 标签页 B

    TabA->>Local: 乐观更新本地数据
    TabA->>Supa: 防抖上行同步 (autoSyncInterval)
    Supa-->>TabA: 持久化并返回最新 last_sync
    TabA->>BC: 同源跨标签页零网络广播
    BC-->>TabB: 秒级刷新另一标签页状态
    Supa-->>TabB: Realtime 推送（仅前台可见且在线时连接）
    Note over TabB,Supa: 登录或切回前台时先探测轻量 last_sync，<br/>未变化则跳过全量 JSON 下载
```

### 目录结构

```text
tomato-tab/
├── .github/workflows/deploy.yml   # 自动升版、注入 SW 哈希并发布 GitHub Pages
├── public/                        # PWA manifest、Service Worker (sw.js)、图标与 /help 手册
├── scripts/
│   ├── run-lint.cjs               # 跨平台 ESLint 执行脚本
│   ├── update-sw-version.js       # 将 Git SHA 同步写入 sw.js 与 swConfig.ts
│   └── update-version.cjs         # 自动递增补丁版本号
├── src/
│   ├── components/
│   │   ├── Admin/                 # /admin 数据看板、用户、实时监控、审计日志与系统健康
│   │   ├── effects/               # 雪花、落叶、樱花、萤火、番茄雨与表面物理引擎
│   │   ├── SearchEngineManager/   # 内置 / 自定义搜索引擎管理
│   │   ├── Settings/              # 设置中心壳层与 8 个模块化配置面板
│   │   ├── Workspace/             # Notion 数据库弹窗（侧边栏、卡片/列表双视图、键盘导航）
│   │   ├── AnimatedCat.tsx        # 彩蛋动画小猫
│   │   ├── AnnualReport.tsx       # 滚屏式年度使用报告
│   │   ├── PoemDisplay.tsx        # 一言每日诗词组件（带缓存与离线兜底）
│   │   ├── SearchBar.tsx          # Omnibox、极光 AI 直达与 `/` 斜杠指令 UI
│   │   ├── TimeDisplay.tsx        # 时钟、日期字段组合与午休/下班倒计时
│   │   ├── TodoModal.tsx          # 横线信纸风 TODO 弹窗与完成庆祝粒子
│   │   └── WebsiteCard.tsx        # 3D 倾斜亚克力书签卡片（支持拖拽排序）
│   ├── contexts/                  # Auth、Sync、Transparency、SearchEngine、Workspace、Admin、Profile
│   ├── hooks/                     # 云同步、备份导入导出、懒加载图标、统计与响应式布局 Hooks
│   ├── lib/                       # acrylicEngine、searchCommands、supabaseSync、dataValidator 等
│   ├── pages/                     # Home、Settings、Admin、AuthCallback、ResetPassword、NotFound
│   ├── styles/acrylic.css         # Win 11 Acrylic/Mica 与莫奈 CSS 变量设计体系
│   ├── types/                     # SearchEngine 与 Settings 类型定义
│   └── utils/                     # imageColorAnalyzer（暗角 + 莫奈取色）、solarTerms、lazyComponents
├── supabase/
│   ├── functions/                 # favicon-service、wallpaper-service、notion-proxy、delete-user
│   └── migrations/                # 按时间排序的 PostgreSQL 增量迁移（与远端对齐）
├── supabase_deploy.sql            # 一键全量数据库初始化脚本
└── vite.config.ts                 # Vite 构建与分包配置
```

---

## 快速开始

### 环境要求与安装

- **Node.js** `>= 18.0.0`
- **pnpm** `>= 8.0.0`（推荐）

```bash
# 1. 克隆仓库
git clone https://github.com/jiangjianghong/tomato-tab.git
cd tomato-tab

# 2. 安装依赖
pnpm install

# 3. 配置环境变量
cp .env.example .env

# 4. 启动本地开发服务器（http://localhost:3000）
pnpm dev
```

### 环境变量说明

| 变量名 | 是否必填 | 说明 |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | 云同步必填 | 你的 Supabase 项目 URL |
| `VITE_SUPABASE_ANON_KEY` | 云同步必填 | Supabase 公开 Anon / Publishable Key（依赖 RLS 保障数据安全） |
| `VITE_SITE_URL` | 可选 | 站点规范域名（如 `https://jiangjiang.cc`） |

> 即使不配置 Supabase，仍可完整使用本地书签管理、莫奈壁纸取色、`/` 斜杠指令、待办清单以及 JSON 导入导出备份。

### 常用脚本

| 命令 | 说明 |
| :--- | :--- |
| `pnpm dev` | 启动 Vite 开发服务器（端口 `3000`） |
| `pnpm run build` | 清理 `dist/`、更新 SW 版本哈希、构建前端并拷贝元数据 |
| `pnpm run build:client` | 仅执行 Vite 生产构建 |
| `pnpm run update-sw-version` | 将当前 Git commit SHA 写入 `public/sw.js` 与 `src/lib/swConfig.ts` |
| `pnpm run lint` | 跨平台运行 ESLint 静态检查 |
| `npx tsc --noEmit` | 执行严格 TypeScript 类型检查 |

---

## 部署与 Supabase 配置

<details>
<summary><b>1. GitHub Pages 自动化部署</b></summary>

1. Fork 本仓库，进入 **Settings → Pages**。
2. 在 **Build and deployment → Source** 中选择 **GitHub Actions**。
3. 进入 **Settings → Secrets and variables → Actions** 添加密钥：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. 推送代码到 `main`（或在 **Actions** 手动触发）。工作流 [deploy.yml](.github/workflows/deploy.yml) 会自动递增补丁版本、注入 SW 哈希、构建并部署。

> 若部署在子路径（如 `username.github.io/repo-name`），请将 `vite.config.ts` 中的 `base: '/'` 改为 `base: '/repo-name/'`。

</details>

<details>
<summary><b>2. Vercel 零配置部署</b></summary>

1. 在 Vercel 点击 **Add New → Project** 并导入你 Fork 的仓库。
2. 在环境变量中填入 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`。
3. 点击 **Deploy** 即可完成部署。

</details>

<details>
<summary><b>3. Supabase 数据库初始化 / 升级</b></summary>

- **全新部署**：复制 [supabase_deploy.sql](supabase_deploy.sql) 全文到 **Supabase SQL Editor** 并执行，将一次性创建全部表结构（含 `monet_color_enabled` 列）、RLS 安全策略与存储桶。
- **已有项目增量升级**：按时间顺序执行 `supabase/migrations/` 下的迁移 SQL（最新为 `20261221024918_add_monet_color_enabled.sql`）。

</details>

<details>
<summary><b>4. 部署 Edge Functions（可选）</b></summary>

```bash
supabase functions deploy favicon-service --no-verify-jwt
supabase functions deploy wallpaper-service --no-verify-jwt
supabase functions deploy notion-proxy --no-verify-jwt
supabase functions deploy delete-user
```

</details>

<details>
<summary><b>5. 启用 <code>/admin</code> 管理后台（可选）</b></summary>

管理员权限完全由数据库 `user_profiles.role` 列控制（`user` / `admin` / `super_admin`），无需前端额外配置：

```sql
UPDATE public.user_profiles
SET role = 'super_admin'
WHERE email = 'your-admin@example.com';
```

登录后访问 `/admin` 即可使用。后台仅展示聚合统计与系统健康指标，严禁读取用户个人书签列表。

</details>

---

## 演进路线图

- [x] **v0.1 – v0.2**：每日必应壁纸、3D 亚克力书签卡片、账号认证与 Supabase 云同步、Notion 工作空间、PWA 离线支持
- [x] **v0.3**：Win 11 Acrylic/Mica 光学引擎、四季节气表面物理氛围（春樱 · 夏萤 · 秋叶 · 冬雪）、莫奈壁纸动态取色、零防抖 `/` 斜杠指令台、自定义搜索引擎、全新设置中心与 `/admin` 管理后台
- [ ] **近期规划**：内置番茄专注钟与 Web Audio 氛围白噪音（联动当前季节特效）
- [ ] **近期规划**：待办云同步 + 灵感草稿纸分页，支持 Chrome/Edge `bookmarks.html` 一键导入
- [ ] **远期规划**：Chrome / Edge Manifest V3 浏览器扩展壳与只读仪表盘分享页（`/s/:slug`）

---

## 参与贡献

欢迎提交 Issue 或 Pull Request！在开始贡献前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

1. Fork 本项目
2. 创建特性分支（`git checkout -b feat/amazing-feature`）
3. 提交修改（`git commit -m 'feat: add amazing feature'`）
4. 推送分支（`git push origin feat/amazing-feature`）
5. 开启 Pull Request

---

## Star 趋势

<a href="https://star-history.com/#jiangjianghong/tomato-tab&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date" />
  </picture>
</a>

## 贡献者

<a href="https://github.com/jiangjianghong/tomato-tab/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jiangjianghong/tomato-tab" alt="Contributors" />
</a>

---

## 许可证

基于 **Apache 2.0 许可证** 分发，详见 [LICENSE](LICENSE)。

<div align="center">

Created with ❤️ by **[Jiang](https://github.com/jiangjianghong)**

[博客](https://jiangjiang.cc/blog) · [在线演示](https://jiangjiang.cc) · [邮箱](mailto:contact@jiangjiang.cc)

</div>
