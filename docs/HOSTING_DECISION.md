# RallyTrace 托管平台选择报告

## 一、项目架构分类：A 类纯静态前端

| 维度 | 实际情况 |
|---|---|
| 前端框架 | Vite 5.4 + React 18.3 + TypeScript 5.5 |
| 包管理器 | npm |
| Node 版本要求 | 18+（Vite 5 要求）|
| build 命令 | `npm run build`（即 `tsc -b && vite build --config vite.config.mjs`）|
| build 输出目录 | `rallytrace/dist` |
| 纯静态 SPA | ✅ 是 |
| SSR | ❌ 无 |
| 常驻后端 (Node/Python) | ❌ 无 |
| Serverless Function | ❌ 不需要（AI 已在生产环境降级为规则模板）|
| 数据库 | ❌ 无 |
| 持续文件存储 | ❌ 无（视频/姿态数据全部本地内存 + localStorage）|
| WebSocket | ❌ 无 |
| 长后台任务 | ❌ 无（姿态提取在浏览器 WASM 完成）|
| 必须隐藏的 API Key | ❌ 无（生产构建已通过 `VITE_AI_ENABLED=false` 禁用 AI）|
| 音频/视频/姿态分析位置 | 浏览器本地（MediaPipe WASM + 自托管模型）|
| Seed Data / Replay | 使用 localStorage + 内存存储，示例视频自托管 |
| 运行时外部请求 | 仅 DeepSeek API（生产已禁用，降级到规则模板）|
| 外部字体/CDN | ❌ 无（已全部本地化）|
| 浏览器权限 | 仅文件选择（用户上传视频）|
| 构建产物体积 | ~28MB（含 MediaPipe 模型 5.5MB + WASM 22MB + 示例视频 13MB）|

**分类依据**：构建后只有 HTML、CSS、JS 和静态资源；所有核心逻辑在浏览器运行；不需要私密 Key；不需要数据库。完全符合 A 类定义。

## 二、平台评分表

| 平台 | 兼容性 (30%) | 国内访问风险 (20%) | 后端支持 | 部署复杂度 (20%) | HTTPS/域名 (10%) | 密钥安全 (10%) | 回滚/日志 (10%) | 综合评分 |
|---|---|---|---|---|---|---|---|---|
| **EdgeOne Makers** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | 不需要 | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | **4.5** |
| **Vercel** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | 不需要 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | **4.3** |
| **Netlify** | ⭐⭐⭐⭐⭐ | ⭐⭐ | 不需要 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | **3.9** |
| **GitHub Pages** | ⭐⭐⭐⭐ | ⭐ | 不需要 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | **3.4** |

### 详细分析

#### EdgeOne Makers
- **兼容性**：纯静态 SPA 完美适配，支持 `_redirects` SPA fallback
- **国内访问**：腾讯云基础设施，国内节点最优，中国大陆三大运营商访问稳定
- **部署复杂度**：支持 Git 集成和 CLI 直接上传两种方式
- **主要风险**：首次 CLI 授权流程较繁琐（浏览器回调），控制台 Git 集成为推荐方式

#### Vercel
- **兼容性**：Vite 官方一级支持，零配置构建
- **国内访问**：Vercel CDN 国内访问存在波动，部分网络较慢
- **部署复杂度**：Git 集成一键部署，自动构建
- **主要风险**：国内访问质量不如 EdgeOne

#### Netlify
- **兼容性**：支持纯静态 SPA，`_redirects` 原生支持
- **国内访问**：国内访问不稳定，弱于 Vercel
- **不选原因**：国内访问质量不如 EdgeOne 和 Vercel

#### GitHub Pages
- **兼容性**：纯静态可用，需配置 `base` 路径和 404.html SPA fallback
- **国内访问**：国内访问经常被墙，访问质量极差
- **不选为主平台原因**：国内访问质量不可靠
- **定位**：仅作为纯静态低优先级备用

## 三、最终选择

| 角色 | 平台 | HTTPS 域名格式 | 状态 |
|---|---|---|---|
| **主平台（推荐）** | 腾讯云 EdgeOne Makers | `*.edgeone.app` | ⏳ 待用户控制台部署 |
| **备用平台** | Vercel | `*.vercel.app` | ⏳ 待用户控制台部署 |
| **第三备用（已上线）** | GitHub Pages | `dazjtt.github.io/rallytrace/` | ✅ 已部署并验证 |

### 主平台选择 EdgeOne Makers 的理由
1. 中国大陆访问稳定性最优（腾讯云国内节点）
2. 纯静态 SPA 完美适配，无需后端
3. 平台分配域名，无需自定义域名
4. HTTPS 自动启用
5. 支持 Git 集成自动部署

### 备用平台选择 Vercel 的理由
1. Vite 官方一级支持，构建配置零调整
2. Git 集成一键部署
3. 平台分配 `.vercel.app` 域名
4. 与 EdgeOne 基础设施完全独立

### 未选择其他平台的原因
- **Netlify**：国内访问质量弱于 Vercel，无显著优势
- **GitHub Pages**：国内访问经常被墙，仅作为最后备用
- **Cloudflare Pages**：国内访问质量不稳定，且不在候选列表中

## 四、部署环境详情

### 代码仓库
- **GitHub**：https://github.com/DAZJTT/rallytrace
- **分支**：`main`（源码）、`gh-pages`（GitHub Pages 构建产物）

### 构建配置
- **Node 版本**：18+（推荐 20）
- **Install Command**：`npm install`
- **Build Command**：`npm run build`
- **Output Directory**：`dist`
- **Root Directory**：`rallytrace`

### 环境变量
| 变量名 | 值 | 说明 |
|---|---|---|
| `VITE_AI_ENABLED` | `false` | 生产环境禁用 AI，使用规则模板降级 |
| `VITE_DEEPSEEK_API_KEY` | （空） | 不需要 API Key |
| `VITE_DEEPSEEK_MODEL` | `deepseek-chat` | 默认模型（不使用）|
| `VITE_DEEPSEEK_BASE_URL` | `https://api.deepseek.com/v1` | 默认 API 地址（不使用）|

> 生产构建中 AI 功能已完全禁用，无需任何私密 Key。规则模板提供完整的解释和训练计划功能。

### SPA Fallback 配置
- **EdgeOne**：`public/_redirects` → `/* /index.html 200`
- **Vercel**：`vercel.json` → `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`
- **GitHub Pages**：`404.html`（index.html 副本，GitHub Pages 自动作为 404 响应体）
