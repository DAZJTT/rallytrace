# RallyTrace 移动端 UI 开发 Prompt（项目专属）

> 本 Prompt 基于当前 `rallytrace/` 真实代码、真实路由、真实组件、真实 Design Tokens 生成，可直接交给 TRAE 执行移动端 UI 与交互适配。
> 本轮只生成 Prompt，不修改任何代码。

---

## 一、项目和任务定义

### 1.1 当前项目

**RallyTrace** —— 浏览器端网球正手训练分析工具。
- 仓库目录：`/Users/zijiandai/Desktop/TennisUP_trae/rallytrace`
- 技术栈：React 18 + TypeScript + Vite 5 + React Router v6 + MediaPipe `@mediapipe/tasks-vision` + zod
- 部署形态：纯前端 SPA，无后端；视频在浏览器本地用 MediaPipe PoseLandmarker 处理，AI 解读走 DeepSeek（可选，缺省回退规则模板）
- 数据：seed 数据 `src/data/seed/rallytrace_sessions.json` + `pose_replay_template.json`；上传视频结果存 `sessionStorage`，原始视频文件存内存 `Map`（`videoStore.ts`），训练重点存 `localStorage`（`trainingFocusStore.ts`）
- 入口：`src/main.tsx` → `src/App.tsx` 定义 7 条路由

### 1.2 核心使用场景

固定机位（后侧 45° 或正侧面）拍摄单人正手训练视频 → 浏览器本地提取骨架、检测击球、计算 12 项二维代理指标 → 与历史 session 做个人纵向对比 → 生成训练重点闭环 → 跨 session 趋势追踪。**仅做同一个人纵向比较，不与职业对标，不输出球速/旋转/拍面角/真实三维测量。**

### 1.3 当前已有主要页面与复杂界面类型

| 路由 | 页面文件 | 界面类型 | 复杂度 |
| --- | --- | --- | --- |
| `/` | `HomePage.tsx` | 运动杂志排版首页（Hero + 4 步骤网格 + 4 卡片网格 + 2 列科学边界） | 中 |
| `/setup` | `SetupGuide.tsx` | 拍摄引导（4 步骤列表 + 实时摄像头校准 + 注意事项） | 高（含 getUserMedia） |
| `/upload` | `UploadPage.tsx` | 视频上传（拖拽区 + 拍摄角度选择 + 处理进度） | 中 |
| `/session/:sessionId` | `SessionWorkspace.tsx` | **三栏工作台**：Session 切换 + 质量 + 训练重点 + StrokeList/PoseReplay \| MetricCard/ForehandChecklist/AI 教练 + 4 列概览 + 趋势/一致性切换 | **最高** |
| `/compare` | `ComparePage.tsx` | 前后对比（2 列指标卡 + 5 列技术要点 + 骨架叠加 + 3 列证据 + 训练卡） | 高 |
| `/training-card` | `TrainingCardPage.tsx` | 训练卡（今日 3 件事 + 4 列元数据 + 3 列证据 + AI 聊天） | 高（含 textarea 聊天） |
| `/timeline` | `TimelinePage.tsx` | 训练日历（4 列概览 + 2 列前后对比 + 指标切换器 + 大图 + 2 列小图网格 + 训练记录列表） | 高（含 SVG 折线 + 可点击数据点） |

### 1.4 本次任务边界

- **只做移动端 UI 与交互适配**：响应式布局、触控交互、移动端组件 Variant、横竖屏、浏览器兼容、性能、无障碍。
- **不修改业务逻辑、算法、数据结构、接口语义、产品功能**：以下文件/目录禁止改业务逻辑——`src/services/`（`forehandAnalysis.ts`、`metrics.ts`、`metricsCalculator.ts`、`personalBaseline.ts`、`poseExtraction.ts`、`strokeDetection.ts`、`training.ts`、`comparison.ts`、`evidence.ts`、`aiExplanation.ts`、`videoProcessor.ts`、`videoStore.ts`、`samplePoseCache.ts`、`trainingFocusStore.ts`）、`src/data/`、`src/hooks/`、`src/config/`。
- **不删除功能规避适配**：7 条路由全部保留，所有按钮/状态/数据展示保留。
- **不创建与桌面端脱节的独立 Demo**：不复制 `ui-demos/` 风格。
- **不复制一套完整移动端业务代码**：禁止 `HomeMobilePage.tsx` 这类整页复制。
- **不改变产品视觉风格**：保持 Athletic Neo-Brutalism（深色顶栏 + 荧光黄绿 + 奶油白底 + 硬边框 + 偏移阴影 + 等宽数据）。

---

## 二、当前 Web UI 继承规则

移动端必须与当前 Web 端保持同一品牌人格。以下提取自 `rallytrace/src/styles/tokens.css` 真实定义，**移动端必须复用，不得重新定义**。

### 2.1 品牌色与状态色（必须复用）

| Token | 值 | 用途 |
| --- | --- | --- |
| `--color-brand` | `#ccff00` | 酸性黄绿，核心强调（高强度，禁止大面积铺满） |
| `--color-brand-hover` / `--color-brand-active` | `#b8e600` / `#a3cc00` | hover/active 加深 |
| `--color-brand-fg` | `#0f172a` | 荧光色上的文字（深色保证对比度） |
| `--color-brand-soft` | `rgba(204,255,0,0.12)` | 荧光软背景 |
| `--color-cobalt` | `#2563eb` | 钴蓝：对比数据/基线 |
| `--color-coral` | `#ff5a36` | 珊瑚橙红：训练提醒/差异标注 |
| `--color-violet` | `#7c3aed` | 紫色：次级重点 |
| `--color-bg-primary` | `#f7f5ef` | 偏暖奶油白主背景（含极淡网球场点阵纹理） |
| `--color-text-primary` | `#0f172a` | 近黑主文字 |
| `--color-surface-primary` | `#ffffff` | 卡片白底 |
| `--color-surface-inset` | `#e8e4d8` | 凹陷区/输入框背景 |
| `--status-success/warning/danger/info/neutral` | `#059669` / `#d97706` / `#dc2626` / `#2563eb` / `#64748b` | 状态语义色（每色含 `-bg`/`-border`/`-fg`） |
| `--confidence-high/medium/low` | `#059669` / `#d97706` / `#94a3b8` | AI 置信度分级 |
| `--video-bg` / `--video-surface` | `#0a0e1a` / `#131829` | 视频区深色近黑背景 |
| `--chart-*` | 见 tokens.css | 色盲友好高对比图表色板 |

### 2.2 字体与字号体系（必须复用）

- 字体族：`--font-display` / `--font-body` = `Inter, PingFang SC, Hiragino Sans GB, Microsoft YaHei, system-ui`；`--font-mono` = `JetBrains Mono, SF Mono`
- 字号：`--text-display-2xl(48)` / `display-xl(36)` / `display-lg(28)` / `heading-xl(24)` / `heading-lg(20)` / `heading-md(16)` / `heading-sm(14)` / `body-lg(16)` / `body-md(14)` / `body-sm(12)` / `label-lg(13)` / `label-md(11)` / `label-sm(10)` / `caption(10)` / `data-2xl(36)` / `data-xl(28)` / `data-lg(22)` / `data-md(16)`
- 字重：`regular(400)` / `medium(500)` / `semibold(600)` / `bold(700)` / `black(900)`
- 行高：`tight(1.1)` / `snug(1.3)` / `normal(1.5)` / `relaxed(1.7)`
- 字间距：`tight(-0.02em)` / `normal(0)` / `wide(0.04em)` / `wider(0.08em)`

### 2.3 排版语言

- 标题用 `--font-display` + `weight-black` + `text-transform: uppercase` + `letter-spacing: tracking-wide/tight`
- 数据用 `--font-mono` + `font-variant-numeric: tabular-nums` + `font-feature-settings: 'tnum'`（记分牌风格）
- 章节标题用黑底荧光色块（`background: --color-text-primary; color: --color-brand`）
- 标签全大写 + `tracking-wide`

### 2.4 间距体系（必须复用，4px 基础）

`--space-3xs(2)` / `2xs(4)` / `xs(6)` / `sm(8)` / `md(12)` / `lg(16)` / `xl(24)` / `2xl(32)` / `3xl(48)` / `4xl(64)`

### 2.5 圆角 / 边框 / 阴影 / 动效

- 圆角：`--radius-none(0)` / `xs(2)` / `sm(4)` / `md(6)` / `lg(8)` / `pill(9999)`。新粗野主义以 `xs/sm` 为主，禁止大圆角。
- 边框：`--border-thin(1)` / `default(2)` / `strong(3)` / `emphasis(4)`，颜色用 `--color-border-primary(#0f172a)`
- 阴影：偏移硬阴影 `--shadow-offset-xs(2,2)` ~ `xl(8,8)`，方向统一右下；`--shadow-pressed(0,0)`；`--shadow-focus(0 0 0 3px brand)` 用于焦点
- 动效：`--motion-fast(100ms)` / `default(180ms)` / `slow(280ms)`；缓动 `--ease-out` / `--ease-in-out` / `--ease-spring`。风格直接、有力，无缓慢弹性。

### 2.6 图标风格

- 内联 SVG 图标，`stroke="currentColor"`，`stroke-width="2.5"`，无填充（见 `HomePage.tsx` Icons 对象：pin/search/chart/compare/target/camera/upload/warning）
- Logo mark：圆 + 两条虚线弧（`Layout.tsx` 内联 SVG）
- 禁止使用 emoji 作为功能图标（`SetupGuide.tsx` 步骤里残留 📐👤📱、`VideoUploader.tsx` 残留 📹📁 属历史遗留，移动端适配时一并替换为 SVG，但不得改变步骤语义和文案）

### 2.7 页面布局风格

- 顶部 sticky 深色导航栏（`--color-text-primary` 底 + 荧光 active 下划线）
- 内容区 `max-width: 1280px` 居中，padding `--page-padding-x/y`
- 卡片语言：`border: --border-strong solid --color-border-primary` + `box-shadow: --shadow-offset-md` + `border-radius: --radius-sm` + hover `translate(-1px,-1px)` + shadow 加深
- 视频区独立深色 token 体系（`--video-bg` 近黑）

### 2.8 数据可视化风格

- 高对比、色盲友好、不依赖透明度
- 当前数据用 `--chart-current(brand 荧光)` + `--chart-current-stroke(深色描边保证可见)`
- 基线用 `--chart-baseline(钴蓝)`，目标区用 `--chart-target(紫)`
- SVG 折线统一 `vectorEffect="non-scaling-stroke"` 保证线宽不被各向异性缩放拉变形
- 数据点用 HTML `<button>` 叠加在 SVG 上（圆形不随缩放变形，且可点击/可聚焦）

---

## 三、共享 Design System

### 3.1 复用规则

- **复用现有 Design Tokens**：颜色、字体、间距、圆角、边框、阴影、动效、Z-index、视频区、图表色板、无障碍 token 一律复用 `tokens.css`，不得新建第二套颜色体系。
- **仅补充移动端缺失 token**：在 `tokens.css` 的 `:root` 内追加以下移动端 token（不删除现有 token，不动旧 token 兼容映射）。

### 3.2 必须补充的移动端 Token

```css
/* 在 tokens.css :root 内追加 —— Mobile Tokens */
--touch-target-min: 44px;          /* WCAG 最小触控目标 */
--touch-target-comfort: 48px;      /* 舒适触控 */
--touch-gap-min: 8px;              /* 触控元素间最小间距 */

/* Safe Area */
--safe-area-top: env(safe-area-inset-top, 0px);
--safe-area-bottom: env(safe-area-inset-bottom, 0px);
--safe-area-left: env(safe-area-inset-left, 0px);
--safe-area-right: env(safe-area-inset-right, 0px);

/* Mobile Layout */
--mobile-header-height: 56px;
--mobile-bottom-nav-height: calc(56px + var(--safe-area-bottom));
--mobile-page-padding-x: var(--space-md);   /* 12px，窄屏 */
--mobile-page-padding-y: var(--space-md);
--mobile-card-padding: var(--space-md);
--mobile-sheet-radius: var(--radius-lg);   /* Bottom Sheet 圆角（仅在移动端用） */
--mobile-sticky-action-h: calc(56px + var(--safe-area-bottom));

/* Mobile Typography —— 仅在移动端覆盖的字号（用媒体查询，不改 :root 默认值） */
/* 见 §四断点 */

/* Mobile Motion */
--motion-sheet: 240ms var(--ease-out);   /* Bottom Sheet 滑入 */
--motion-nav: 180ms var(--ease-out);     /* 底部导航切换 */
```

### 3.3 必须覆盖的 Token 类别

| 类别 | 处理方式 |
| --- | --- |
| Color | 复用，不新建 |
| Typography | 复用 + 移动端媒体查询覆盖（display-2xl→32、display-xl→26 等，见 §四） |
| Spacing | 复用 4px 体系 |
| Grid | 新增移动端 4 列 / 平板 8 列 / 桌面 12 列（见 §四） |
| Layout | 新增移动端 layout token（header/bottom-nav/safe-area） |
| Radius | 复用，新增 `--mobile-sheet-radius` |
| Border | 复用 |
| Shadow | 复用，移动端可适度减小偏移（已在 390px 媒体查询里减 shadow-offset-md/lg） |
| Motion | 复用 + 新增 sheet/nav motion |
| Component | 新增 Bottom Sheet、移动底部导航、Sticky Action Bar、移动端 Segmented Control 组件 token |
| Breakpoint | 见 §四，基于真实界面复杂度设计 |
| Z-index | 复用现有（base/sticky/header/dropdown/drawer/modal/toast/tooltip）；底部导航用 `--z-header`，Bottom Sheet 用 `--z-drawer`，Sticky Action Bar 用 `--z-sticky` |
| Accessibility | 复用 `--focus-outline` / `--disabled-opacity`；触控目标 ≥44px |

### 3.4 清理硬编码

移动端适配过程中，必须清理以下已识别硬编码（不得新增硬编码）：

- `src/pages/SetupGuide.css` L104/L216：`font-size: 36px / 28px` → 改用 `--text-display-lg / --text-heading-xl`
- `src/components/upload/VideoUploader.css` L68/L100：`font-size: 40px / 32px`（emoji 占位图标）→ 替换为 SVG 后删除
- `src/pages/SessionWorkspace.tsx` L382/L392：`style={{ fontSize: '10px' }}` → 改用 `--text-caption` className
- `src/pages/SessionWorkspace.tsx` 多处 inline `style={{ background: 'var(--status-success)' }}` → 抽成 className
- 重复定义的 `.tag-stable` / `.tag-focus`（同时存在于 `SessionWorkspace.css` 和 `TrainingCardPage.css` 且用 `!important`）→ 统一抽到 `tokens.css` 末尾的组件层或共享 className 文件，移动端只引用一次
- 重复的 `.ai-coach*` 类（同时存在于 `SessionWorkspace.css` 和 `TrendChart.css`）→ 合并到 `SessionWorkspace.css`，`TrendChart.css` 删除重复块
- `ComparePage.css` / `TimelinePage.css` / `TrainingCardPage.css` 使用旧 token 别名（`--font-size-3xl` 等）→ 渐进迁移到新 token（`--text-display-lg` 等），旧别名保留兼容不强制全量改

---

## 四、断点与设备范围

### 4.1 断点设计（基于真实界面复杂度，不机械套用）

当前 `tokens.css` 已定义 `--bp-mobile: 390px / --bp-tablet: 768px / --bp-desktop: 1024px / --bp-wide: 1280px`。**保留并扩展为 5 段**：

| 断点名 | 范围 | 适用 | 关键调整 |
| --- | --- | --- | --- |
| `xs` | ≤ 360px | 小屏 Android（Galaxy Fold 外屏、旧机型） | 单列、padding 12px、字号 display-lg 22、底部导航 5 项压缩为 4 项+更多 |
| `sm` | 361–390px | iPhone SE / mini | 单列、padding 12px、display-xl 26 |
| `md` | 391–768px | 常见 iPhone / Android（375/390/412/430） | 单列、padding 16px、视频区全宽、多栏网格降为单列或 2 列 |
| `lg` | 769–1024px | 平板竖屏 | 2 列主网格、8 列栅格、保留侧栏但收窄 |
| `xl` | 1025–1280px | 平板横屏 / 小桌面 | 2 列主网格保留、侧栏 320px |
| `xl2` | ≥ 1281px | 桌面 | 现有 3 栏（SessionWorkspace）/ 2 栏（其他） |

**实现要求**：在 `tokens.css` 末尾用媒体查询覆盖 token，不在每个组件里写死断点。

```css
/* 移动端字号覆盖（仅在小屏生效，不改 :root 默认） */
@media (max-width: 768px) {
  :root {
    --text-display-2xl: 32px;
    --text-display-xl: 26px;
    --text-display-lg: 22px;
    --page-padding-x: var(--space-lg);
    --page-padding-y: var(--space-lg);
    --module-gap: var(--space-xl);
    --card-padding: var(--space-lg);
    --header-height: var(--mobile-header-height);
  }
}
@media (max-width: 390px) {
  :root {
    --text-display-2xl: 28px;
    --text-display-xl: 24px;
    --text-display-lg: 20px;
    --page-padding-x: var(--space-md);
    --page-padding-y: var(--space-md);
    --shadow-offset-md: 3px 3px 0 0 var(--color-border-primary);
    --shadow-offset-lg: 4px 4px 0 0 var(--color-border-primary);
  }
}
@media (max-width: 360px) {
  :root {
    --page-padding-x: var(--space-sm);
    --page-padding-y: var(--space-sm);
    --text-display-lg: 18px;
  }
}
```

### 4.2 栅格系统

| 设备 | 列数 | 列间距 | 容器 |
| --- | --- | --- | --- |
| 桌面 ≥1025px | 12 列 | `--space-lg` | `max-width: 1280px` 居中 |
| 平板 769–1024px | 8 列 | `--space-md` | `max-width: 100%` |
| 移动 ≤768px | 4 列 | `--space-md` | `100%` + safe-area padding |

栅格不强制全局 12 列，按页面真实布局确定（如 SessionWorkspace 桌面是 `1fr 340px` 自定义网格，不是 12 列）。

---

## 五、全局移动端结构

基于当前 `Layout.tsx`（顶部 sticky 深色导航栏 + 5 个 nav link）的真实信息架构，制定以下移动端全局结构。

### 5.1 导航形式

- **桌面 ≥1025px**：保留现有顶部 sticky 深色导航栏（Logo + 5 个 nav link 横排）。
- **平板 769–1024px**：顶部导航栏保留，nav link 字号缩小到 `--text-label-sm`，可横排不换行。
- **移动 ≤768px**：顶部导航栏改为 **底部固定 Tab Bar**（5 项：首页 / 拍摄 / 上传 / 时间线 / 计划），Logo 区压缩为顶部紧凑栏（高 56px + safe-area-top），仅显示 Logo + 当前页面标题。
  - 底部 Tab Bar 高度 `56px + safe-area-bottom`，5 个 icon + label，icon 用现有 `HomePage.tsx` 的 SVG 图标集（camera/upload/chart/target），首页用 Logo mark。
  - active 态：`color: --color-brand` + 顶部 3px 荧光条（与桌面 active 下划线视觉语义一致）。
  - ComparePage 没有独立 nav entry（它是从 SessionWorkspace 的"对比 →"按钮进入），移动端通过页面内返回按钮回退，不进底部导航。

### 5.2 桌面侧边栏适配

当前项目**无桌面侧边栏**（只有顶部导航），故不涉及侧边栏折叠。`SessionWorkspace` 的 `workspace-right`（340px 侧栏）在移动端见 §六。

### 5.3 页面标题区压缩

- 桌面 display-lg/display-xl 标题在移动端降到 heading-xl/heading-lg（通过 §四字号 token 媒体查询自动生效）。
- 标题区与返回按钮同行排列（移动端每个二级页面顶部增加"← 返回"按钮，复用 `brutal-btn small tertiary`）。

### 5.4 多栏内容重排序

移动端默认 `flex-direction: column`，内容优先级排序规则见 §六逐页面。

### 5.5 辅助详情呈现

- ForehandChecklist 的水平切换器（BEGINNER/INTERMEDIATE/ADVANCED）在移动端保持横排 Segmented Control，但触控目标 ≥44px。
- 趋势/一致性切换（`workspace-bottom-toggle`）在移动端保持横排，两个按钮等宽。

### 5.6 筛选器

当前项目无复杂筛选器。StrokeList 的状态筛选（VALID/EXCLUDED/UNREVIEWED）通过列表项内联按钮切换，移动端保留。

### 5.7 核心操作位置

- **Sticky Action Bar**：`SessionWorkspace` 顶部 `workspace-topbar`（Session 切换 + 有效/总计 + 对比按钮）在移动端拆分——Session 切换横向滚动 chip 条放顶部，"对比 →"按钮放页面底部 Sticky Action Bar（高 56px + safe-area-bottom），与底部导航叠加时 Z-index 高于底部导航。
- **TrainingCardPage** 的"保存训练重点 / 去训练"操作在移动端放底部 Sticky Action Bar，避免被键盘遮挡。
- **UploadPage** 的"开始分析"按钮保持页面内（处理中禁用），不进 Sticky Bar。

### 5.8 是否需要 Bottom Sheet

- **需要**：`ForehandChecklist` 单个要点的详情（coachingTip + limitation + baseline）在移动端小屏可考虑点击展开为 Bottom Sheet；但当前实现是卡片内联展开，优先保留内联，仅在 320px 极窄屏考虑 Bottom Sheet。**不强制**。
- **不需要**：ComparePage、TimelinePage、TrainingCardPage 主内容直接纵向堆叠。

### 5.9 是否需要全屏详情页

- **不需要**：所有内容在当前页面内呈现，不新增路由。
- PoseReplay 视频区在移动端横屏可全屏（见 §八）。

### 5.10 是否需要横向 Tab

- **需要**：`SessionWorkspace` 底部 `workspace-bottom-toggle`（趋势 / 一致性）在移动端保持横向 2-Tab，等宽。
- **需要**：`ForehandChecklist` 水平切换器（3 项）保持横向 Segmented Control。

### 5.11 移动端底部导航

**需要**，5 项：首页（`/`）/ 拍摄（`/setup`）/ 上传（`/upload`）/ 时间线（`/timeline`）/ 计划（`/training-card`）。`/session/:sessionId` 和 `/compare` 不进底部导航，通过页面内按钮进入，返回时用浏览器后退或页面内返回按钮。

---

## 六、逐页面移动端适配方案

### 6.1 `/` HomePage

**桌面结构**：Hero（tagline + 大标题 + 副标题 + 2 按钮）→ 训练重点横幅（可选）→ 4 列步骤网格 → 4 卡片网格（auto-fit minmax 240px）→ 2 列科学边界网格 → 深色 footer。

**移动端风险**：
- `--text-display-2xl: 48px` 标题在 320px 屏溢出
- `.home-steps` 4 列网格在 360px 屏挤压
- `.home-cards` auto-fit 在 360px 可能显示 1 列过窄
- `.home-boundary-grid` 2 列在窄屏挤
- footer 深色块文字过小

**移动端内容优先级**：训练重点横幅（若有）> Hero（标题 + 主 CTA）> 4 功能卡片 > 4 拍摄规范步骤 > 科学边界 > footer。

**移动端布局**：
- `≤768px`：所有网格降为单列；Hero 标题降至 `--text-display-xl`(26px)；`.home-actions` 两个按钮改为 `flex-direction: column` 全宽；`.home-steps` 单列；`.home-cards` 单列；`.home-boundary-grid` 单列。
- `≤390px`：Hero padding 减小；标题降至 `--text-display-lg`(20px)。
- `361–768px`：步骤可考虑 2 列（`repeat(2,1fr)`），卡片 1 列。
- **不得隐藏**：Hero 主 CTA、4 功能卡片、科学边界。
- **可折叠**：科学边界 8 项可保留 8 项但单列纵向，不折叠（信息密度低）。
- **核心操作保持可见**：Hero 的"开始拍摄引导"按钮始终在首屏可见。
- **避免横向溢出**：标题用 `word-break: break-word`，副标题 `max-width: 100%`。
- **横竖屏**：竖屏单列；横屏（手机）保持单列但 Hero 改为左右布局（标题左、CTA 右）；平板横屏恢复 2 列步骤网格。

**复用组件**：Layout、brutal-btn、brutal-card、brutal-tag。

**Mobile Variant**：`.home-steps` / `.home-cards` / `.home-boundary-grid` 媒体查询（已有 768/390，需补 360）。

**验收标准**：320px 屏无横向滚动；Hero 主 CTA 首屏可见；4 卡片可点击且触控目标 ≥44px；footer 文字不换行错位。

### 6.2 `/setup` SetupGuide

**桌面结构**：标题 → 4 步骤卡片（横向：编号 + 内容 + emoji 图标）→ 实时拍摄质量检测（CaptureCalibrator：getUserMedia 视频 + 3 列指标 + 警告）→ 注意事项 → 3 按钮操作区。

**移动端风险**：
- CaptureCalibrator 用 `getUserMedia`，iOS Safari 必须 HTTPS + 用户手势触发 + `playsInline`（已有）；Android Chrome 需 `Permissions-Policy`
- `.cc-metrics` 3 列网格在窄屏挤
- 4 步骤卡片的 emoji 图标历史遗留
- 3 按钮横排在窄屏溢出

**移动端内容优先级**：实时拍摄校准 > 4 步骤 > 注意事项 > 操作按钮。

**移动端布局**：
- `≤768px`：步骤卡片改纵向（编号在上、内容在下）；`.cc-metrics` 3 列保持但字号降；`.setup-actions` 3 按钮改纵向全宽。
- `≤390px`：`.cc-metrics` 保持 3 列（指标值简短），但 padding 缩小；步骤卡片编号块缩小到 32px。
- CaptureCalibrator 视频区 `aspect-ratio: 16/9` 保持，全宽。
- **不得隐藏**：CaptureCalibrator 的开启按钮、4 步骤、注意事项。
- **核心操作**："开启摄像头检测"按钮必须可点击且 ≥44px；"我已了解，去上传视频"按钮在底部。
- **getUserMedia 失败处理**：保留现有 error 分支（权限拒绝/未检测到设备），移动端额外提示"请在浏览器设置中允许摄像头访问，并使用 HTTPS 打开本页"。
- **横竖屏**：竖屏视频 16:9 全宽；横屏视频区可放大到 50vh，步骤卡片 2 列。

**复用组件**：Layout、brutal-btn、CaptureCalibrator。

**Mobile Variant**：`.setup-step` 纵向布局、`.setup-actions` 纵向、`.cc-metrics` padding 调整。

**验收标准**：摄像头可开启（HTTPS 环境）；3 指标可读；4 步骤无溢出；3 按钮可点击且不重叠。

### 6.3 `/upload` UploadPage

**桌面结构**：标题（荧光块）→ 说明 → 实验性警告 → 示例视频按钮 → VideoUploader（拖拽区 + 拍摄角度 2 按钮 + 进度条 + 错误 + 处理按钮）。`max-width: 640px` 居中。

**移动端风险**：
- 拖拽上传在移动端无效（无 drag 事件），需点击 fallback（已有 `onClick` 触发 `fileInputRef.click()`）
- `<input type="file" accept="video/*">` 在 iOS Safari 弹出相册/拍摄选择
- 拍摄角度 2 按钮横排可挤
- 处理中无防重复点击

**移动端内容优先级**：上传器 > 示例视频入口 > 实验性警告 > 说明。

**移动端布局**：
- `≤768px`：`max-width: 640px` 保持；拖拽区文案改为"点击选择视频"（移动端不强调拖拽）；2 拍摄角度按钮保持横排等宽（触控 ≥44px）。
- `≤390px`：`.uploader-mode-options` 改纵向；拖拽区 padding 减小；placeholder 图标替换为 SVG。
- `≤360px`：标题荧光块 padding 缩小。
- **不得隐藏**：示例视频按钮、实验性警告 4 条。
- **核心操作**："开始分析"按钮全宽，处理中显示进度并禁用。
- **防重复提交**：`isProcessing` 时按钮 `disabled`（已有），移动端额外加 `pointer-events: none` 防双击穿透。
- **文件选择兼容**：`accept="video/*"` 保留；iOS 会提供相册/拍照选项；Android 提供文件管理器/相机。
- **横竖屏**：竖屏单列；横屏保持单列但拖拽区高度增大。

**复用组件**：Layout、VideoUploader、brutal-btn。

**Mobile Variant**：`.uploader-mode-options` 纵向、`.uploader-dropzone` padding、placeholder SVG 替换 emoji。

**验收标准**：可从相册选视频；2 角度按钮可点击；进度条可见；处理完成跳转 `/session/uploaded`。

### 6.4 `/session/:sessionId` SessionWorkspace（最高复杂度）

**桌面结构**（5 大区，纵向堆叠）：
1. `workspace-topbar`：Session 切换按钮组 + 有效/总计 + 对比按钮
2. `workspace-quality`：质量 tag + 稳定性/可见度/置信度 + 警告
3. `workspace-focus-banner`（可选）：训练重点 + 完成对照按钮 + focus 列表
4. `workspace-main`：**两栏网格 `1fr 340px`** —— 左：StrokeList + PoseReplay（视频+骨架）；右：MetricCard + ForehandChecklist + AI 教练
5. `workspace-summary`：4 列指标概览 + disclaimer
6. `workspace-bottom-toggle`：趋势/一致性 2 按钮
7. TrendChart（12 小图网格）或 ConsistencyHeatmap（HTML 表格）

**移动端风险**（最复杂）：
- 两栏 `1fr 340px` 在移动端必须降为单列，但内容顺序需重排（视频区是视觉核心，应靠前）
- PoseReplay 视频区 `aspect-ratio: 16/9` + SVG 骨架叠加 + rVFC 同步，在移动端需保证视频可播放、骨架对齐、控制按钮可触控
- StrokeList `max-height: 480px` 内部滚动，移动端需调整
- `.pose-replay-dots` 帧点序列（10px 圆点）触控目标过小
- `.pose-replay-slider` range input 在移动端需加大 thumb
- ConsistencyHeatmap HTML 表格列数 = 击球数 + 2，必然横向溢出
- `workspace-summary-grid` 4 列在窄屏挤
- AI 教练按钮 + 置信度分级 + disclaimer 信息密度高
- 顶部 Session 切换按钮组在多 session 时横向溢出

**移动端内容优先级**：
1. PoseReplay（视频 + 骨架，视觉核心）
2. StrokeList（击球选择，驱动其他面板）
3. MetricCard + ForehandChecklist（选中击球的指标和要点）
4. AI 教练解读
5. workspace-summary 概览
6. 趋势/一致性图表
7. workspace-quality 质量信息
8. workspace-focus-banner 训练重点（若存在）

**移动端布局**（`≤768px`）：
- `workspace-main` 改 `grid-template-columns: 1fr`，顺序重排为：PoseReplay → StrokeList → MetricCard → ForehandChecklist → AI 教练。
  - 注意：因 `usePoseReplay` 和 `useForehandAnalysis` 依赖 `selectedStroke`，StrokeList 的选择仍驱动 PoseReplay 帧跳转，DOM 顺序重排不影响数据流。
- `workspace-topbar`：Session 切换按钮组改横向滚动 chip 条（`overflow-x: auto`，`-webkit-overflow-scrolling: touch`）；有效/总计 tag + "对比 →"按钮拆到底部 Sticky Action Bar。
- `workspace-quality`：质量 tag + 警告保留，稳定性/可见度/置信度等宽数据换行展示。
- `workspace-focus-banner`：保留，"完成对照"按钮触控 ≥44px。
- `workspace-summary-grid`：4 列降为 2 列（已有 768px 媒体查询），390px 降为 1 列。
- `workspace-bottom-toggle`：保持 2 按钮等宽。
- TrendChart：`.trend-chart-grid` 在 390px 降为单列。
- ConsistencyHeatmap：表格保持横向滚动（已有 `.ch-grid-wrapper { overflow-x: auto }`），但首列和末列 sticky 保留；移动端增加"横向滑动查看更多击球"提示。

**`≤390px`**：
- `workspace-topbar` 纵向，padding 缩小。
- PoseReplay 控制按钮 `.pose-replay-btn.step` 从 32px 增到 36px，`.play` 从 40px 增到 44px（满足触控）。
- `.pose-replay-dot` 从 10px 增到 14px，间距加大。
- `.pose-replay-slider` thumb 增到 24px。
- `workspace-summary-grid` 单列。

**PoseReplay 横竖屏**：
- 竖屏：视频区 `aspect-ratio: 16/9` 全宽，高度约 `calc((100vw - 24px) * 9 / 16)`；控制栏在视频下方。
- 横屏：视频区可全屏（`position: fixed; inset: 0; z-index: --z-modal`），控制栏浮在底部，提供"退出全屏"按钮。全屏模式不改变 `usePoseReplay` 逻辑，仅 CSS 切换。

**ConsistencyHeatmap 横竖屏**：
- 竖屏：表格横向滚动，首列 sticky（已有 `.ch-corner` / `.ch-row-header` `position: sticky; left: 0`），末列一致性 sticky（已有 `.ch-consistency-col` / `.ch-consistency-cell` `position: sticky; right: 0`）。
- 横屏：尝试展示更多列，但仍可能滚动。

**不得隐藏**：PoseReplay、StrokeList、MetricCard、ForehandChecklist、AI 教练按钮、summary 4 指标、disclaimer。

**可折叠**：ForehandChecklist 已有展开/收起（`fc-expand-btn`）；AI 教练解读结果可保留显示，置信度分级可折叠为"展开 3 级置信度详情"。

**核心操作保持可见**：
- StrokeList 选择 → 驱动右侧面板，移动端 StrokeList 在 PoseReplay 下方，选择后自动滚动到 MetricCard（`scrollIntoView`）。
- "对比 →"按钮在底部 Sticky Action Bar。
- AI 教练"生成 AI 解读"按钮全宽。

**避免横向溢出**：
- `workspace-topbar` Session 按钮组 `overflow-x: auto`。
- `workspace-quality` 等宽数据 `flex-wrap: wrap`。
- ConsistencyHeatmap 表格容器 `overflow-x: auto`。
- AI 解读文本 `word-break: break-word`。

**复用组件**：Layout、StrokeList、PoseReplay、MetricCard、ForehandChecklist、TrendChart、ConsistencyHeatmap、brutal-btn、brutal-tag。

**Mobile Variant**：
- 新增 `MobileActionBar` 组件（底部 Sticky Action Bar，承接"对比 →"等按钮）。
- PoseReplay 横屏全屏 CSS 变体。
- StrokeList `max-height` 移动端调整。

**验收标准**：
- 320px 无横向滚动；
- PoseReplay 视频可播放、骨架对齐、控制按钮可触控；
- StrokeList 可选择击球，选中后 PoseReplay 跳到对应帧；
- MetricCard 显示 4 指标；
- ForehandChecklist 水平切换器可切换；
- AI 教练按钮可点击生成解读；
- summary 4 指标可读；
- ConsistencyHeatmap 可横向滚动且首末列 sticky；
- 底部 Sticky Action Bar 不遮挡内容（内容区底部 padding 加 `--mobile-sticky-action-h`）。

### 6.5 `/compare` ComparePage

**桌面结构**：标题 → 2 列指标对比卡片网格（每卡：基线值 → 变化% → 复测值）→ 5 列技术要点网格 → 骨架叠加 PoseOverlay → 3 列证据卡片 → 训练卡 → 科学边界 → 返回首页。

**移动端风险**：
- `.compare-grid` 2 列在窄屏挤
- `.compare-cp-grid` 5 列在移动端严重挤
- `.compare-evidence-grid` 3 列在窄屏挤
- `.compare-card-body` 三列（基线 / 箭头 / 复测）在窄屏挤
- PoseOverlay SVG `aspect-ratio: 1/1` 占位大

**移动端内容优先级**：指标对比卡片 > 骨架叠加 > 证据卡片 > 技术要点 > 训练卡 > 科学边界。

**移动端布局**：
- `≤768px`：`.compare-grid` 单列；`.compare-cp-grid` 2 列（已有）；`.compare-evidence-grid` 单列；`.compare-card-body` 纵向（基线 → 箭头 → 复测，已有 768px 媒体查询）。
- `≤390px`：`.compare-cp-grid` 单列；`.compare-card-col-value` 字号降到 `--text-data-lg`。
- `≤360px`：标题区 `compare-subtitle` 换行。
- PoseOverlay SVG 保持 `aspect-ratio: 1/1`，全宽。
- **不得隐藏**：指标对比、骨架叠加、证据、训练卡。
- **可折叠**：技术要点 16 项可分页或"显示更多"（但当前是全展示，移动端保留全展示，2 列）。
- **核心操作**：训练卡"返回工作台"按钮全宽。

**横竖屏**：竖屏单列；横屏指标对比 2 列、技术要点 3 列。

**复用组件**：Layout、PoseOverlay、brutal-btn、brutal-tag。

**Mobile Variant**：媒体查询已有，补 360px。

**验收标准**：5 列技术要点在 390px 降为 1 列可读；骨架叠加 SVG 不变形；证据卡片不溢出。

### 6.6 `/training-card` TrainingCardPage

**桌面结构**：标题 → 今日 3 件事（checkbox 列表 + 进度）→ 训练卡（badge + 指令 + 4 列元数据 + 选择理由 + 3 列证据 + 限制）→ 3 按钮操作区 → 保存提示 → AI 聊天（消息列表 + textarea + 发送）。

**移动端风险**：
- `.training-card-meta` 4 列在窄屏挤
- `.training-card-evidence-grid` 3 列在窄屏挤
- `.training-chat-messages` `max-height: 400px` 内部滚动，移动端需调整
- textarea `onKeyDown` Enter 发送在移动端会触发换行软键盘，需保留 Shift+Enter 换行
- 软键盘弹出时遮挡输入框

**移动端内容优先级**：今日 3 件事 > 训练卡（指令 + 元数据）> 操作按钮 > AI 聊天 > 证据 > 限制。

**移动端布局**：
- `≤768px`：`.training-card-meta` 2 列（已有）；`.training-card-evidence-grid` 单列（已有）；`.training-chat-messages` `max-height: 320px`（已有）。
- `≤390px`：`.training-card-meta` 单列；`.training-actions` 纵向（已有）；`.training-chat-input-area` 纵向（已有）。
- `.training-chat-input` 在移动端 `min-height: 44px`，font-size ≥16px（防止 iOS Safari 缩放）。
- **软键盘遮挡**：聊天区用 `scrollIntoView` 在新消息时滚动（已有 `messagesEndRef.current?.scrollIntoView`）；输入框获焦时浏览器自动滚动到可视区（iOS Safari 行为）。
- **不得隐藏**：今日 3 件事 checkbox、训练卡指令、AI 聊天。
- **核心操作**："保存训练重点"和"去训练"按钮放底部 Sticky Action Bar（与软键盘协调：软键盘弹出时 Sticky Bar 上移到键盘上方，用 `visualViewport` 监听）。
- **防重复提交**：`saved` 后按钮 disabled（已有）。

**横竖屏**：竖屏单列；横屏元数据 4 列、证据 2 列。

**复用组件**：Layout、brutal-btn、brutal-tag。

**Mobile Variant**：媒体查询已有，补 Sticky Action Bar、textarea font-size。

**验收标准**：3 件事 checkbox 可触控；训练卡指令可读；AI 聊天可发送消息（Enter 在移动端不发送，用发送按钮）；软键盘不遮挡输入框；保存按钮可点击。

### 6.7 `/timeline` TimelinePage

**桌面结构**：标题 → 4 列概览统计 → 前后对比摘要（2 列卡片网格）→ 指标切换器（4 按钮）→ 大趋势图 → 2 列小图网格 → 训练记录列表 → disclaimer。

**移动端风险**：
- `.timeline-overview` 4 列在窄屏挤
- `.timeline-compare-grid` 2 列在窄屏挤
- SVG 折线图 `viewBox="0 0 100 40"` + `preserveAspectRatio="none"` 在移动端被拉伸，但 `vectorEffect="non-scaling-stroke"` 保证线宽
- `.timeline-point-link` 8px 数据点触控目标过小
- `.timeline-chart-axis` 日期 tick 在窄屏挤
- `.timeline-grid` 2 列小图在窄屏挤

**移动端内容优先级**：概览统计 > 大趋势图 > 前后对比 > 指标切换器 > 训练记录 > 小图网格。

**移动端布局**：
- `≤768px`：`.timeline-overview` 2 列（已有）；`.timeline-compare-grid` 单列（已有）；`.timeline-grid` 单列（已有）。
- `≤390px`：`.timeline-overview` 单列（已有）。
- `.timeline-point-link` 在移动端增大到 12px 触控区（用 `::before` 伪元素扩大可点击区域到 44px，不改变视觉大小）。
- `.timeline-chart-axis` 日期 tick `font-size: --text-caption`，可隐藏中间 tick 只显示首末。
- **不得隐藏**：概览 4 项、大趋势图、训练记录列表。
- **可折叠**：小图网格可折叠为"查看全部 4 指标小图"按钮展开。
- **核心操作**：指标切换器 4 按钮保持横排可横向滚动；训练记录列表项可点击跳转。
- **避免横向溢出**：`.timeline-metric-switcher` `overflow-x: auto`。

**横竖屏**：竖屏单列；横屏小图网格 2 列、概览 4 列。

**复用组件**：Layout、brutal-btn、brutal-tag、TrendChart（内部）。

**Mobile Variant**：媒体查询已有，补数据点触控区扩大、tick 简化。

**验收标准**：4 概览可读；大趋势图 SVG 不变形；数据点可点击跳转 `/session/:id`；指标切换器可切换；训练记录列表可点击。

---

## 七、逐组件移动端适配

### 7.1 Button（`brutal-btn`）

- 触控面积：移动端 `padding` 最小 `10px 16px`，整体高度 ≥44px；`.brutal-btn.small` 在移动端高度 ≥36px（仅用于次要操作，主操作不用 small）。
- 状态：Default/Hover/Active/Pressed/Disabled/Loading 已有。Hover 在移动端用 `:active` 替代视觉反馈（`transform: translate(2px,2px)` + `shadow-pressed`）。
- Focus：保留 `:focus-visible` outline。
- 长文本：`white-space: nowrap` 改为 `white-space: normal` + `word-break: break-word`，移动端按钮文本可能换行。
- 字体放大：按钮文字 ≥13px（`--text-label-lg`）。

### 7.2 Icon Button

当前无独立 Icon Button 组件，PoseReplay 的 `.pose-replay-btn` 是图标按钮。
- 触控面积：`.step` 32px → 移动端 36px；`.play` 40px → 移动端 44px。
- Hover 替代：移动端 `:active` 反馈。

### 7.3 Input / Textarea

- `.training-chat-input` 移动端 `font-size: 16px`（防 iOS 缩放）、`min-height: 44px`。
- Focus：保留 outline。
- 软键盘：textarea 获焦时 `scrollIntoView`。

### 7.4 Select

当前无 Select 组件。拍摄角度选择用 `.uploader-mode-btn` 按钮组（2 按钮），移动端保持横排或纵向（390px）。

### 7.5 Checkbox

- `.training-top3-label input[type='checkbox']` 22px → 移动端 24px，触控区扩大到 44px（用 label 包裹，点击 label 触发）。
- `accent-color: --color-brand` 保留。

### 7.6 Radio

当前项目无 Radio 组件。

### 7.7 Switch

当前项目无 Switch 组件。

### 7.8 Slider（`.pose-replay-slider`）

- `range` input thumb：移动端 `::-webkit-slider-thumb` 增到 24px，`::-moz-range-thumb` 24px。
- 触控目标：轨道高度 ≥16px，thumb ≥24px。

### 7.9 Tabs / Segmented Control

- `.workspace-bottom-toggle`（2 项）和 `.fc-level-switcher`（3 项）在移动端保持横排 Segmented Control。
- 触控目标：每项 ≥44px 高，等宽。
- Active 态：`background: --color-text-primary; color: --color-brand`（保留）。

### 7.10 Filter

当前无独立 Filter 组件。

### 7.11 Badge / Tag（`brutal-tag`）

- `.brutal-tag.small` padding 在移动端保持 `1px 6px`，字号 `--text-label-sm`。
- 触控：tag 本身不可点击（仅展示），不需扩大触控。

### 7.12 Tooltip

当前项目用原生 `title` 属性（StrokeList、ConsistencyHeatmap、TrendChart 数据点）。
- 移动端 `title` 不显示，需替换为 `aria-label` + 长按显示（或在数据点旁显示值）。
- ConsistencyHeatmap 单元格已有 `title`，移动端改为点击单元格显示详情 Bottom Sheet（或直接在单元格内显示值，已有）。
- TrendChart 数据点 `aria-label` 已有，移动端点击即选中击球（已有 `onClick`）。

### 7.13 Dropdown

当前无 Dropdown 组件。

### 7.14 Modal

当前无 Modal 组件。Bottom Sheet 在移动端替代部分 Modal 场景（§5.8）。

### 7.15 Drawer

当前无 Drawer 组件。

### 7.16 Toast

当前无 Toast 组件。错误用 inline `.uploader-error` / `.cc-error` 显示，移动端保留 inline。

### 7.17 Navigation（Layout）

- 桌面顶部导航 → 移动底部 Tab Bar（5 项），见 §5.1。
- 触控目标：每项 ≥44px。
- Active：`color: --color-brand` + 顶部 3px 荧光条。

### 7.18 Card（`brutal-card` / 各 `.xxx-card`）

- 移动端 padding 降到 `--space-md`。
- Hover 改 `:active` 反馈。
- Shadow 在 390px 减小（已有 token 媒体查询）。

### 7.19 Table（ConsistencyHeatmap `.ch-grid`）

- 横向滚动保留，首列/末列 sticky 保留。
- 单元格触控：`min-width: 48px`（已有），移动端保持。
- 单元格点击选中击球（已有 `onClick`）。

### 7.20 Chart（TrendChart / TimelinePage 内 TrendChart）

- SVG `vectorEffect="non-scaling-stroke"` 保留。
- HTML 数据点 `position: absolute` 叠加，移动端用 `::before` 扩大触控区到 44px。
- `preserveAspectRatio="none"` 在窄屏拉变形折线，但 `non-scaling-stroke` 保证线宽；可接受。

### 7.21 Timeline（PoseReplay 帧序列 `.pose-replay-dots`）

- 帧点 10px → 移动端 14px。
- 触控：用 `::before` 扩大到 44px。
- 点击跳帧（已有 `onClick`）。

### 7.22 Media Player（PoseReplay video + CaptureCalibrator video）

- `video` 元素 `playsInline` `muted`（已有，iOS 必需）。
- `preload="auto"`（已有）。
- iOS Safari 自动播放需 muted + playsInline（已满足）。
- 全屏：PoseReplay 横屏全屏（§6.4）。

### 7.23 Empty State

- `.metric-card-empty` / `.stroke-list` 无空态（StrokeList 总有数据）。
- `.trend-chart-empty` / `.ch-empty` / `.timeline-empty` / `.pose-overlay-empty` 已有，移动端保持。
- 字号 `--text-body-sm`，padding `--space-xl`。

### 7.24 Loading State

- `.workspace-pose-loading`（骨架提取中）有 spinner，移动端保持。
- `.ai-coach-loading`（AI 解读中）文本提示，移动端保持。
- `.training-chat-typing`（AI 回复中）文本提示，移动端保持。
- `.uploader-progress`（视频处理中）进度条，移动端保持。

### 7.25 Error State

- `.uploader-error` / `.cc-error` / `.workspace-pose-error` 已有，移动端保持。
- AI 解读失败回退规则模板（已有），移动端保持。

### 7.26 Disabled State

- `--disabled-opacity: 0.55`（已有），移动端保持。
- 禁用按钮 `cursor: not-allowed` + `pointer-events: none`（防移动端穿透）。

---

## 八、当前项目专项复杂组件

### 8.1 PoseReplay（视频 + SVG 骨架叠加 + rVFC 同步）

**移动端竖屏**：
- 视频区 `aspect-ratio: 16/9` 全宽，高度约 `calc((100vw - 24px) * 9 / 16)`。
- 控制栏（播放/逐帧 + 帧信息）在视频下方，按钮触控 ≥36px。
- 时间线（slider + labels + dots）在控制栏下方，帧点 14px + `::before` 扩大触控区。
- 阶段标签 `--color-*` 语义色保留。

**移动端横屏**：
- 视频区可全屏 `position: fixed; inset: 0; z-index: --z-modal; background: --video-bg`。
- 控制栏浮在底部 `position: absolute; bottom: 0`，半透明背景。
- 提供"退出全屏"按钮（`×` 右上角，触控 ≥44px）。
- 全屏模式不改变 `usePoseReplay` / `requestVideoFrameCallback` 逻辑，仅 CSS 切换。

**触控交互**：
- 播放/暂停：点击 `.play` 按钮（44px）。
- 逐帧：点击 `.step` 按钮（36px）。
- 跳帧：点击 `.pose-replay-dot`（14px + `::before` 44px 触控区）。
- 拖拽进度：`.pose-replay-slider` thumb 24px。
- 不依赖 Hover。

**页面滚动冲突**：
- slider 和 dots 横向交互，不与垂直页面滚动冲突（slider 横向 range，dots 横向 flex）。
- 全屏模式下锁定 body 滚动（`overflow: hidden`）。

**Tooltip 替代**：
- dots `title` 改 `aria-label` + 点击跳帧（已有）。

**缩放和拖动**：
- 骨架 SVG `pointer-events: none`，不响应手势。
- 视频本身不支持手势缩放（`object-fit: contain`）。

**性能和资源释放**：
- `requestVideoFrameCallback` 循环在组件卸载时取消（已有 `stopRvfcLoop` + `useEffect` cleanup）。
- 视频元素在页面离开时由 React 卸载，`srcObject` 无（用 `src` URL），Object URL 由 `videoStore` 管理，不在 PoseReplay 释放。

**无障碍**：
- 播放按钮 `aria-label="播放/暂停"`（已有）。
- 逐帧按钮 `aria-label="上一帧/下一帧"`（已有）。
- slider 需 `aria-label="帧进度"`。

### 8.2 CaptureCalibrator（getUserMedia 实时摄像头 + Canvas 分析）

**移动端竖屏**：
- 视频区 `aspect-ratio: 16/9` 全宽。
- `getUserMedia({ video: { facingMode: 'environment' } })` 用后置摄像头（已有）。
- 3 列指标网格保持，padding 缩小。

**移动端横屏**：
- 视频区可放大到 `50vh`。
- 指标网格横排保持。

**触控交互**：
- "开启摄像头检测"按钮触控 ≥44px。
- "停止检测"按钮浮在视频右上角，触控 ≥44px。

**浏览器兼容**：
- iOS Safari：HTTPS + 用户手势触发（按钮点击）+ `playsInline`（已有）。`getUserMedia` 在 iOS 14.3+ 支持。
- Android Chrome：HTTPS + Permissions-Policy。
- 权限拒绝：显示错误提示 + 重试按钮（已有）。

**页面滚动冲突**：
- `detectQuality` 用 `requestAnimationFrame` 循环，不阻塞滚动。
- Canvas `display: none`（已有），不占布局。

**性能和资源释放**：
- `cancelAnimationFrame` 在 `stopCamera` 和 `useEffect` cleanup（已有）。
- `streamRef.current.getTracks().forEach(t => t.stop())` 在卸载时（已有）。
- `videoRef.current.srcObject = null`（已有）。

**无障碍**：
- 视频需 `aria-label="摄像头预览"`。
- 状态 `aria-live="polite"` 通知屏幕阅读器。

### 8.3 ConsistencyHeatmap（HTML 表格 + sticky 列）

**移动端竖屏**：
- 表格容器 `.ch-grid-wrapper` `overflow-x: auto`（已有），横向滚动查看更多击球列。
- 首列 `.ch-corner` / `.ch-row-header` `position: sticky; left: 0`（已有）。
- 末列 `.ch-consistency-col` / `.ch-consistency-cell` `position: sticky; right: 0`（已有）。
- 增加"← 滑动查看更多击球 →"提示在表格上方。

**移动端横屏**：
- 尝试展示更多列，但仍可能滚动。

**触控交互**：
- 单元格 `min-width: 48px`（已有），点击选中击球（已有 `onClick`）。
- 触控目标满足。

**页面滚动冲突**：
- 表格横向滚动 vs 页面垂直滚动：表格横向滚动不干扰页面垂直滚动（垂直滚动在表格外的容器）。

**Tooltip 替代**：
- 单元格 `title` 在移动端不显示，但单元格内已显示值（`.ch-cell-value`），不需额外 tooltip。

**性能**：
- 表格行数 = 指标数（8），列数 = 击球数 + 2，移动端无性能问题。

**无障碍**：
- 表格需 `<caption>` 描述。
- 单元格 `aria-label` 完整描述。

### 8.4 TrendChart（12 SVG 折线 + HTML 数据点）

**移动端竖屏**：
- `.trend-chart-grid` `auto-fill minmax(220px, 1fr)` → 390px 降为单列（已有）。
- 每个 SVG 折线 `viewBox="0 0 100 40"` + `preserveAspectRatio="none"`，窄屏被拉宽，但 `non-scaling-stroke` 保证线宽。
- HTML 数据点 8px，移动端用 `::before` 扩大触控区到 44px。

**移动端横屏**：
- `.trend-chart-grid` 2 列。

**触控交互**：
- 数据点点击选中击球（已有 `onClick`），触控区扩大。

**Tooltip 替代**：
- 数据点 `aria-label` 已有完整描述。

**性能**：
- 12 个 SVG 折线，移动端无性能问题。

### 8.5 PoseOverlay（骨架叠加 SVG）

**移动端竖屏**：
- SVG `aspect-ratio: 1/1` 全宽，占位较大但可接受。
- 差异关节列表 `.pose-overlay-diff-item` 纵向堆叠。

**移动端横屏**：
- SVG 保持 1/1，差异列表横向 2 列。

**触控交互**：
- 差异条目 hover 改 `:active`。

**性能**：
- 单个 SVG，无性能问题。

### 8.6 StrokeList（击球列表 + 状态切换）

**移动端竖屏**：
- `.stroke-list-items` `max-height: 480px` → 移动端 `max-height: 320px`（390px 降到 240px，已有）。
- 列表项 padding 缩小。
- 选中态展开操作按钮（有效/排除）触控 ≥36px。

**移动端横屏**：
- 列表项保持纵向。

**触控交互**：
- 列表项点击选中（已有），触控满足（整行可点击）。
- "有效/排除"按钮触控 ≥36px。

**性能**：
- 列表项数 = 击球数（5-10），无性能问题。

### 8.7 ForehandChecklist（水平切换 + 分组清单）

**移动端竖屏**：
- `.fc-level-switcher` 3 按钮保持横排等宽，触控 ≥44px。
- `.fc-summary` 4 列 → 390px 2 列（已有）。
- `.fc-items` 纵向堆叠。
- `.fc-item-body` 390px 纵向（已有）。

**移动端横屏**：
- summary 4 列保持。

**触控交互**：
- 水平切换按钮触控 ≥44px。
- "视频"按钮（跳转到对应阶段）触控 ≥36px。
- 展开/收起按钮全宽。

### 8.8 AI 聊天（TrainingCardPage `.training-chat`）

**移动端竖屏**：
- `.training-chat-messages` `max-height: 320px`（已有 768px）。
- `.training-chat-input` `font-size: 16px`（防 iOS 缩放）。
- `.training-chat-input-area` 390px 纵向（已有）。
- "发送"按钮触控 ≥44px。

**移动端横屏**：
- 消息区 `max-height: 240px`。

**触控交互**：
- 发送按钮触控 ≥44px。
- Enter 在移动端不发送（用发送按钮），Shift+Enter 换行（已有 `handleKeyDown`）。

**软键盘**：
- 输入框获焦时 `scrollIntoView`（已有 `messagesEndRef`）。
- 软键盘弹出时 Sticky Action Bar 上移（用 `visualViewport` 监听）。

**性能**：
- 消息列表无虚拟化（消息数少），无性能问题。

---

## 九、移动端交互规则

### 9.1 桌面端依赖审查与移动端等价方案

| 桌面交互 | 出现位置 | 移动端等价 |
| --- | --- | --- |
| Hover（`translate(-1px,-1px)` + shadow 加深） | 所有 `.brutal-card` / `.brutal-btn` / `.home-step` / `.home-card` / `.compare-card` / `.trend-chart-item` / `.fc-item` / `.pose-overlay-diff-item` / `.timeline-chart` / `.timeline-chart-wrapper` / `.stroke-item` / `.uploader-mode-btn` / `.cc-metric--ok` / `.ch-cell` / `.ch-col-header` | `:active` 反馈（`translate(2px,2px)` + `shadow-pressed`）；不依赖 Hover 发现功能 |
| Mouse Enter / Leave | CaptureCalibrator 摄像头预览 | 无鼠标，触摸即激活 |
| 双击 | 无 | 无 |
| 右键 | 无 | 无 |
| 鼠标滚轮 | ConsistencyHeatmap 横向滚动（桌面用 trackpad shift+scroll） | 手势横向滑动 |
| 拖拽（drag-drop） | VideoUploader `onDrop` | 点击触发 `fileInputRef.click()`（已有 fallback） |
| 键盘快捷键 | TrainingCardPage `handleKeyDown` Enter 发送 | 移动端 Enter 不发送，用发送按钮；Shift+Enter 换行保留 |
| 侧栏详情 | SessionWorkspace `workspace-right`（340px 侧栏） | 移动端单列堆叠，详情在主内容下方 |

### 9.2 通用规则

- **不依赖 Hover 发现核心操作**：所有核心操作按钮（开始分析 / 生成 AI 解读 / 发送 / 保存训练重点 / 对比 → / 去训练）始终可见，不藏在 Hover 里。
- **长按不作为唯一入口**：无长按交互。
- **手势有可见按钮替代**：slider 拖拽有 thumb；dots 点击有可见点；无隐藏手势。
- **水平拖动不干扰垂直滚动**：`.pose-replay-slider` 横向 range 不干扰垂直；`.ch-grid-wrapper` 横向滚动容器内垂直滚动由页面处理；`.workspace-sessions` / `.timeline-metric-switcher` 横向 chip 条 `overflow-x: auto` 不干扰垂直。
- **高风险操作有确认**："排除击球"按钮直接切换状态（可恢复，无确认）；"完成对照，清除重点"按钮直接清除（可恢复，下次保存即可）；无破坏性操作需确认。
- **快速重复点击不重复提交**：`isProcessing` / `chatLoading` / `aiLoading` / `saved` 状态下按钮 `disabled` + `pointer-events: none`。
- **操作反馈及时**：按钮 `:active` 立即反馈；进度条实时更新；加载态立即显示。

---

## 十、移动端浏览器兼容性

### 10.1 必须检查项

| 项 | 当前项目涉及 | 处理 |
| --- | --- | --- |
| iOS Safari 15+ | 是（视频、getUserMedia、SVG） | `playsInline` `muted`（已有）；`requestVideoFrameCallback` iOS 15.4+ 支持，需降级到 `onTimeUpdate`（已有 `handleTimeUpdate`）；textarea font-size 16px 防缩放 |
| Android Chrome 90+ | 是 | `Permissions-Policy` for camera；`requestVideoFrameCallback` 支持 |
| 文件选择 | `<input type="file" accept="video/*">` | iOS 弹相册/拍摄；Android 弹文件管理器/相机 |
| 视频播放 | `<video>` src=Object URL | iOS 需 `playsInline`（已有）；`preload="auto"`（已有） |
| 麦克风权限 | 无 | 无 |
| 摄像头权限 | CaptureCalibrator `getUserMedia` | HTTPS + 用户手势 + 错误处理（已有） |
| Canvas 尺寸 | CaptureCalibrator 160x90 隐藏 canvas | 无问题 |
| 设备像素比 | SVG `viewBox` + `preserveAspectRatio` | 无问题 |
| 100vh 问题 | `body { min-height: 100vh }` | 移动端改用 `100dvh`：`min-height: 100dvh`（兼容回退 `100vh`） |
| dvh / svh | 移动端布局 | 用 `dvh` 作为主高度单位，`svh` 用于 Sticky Bar（避免键盘弹出时跳动） |
| 虚拟键盘遮挡 | TrainingCardPage textarea + Sticky Action Bar | `visualViewport` 监听键盘，Sticky Bar 上移；`scrollIntoView` 输入框 |
| Safe Area | 底部 Tab Bar / Sticky Action Bar / 顶部 header | `env(safe-area-inset-*)` padding |
| Sticky | 顶部导航 `position: sticky; top: 0`（已有）；底部 Tab Bar `position: fixed; bottom: 0` | iOS Safari `position: sticky` 支持；`position: fixed` 在键盘弹出时可能错位，用 `dvh` + safe-area |
| Body Scroll Lock | PoseReplay 全屏模式 | `overflow: hidden` on body |
| 浏览器返回 | React Router `useNavigate` | 移动端物理返回按钮由浏览器处理；页面内返回按钮用 `navigate(-1)` 或 `Link` |
| 横竖屏切换 | `orientationchange` / `matchMedia('(orientation: landscape)')` | 监听 `resize` 或 `matchMedia` 重新布局；PoseReplay 全屏模式切换 |
| 页面进入后台和恢复 | `visibilitychange` 事件 | 视频播放暂停（`video.pause()`）；`requestVideoFrameCallback` 停止；恢复时重新启动 |

### 10.2 不涉及的能力（不强行添加）

- 麦克风录音
- 实时波形
- 音频播放器
- 网络关系图
- 地图或路线
- 实时数据流（AI 是请求-响应，非流式）

---

## 十一、性能要求

### 11.1 首屏加载

- 当前 bundle：React 18 + React Router + MediaPipe tasks-vision（约 5MB 模型按需加载）。路由未懒加载（`App.tsx` 直接 import 所有页面）。
- **移动端优化**：将 7 个页面改为 `React.lazy` + `Suspense`，减小首屏 bundle。MediaPipe 模型已在 `poseExtraction.ts` 动态 `import`（按需加载），保持。

### 11.2 路由懒加载

```tsx
// App.tsx 改为
const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
// ... 其他页面同理
// Suspense fallback 用 brutal-card loading 风格
```

### 11.3 图表库

- 当前用原生 SVG 折线，无图表库，无性能问题。

### 11.4 视频和音频资源

- 上传视频存内存 Object URL（`videoStore.ts`），页面离开时不释放（跨页面共享）。SessionWorkspace 卸载时不释放 Object URL（由 videoStore 管理）。
- PoseReplay `requestVideoFrameCallback` 循环在卸载时取消（已有）。
- CaptureCalibrator `MediaStream` tracks 在卸载时停止（已有）。

### 11.5 本地模型（MediaPipe）

- `poseExtraction.ts` 动态加载 MediaPipe PoseLandmarker，GPU delegate 优先 + 运行时 CPU fallback（已有）。
- 移动端 GPU 性能弱，可能更多走 CPU fallback，处理时间更长，需在 UI 提示"移动端处理可能较慢"。

### 11.6 Canvas 重绘

- CaptureCalibrator `requestAnimationFrame` 循环 160x90 canvas，移动端无性能问题。

### 11.7 实时数据

- 无流式实时数据。

### 11.8 长列表

- StrokeList 击球数（5-10）、TimelinePage 训练记录（2-3）、ConsistencyHeatmap 行（8），均无长列表，不需虚拟化。

### 11.9 Resize Observer / Scroll Listener / Touch Listener / Worker / Timer / Object URL / MediaStream / AudioContext / requestAnimationFrame

| 资源 | 位置 | 释放时机 |
| --- | --- | --- |
| `requestAnimationFrame` | CaptureCalibrator `rafRef` | `stopCamera` + `useEffect` cleanup |
| `requestVideoFrameCallback` | PoseReplay `rvfcRef` | `stopRvfcLoop` + `useEffect` cleanup |
| `MediaStream` | CaptureCalibrator `streamRef` | `stopCamera` + `useEffect` cleanup |
| Object URL | `videoStore.ts` 内存 Map | 不主动释放（跨页面共享）；页面卸载不释放 |
| `setInterval` / `setTimeout` | 无 | 无 |
| Resize Observer | 无 | 无 |
| Scroll Listener | TrainingCardPage `messagesEndRef.current?.scrollIntoView`（不是 listener） | 无 |
| Touch Listener | 无（用 onClick） | 无 |
| Worker | 无 | 无 |
| AudioContext | 无 | 无 |

### 11.10 移动端额外性能要求

- `will-change` 避免：不滥用 `will-change: transform`，仅在 PoseReplay 全屏模式过渡时用。
- `passive: true`：若有 touchmove listener（当前无），用 passive。
- 图片懒加载：当前无 `<img>`，SVG 内联，无懒加载需求。
- `content-visibility: auto`：长页面（SessionWorkspace、ComparePage）可对非首屏 section 用 `content-visibility: auto` + `contain-intrinsic-size` 提升渲染性能。

---

## 十二、无障碍要求

### 12.1 WCAG AA 对比度

- 当前 token 已满足：`--color-text-primary #0f172a` on `--color-bg-primary #f7f5ef`（对比度 >15:1）；`--color-text-secondary #475569` on cream（对比度 >7:1）；荧光 `--color-brand #ccff00` 上的 `--color-brand-fg #0f172a`（对比度 >15:1）。
- 移动端保持，不降低。

### 12.2 触控目标

- 44×44px 最小（`--touch-target-min`）；舒适 48px（`--touch-target-comfort`）。
- 已在 §七各组件规定。

### 12.3 键盘操作

- 所有交互元素 `<button>` / `<a>` / `<input>` 可 Tab 聚焦。
- Focus 可见：`:focus-visible` outline `--focus-outline`（已有）。
- 顺序：DOM 顺序 = 视觉顺序（移动端单列堆叠后自然满足）。

### 12.4 屏幕阅读器语义

- 语义化 HTML：`<nav>` / `<main>` / `<section>` / `<h1>-<h4>` / `<button>` / `<a>` / `<table>` / `<video>`。
- `aria-label`：图标按钮（已有播放/逐帧）、视频元素、表格 caption。
- `aria-live="polite"`：AI 解读结果、聊天消息、加载态、错误态。
- `aria-current="page"`：底部导航 active 项。

### 12.5 表单 Label

- `.training-chat-input` 需 `<label>` 或 `aria-label`（当前无 label，移动端补）。
- `.uploader-file-input` 需 `aria-label`（隐藏 input）。

### 12.6 错误信息

- `.uploader-error` / `.cc-error` / `.workspace-pose-error` 用 `role="alert"` + `aria-live="assertive"`。

### 12.7 焦点管理

- 路由切换时焦点移到页面顶部 `<h1>`（用 `useEffect` + `ref.focus()`）。
- Bottom Sheet 打开时焦点移到 Sheet，关闭时返回触发元素。
- Modal/全屏视频关闭时焦点返回触发按钮。

### 12.8 字体放大

- 不用 `px` 硬编码字号（除 token 定义）；用 `rem` 在 `html { font-size }` 调整。当前 token 是 `px`，但 `html { font-size: 16px }`，用户可在浏览器缩放。
- 移动端不禁止用户缩放：`<meta name="viewport" content="width=device-width, initial-scale=1">`（不加 `maximum-scale=1, user-scalable=no`）。

### 12.9 不只依赖颜色

- 状态用颜色 + 文字 + 图标：StrokeList 状态标签有文字（有效/排除/待审核）+ 颜色；ForehandChecklist 状态有文字（良好/注意/待改进/数据不足）+ 颜色 + 左边框色；ConsistencyHeatmap 有文字（稳定/波动/离散）+ 颜色。
- 移动端保持。

### 12.10 prefers-reduced-motion

- `tokens.css` 已有 `@media (prefers-reduced-motion: reduce)` 全局降低动效（已有）。
- 移动端保持，不新增复杂动画。

### 12.11 图表文字替代

- TrendChart / TimelinePage 折线图需 `aria-label` 描述指标 + min/max + 趋势。
- ConsistencyHeatmap `<caption>` 描述表格内容。
- PoseReplay / PoseOverlay SVG 需 `role="img"` + `aria-label` 描述当前帧阶段。

### 12.12 不禁止用户缩放页面

- `index.html` 的 `<meta name="viewport">` 不得加 `user-scalable=no` 或 `maximum-scale=1`。
- 检查 `rallytrace/index.html`，确保 viewport meta 正确。

---

## 十三、测试与验收

### 13.1 测试矩阵

| 设备/尺寸 | 类型 | 必测页面 |
| --- | --- | --- |
| iPhone SE 375×667 | iOS Safari | 全部 7 页 |
| iPhone 14 390×844 | iOS Safari | 全部 7 页 |
| iPhone 14 Pro Max 430×932 | iOS Safari | Session/Compare/Timeline |
| Galaxy S20 360×800 | Android Chrome | 全部 7 页 |
| Pixel 7 412×915 | Android Chrome | Session/Compare/Timeline |
| Galaxy Fold 内屏 768×600（折叠态） | Android Chrome | Session/Compare |
| iPad Mini 768×1024 竖 | iOS Safari | Session/Compare/Timeline |
| iPad Pro 11 1024×768 横 | iOS Safari | Session/Compare |
| 320px 窄屏（DevTools 自定义） | 任意 | HomePage/Upload/Session |
| 横屏 iPhone 14 844×390 | iOS Safari | Session（PoseReplay 全屏）/Compare |
| Touch Pointer（DevTools） | 模拟触摸 | 全部交互 |
| 慢速 3G（DevTools throttle） | 网络 | Upload（MediaPipe 模型下载）/Session（示例视频） |
| 页面刷新 | 浏览器 | Session（sessionStorage 持久化验证） |
| 浏览器返回 | 物理返回 | Session → Compare → Session |
| 键盘弹出 | 软键盘 | TrainingCardPage 聊天 |
| 长文本 | 内容 | 假数据超长 session title |
| 空状态 | 内容 | StrokeList 无击球（seed 始终有数据，模拟空） |
| 错误状态 | 内容 | Upload 处理失败、AI 解读失败、摄像头权限拒绝 |
| 连续操作 | 交互 | 快速切换 stroke、快速点击 AI 解读 |
| 桌面端回归 | 桌面 | 全部 7 页在 1280px 无回归 |

### 13.2 移动端 E2E 验收流程（项目专属，完整操作步骤）

**流程一：核心上传→分析→查看（最关键）**

1. 在 iPhone 14（390×844）iOS Safari 打开 `/`。
2. 验证底部 Tab Bar 显示 5 项，首页 active（荧光绿条）。
3. 点击底部"上传"Tab，进入 `/upload`。
4. 验证拖拽区显示"点击选择视频"（移动端文案），触控区 ≥44px。
5. 点击"使用示例视频快速体验"按钮。
6. 验证处理进度条显示（加载视频→提取姿态→检测击球→计算指标），移动端处理可能 30-60 秒，显示"移动端处理可能较慢"提示。
7. 处理完成后自动跳转 `/session/uploaded`。
8. 验证 SessionWorkspace 单列布局：PoseReplay 视频区在顶部全宽，下方 StrokeList，再下方 MetricCard、ForehandChecklist、AI 教练。
9. 点击 StrokeList 第 2 个击球，验证 PoseReplay 视频跳到对应帧，骨架对齐视频中的人。
10. 点击 PoseReplay 播放按钮，验证视频按正常速度播放，骨架随视频同步移动。
11. 拖动 `.pose-replay-slider` thumb（24px），验证视频跳转。
12. 点击 `.pose-replay-dot`（14px + 44px 触控区），验证跳帧。
13. 滚动到 ForehandChecklist，切换水平（BEGINNER→INTERMEDIATE），验证要点列表更新。
14. 点击某个要点的"视频"按钮，验证跳转到对应阶段帧。
15. 滚动到 AI 教练，点击"生成 AI 解读"，验证加载态→解读文本→置信度分级显示。
16. 滚动到底部，验证底部 Sticky Action Bar 显示"对比 →"按钮，不遮挡 ConsistencyHeatmap 最后一行。
17. 点击"对比 →"，进入 `/compare`。
18. 验证 ComparePage 单列布局：指标对比卡、骨架叠加、证据卡、技术要点、训练卡纵向堆叠。
19. 横屏旋转，验证 PoseReplay 全屏模式（若在 Session 页）或 ComparePage 布局调整。
20. 浏览器返回，回到 SessionWorkspace，验证状态保留（selectedStroke、AI 解读）。
21. 刷新页面，验证 sessionStorage 持久化（uploaded session 仍在）。

**流程二：训练计划闭环**

1. 从 `/` 点击底部"计划"Tab，进入 `/training-card`。
2. 验证今日 3 件事列表显示，checkbox 可触控（24px + label 44px）。
3. 勾选第 1 项，验证进度更新"已完成 1/3"。
4. 点击"保存训练重点"按钮，验证底部 Sticky Action Bar 按钮变 disabled + 显示"已保存训练重点"。
5. 滚动到 AI 聊天，点击 textarea，验证软键盘弹出且不遮挡输入框。
6. 输入"为什么选择这个训练重点？"，点击"发送"按钮（Enter 不发送）。
7. 验证消息列表出现 user + assistant 消息，自动滚动到底部。
8. 关闭键盘，点击底部"上传"Tab，进入 `/upload`。
9. 验证首页训练重点横幅显示（HomePage 同样显示）。
10. 浏览器返回到 `/training-card`，验证聊天历史保留（组件 state）。

**流程三：时间线追踪**

1. 从 `/` 点击底部"时间线"Tab，进入 `/timeline`。
2. 验证概览 4 项单列（390px）显示。
3. 滚动到大趋势图，验证 SVG 折线不变形。
4. 点击数据点（8px + 44px 触控区），验证跳转 `/session/:id`。
5. 浏览器返回，验证回到 `/timeline`。
6. 滚动到指标切换器，横向滑动（4 按钮），切换指标，验证大图更新。
7. 滚动到训练记录列表，点击一个 session，验证跳转。
8. 浏览器返回，验证状态保留（selectedMetric）。

**桌面端回归**：在 1280px 桌面 Chrome 打开全部 7 页，验证布局无回归（顶部导航横排、三栏 SessionWorkspace、2 列 ComparePage 网格等）。

---

## 十四、代码实现约束

### 14.1 共享规则

- **共享业务逻辑**：`src/services/*` 不动。
- **共享状态管理**：`src/hooks/*`（`useSessionStore` / `usePoseReplay` / `useForehandAnalysis`）不动；`sessionStorage` / `localStorage` / 内存 Map 不动。
- **共享 API**：`src/services/aiExplanation.ts` / `src/config/ai.ts` 不动。
- **共享 Design Tokens**：`src/styles/tokens.css` 追加移动端 token，不重建。
- **共享基础 UI 组件**：`brutal-btn` / `brutal-card` / `brutal-tag` 不动 CSS 类名，仅媒体查询覆盖。
- **仅在必要时建立 Mobile Variant**：优先 CSS 媒体查询；组件结构变化时才建 Mobile Variant（如底部 Tab Bar、Sticky Action Bar 是新增组件）。

### 14.2 CSS 优先

- 能用 CSS 媒体查询解决的（网格列数、padding、字号），不用 JS。
- 不遍布 `window.innerWidth` 判断。
- 不主要依赖 `user-agent` 嗅探（除非检测 iOS Safari 特定行为如 `requestVideoFrameCallback` 支持，已有 feature detection）。

### 14.3 不创建大量 MobileCopy 页面

- 禁止 `HomeMobilePage.tsx` / `SessionWorkspaceMobile.tsx` 等整页复制。
- 同一页面组件内用 CSS 媒体查询 + 必要时 `useMediaQuery` hook 切换局部 JSX。

### 14.4 不维护两套业务逻辑

- 业务逻辑（services/hooks/data）只有一套，桌面和移动共用。

### 14.5 不破坏桌面端

- 桌面端 1280px 布局回归测试必须通过。
- 不删除现有 CSS 类名（可追加，不改名）。
- 不删除现有组件 props。

### 14.6 不删除现有功能

- 7 条路由保留。
- 所有按钮、状态、数据展示保留。
- MediaPipe 骨架提取、AI 解读、训练重点存储、sessionStorage 持久化保留。

---

## 十五、执行顺序

后续 Agent 必须按以下顺序开发，每步完成后验证再进入下一步：

1. **审查当前项目和真实 UI**：阅读 `rallytrace/src/` 全部页面、组件、tokens.css、App.tsx，理解 7 条路由和 9 个组件。运行 `npm run dev` 在浏览器实际浏览全部页面（桌面 1280px + DevTools 移动模拟 390px）。
2. **建立移动端适配矩阵**：基于 §六逐页面方案，列出每页面的桌面结构、移动布局、需要改的 CSS 文件、需要新增的组件。
3. **补充响应式 Design Tokens**：在 `tokens.css` 追加 §3.2 移动端 token（touch-target / safe-area / mobile-layout / mobile-motion）+ §四断点字号覆盖。验证 `tsc` 无错误。
4. **重构全局布局与导航**：改 `Layout.tsx` + `Layout.css`，桌面顶部导航保留，移动端（≤768px）改底部 Tab Bar + 顶部紧凑栏。新增 `MobileTabBar` 组件。验证桌面 1280px 无回归。
5. **重构基础组件 Mobile Variant**：`brutal-btn` / `brutal-tag` / PoseReplay 控件 / StrokeList / ForehandChecklist / TrendChart / ConsistencyHeatmap 的 CSS 媒体查询补充（触控目标、padding、字号）。清理 §3.4 硬编码。验证 `tsc` + 单测通过。
6. **逐页面适配**：按 §六 7 个页面顺序（HomePage → SetupGuide → UploadPage → SessionWorkspace → ComparePage → TrainingCardPage → TimelinePage）逐个适配 CSS + 必要 JSX 调整。每页适配后浏览器验证 390px + 1280px。
7. **处理专项复杂组件**：PoseReplay（横屏全屏 + 触控扩大）、CaptureCalibrator（getUserMedia 移动端兼容）、ConsistencyHeatmap（横向滚动提示）、TrendChart（数据点触控扩大）、PoseOverlay（SVG 响应式）。
8. **处理横竖屏和浏览器兼容**：`dvh` / `svh` / safe-area / `visualViewport` 键盘监听 / `visibilitychange` 后台暂停 / `orientationchange` 重布局。
9. **优化性能与资源释放**：路由 `React.lazy` + `Suspense`；`content-visibility: auto` 长页面；验证 rVFC / rAF / MediaStream 卸载释放。
10. **补充自动化测试**：扩展 `src/__tests__/` 单测覆盖移动端组件渲染（`pages.render.test.tsx` 加移动 viewport）；E2E 脚本覆盖 §13.2 三条流程。
11. **执行移动端 E2E**：DevTools 移动模拟 + 真机（如有）跑 §13.2 三条流程 + §13.1 测试矩阵。
12. **执行桌面端回归**：1280px 桌面 Chrome 跑全部 7 页，验证无回归。
13. **修复问题**：记录 bug，逐个修复，回归测试。
14. **输出最终报告**：报告包含——修改文件清单、新增组件清单、清理的硬编码清单、测试结果（单测 + E2E + 桌面回归）、已知限制（如 iOS Safari `requestVideoFrameCallback` 降级）、后续优化建议。

---

## 十六、生成结果要求

本 Prompt 已满足以下要求：

1. **可直接复制交给 TRAE 执行**：完整开发 Prompt，含项目定义、继承规则、Token、断点、全局结构、逐页面方案、逐组件方案、专项复杂组件、交互规则、兼容性、性能、无障碍、测试、代码约束、执行顺序。
2. **绑定当前项目真实页面/组件/功能**：7 条路由（`/` `/setup` `/upload` `/session/:id` `/compare` `/training-card` `/timeline`）、9 个组件（Layout/VideoUploader/PoseReplay/PoseOverlay/MetricCard/TrendChart/ConsistencyHeatmap/StrokeList/ForehandChecklist/CaptureCalibrator）、真实 token（`--color-brand #ccff00` 等）、真实用户流（上传→分析→对比→训练卡→时间线）。
3. **不含"根据实际情况""按需处理"模糊语**：每项均有具体判断（如"PoseReplay 横屏全屏用 `position: fixed; inset: 0; z-index: --z-modal`"）。
4. **明确列出每个主要页面移动端方案**：§六 7 个页面均有桌面结构/移动风险/内容优先级/布局/复用组件/Mobile Variant/验收标准。
5. **明确列出最复杂的移动端适配难点**（见下方总结，共 6 项）。
6. **包含项目专属完整移动端 E2E 验收流程**：§13.2 三条流程含具体操作步骤。
7. **不含通用功能**：无麦克风录音、无网络图、无地图、无音频播放器（项目不涉及）。
8. **不重新定义产品功能**：7 条路由保留，所有功能保留。
9. **不改变产品视觉风格**：保持 Athletic Neo-Brutalism，复用现有 token。
10. **不输出代码实现**：本 Prompt 仅含 token 示例和 CSS 媒体查询示例（作为规格说明），实际开发由后续 Agent 执行。

---

## 附录：项目专属移动端适配难点总结（最复杂的 6 项）

1. **SessionWorkspace 两栏工作台重排**（`1fr 340px` → 单列，内容顺序重排：PoseReplay → StrokeList → MetricCard → ForehandChecklist → AI 教练，且不破坏 `usePoseReplay` / `useForehandAnalysis` 数据流依赖）。
2. **PoseReplay 视频 + SVG 骨架叠加 + rVFC 同步在移动端的触控与全屏**（`requestVideoFrameCallback` iOS 15.4+ 降级 `onTimeUpdate`、控制按钮触控 ≥44px、横屏全屏 `position: fixed` + body scroll lock、卸载时取消 rVFC 循环）。
3. **ConsistencyHeatmap HTML 表格横向溢出**（击球列数动态变化、首列/末列 `position: sticky` 保留、横向滚动 vs 垂直页面滚动冲突、单元格 `title` 在移动端不显示需 `aria-label`）。
4. **CaptureCalibrator getUserMedia 移动端兼容**（iOS Safari HTTPS + 用户手势 + `playsInline`、Android Permissions-Policy、权限拒绝错误处理、`MediaStream` tracks 卸载释放、`requestAnimationFrame` 循环 cleanup）。
5. **TrendChart / TimelinePage SVG 折线 + HTML 数据点触控**（`preserveAspectRatio="none"` 拉变形但 `non-scaling-stroke` 保线宽、8px 数据点用 `::before` 扩大触控区到 44px、日期 tick 在窄屏简化）。
6. **TrainingCardPage AI 聊天 textarea + 软键盘 + Sticky Action Bar**（textarea font-size 16px 防 iOS 缩放、Enter 不发送用发送按钮、软键盘弹出时 `visualViewport` 监听让 Sticky Bar 上移、`scrollIntoView` 输入框、消息列表 `max-height` 适配横竖屏）。

---

## 附录：与普通通用 Prompt 相比，本 Prompt 增加的项目专属要求

1. **绑定 7 条真实路由和 9 个真实组件**，而非通用"页面和组件"。
2. **复用真实 Design Tokens**（`--color-brand #ccff00` 等），明确禁止新建第二套颜色体系。
3. **识别并要求清理真实硬编码**（SetupGuide.css 36px/28px、VideoUploader.css emoji、SessionWorkspace inline fontSize:10px、重复的 `.tag-stable`/`.tag-focus`/`.ai-coach` 类）。
4. **针对 MediaPipe PoseLandmarker 移动端特性**（GPU→CPU fallback、rVFC iOS 15.4+ 降级、模型 5MB 按需加载、处理时间更长提示）。
5. **针对 sessionStorage/localStorage/内存 Map 真实数据流**（上传视频 Object URL 跨页面共享不释放、训练重点 localStorage、刷新持久化验证）。
6. **PoseReplay 视频+骨架对齐真实实现**（`findFrameIndexByTime` + `videoAspect` viewBox 匹配、`pointer-events: none` SVG 不响应手势、不改变 `usePoseReplay` 逻辑仅 CSS 切换全屏）。
7. **ConsistencyHeatmap 真实 sticky 列结构**（首列 `.ch-corner`/`.ch-row-header` + 末列 `.ch-consistency-col`/`.ch-consistency-cell` 已有 `position: sticky`，移动端保留 + 横向滚动提示）。
8. **ForehandChecklist 真实水平切换 + 基线标注**（3 级 BEGINNER/INTERMEDIATE/ADVANCED + `annotateWithBaseline` 个人基线、移动端保留 Segmented Control）。
9. **AI 解读真实置信度分级**（high ≥0.75 / medium 0.6-0.74 / low <0.6 + disclaimer、移动端保留分级展示）。
10. **E2E 验收流程含真实操作步骤**（点击 StrokeList 第 2 个击球验证 PoseReplay 跳帧、点击 ForehandChecklist "视频"按钮跳阶段、拖 slider thumb 24px、横屏旋转验证 PoseReplay 全屏、刷新验证 sessionStorage 持久化）。
