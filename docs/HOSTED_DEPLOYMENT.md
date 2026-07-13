# RallyTrace 部署文档

## 一、公开 HTTPS 地址

| 角色 | 平台 | HTTPS 地址 | 状态 |
|---|---|---|---|
| **第三备用（已上线）** | GitHub Pages | https://dazjtt.github.io/rallytrace/ | ✅ 已部署验证 |
| **主平台（推荐）** | EdgeOne Makers | 待用户控制台部署后生成 | ⏳ 待部署 |
| **备用平台** | Vercel | 待用户控制台部署后生成 | ⏳ 待部署 |

> 评委可立即使用 GitHub Pages 地址体验。EdgeOne/Vercel 部署后获得国内访问更优的地址。

## 二、GitHub Pages 部署详情（已上线）

### 访问地址
```
https://dazjtt.github.io/rallytrace/
```

### 部署项目
- **GitHub 仓库**：https://github.com/DAZJTT/rallytrace
- **部署分支**：`gh-pages`（构建产物）
- **源码分支**：`main`
- **GitHub Pages 配置**：`gh-pages` 分支 `/` 目录

### 构建命令
```bash
# GitHub Pages 版本（base 路径 /rallytrace/）
cd rallytrace
VITE_BASE=/rallytrace/ npm run build
cp dist/index.html dist/404.html  # SPA fallback
```

### 更新方式
```bash
# 1. 修改源码后提交到 main 分支
git add -A && git commit -m "update" && git push origin main

# 2. 重新构建 GitHub Pages 版本
cd rallytrace
VITE_BASE=/rallytrace/ npm run build
cp dist/index.html dist/404.html

# 3. 推送到 gh-pages 分支
cd dist
git add -A && git commit -m "deploy: update"
git push -f origin gh-pages
```

### 回滚方式
```bash
# 回滚到上一个 gh-pages 提交
cd rallytrace/dist
git log --oneline -5  # 查看历史
git reset --hard HEAD~1  # 回滚一次
git push -f origin gh-pages
```

### 控制台路径
- GitHub 仓库设置：https://github.com/DAZJTT/rallytrace/settings/pages
- 构建日志：https://github.com/DAZJTT/rallytrace/actions（如使用 Actions）

## 三、EdgeOne Makers 部署指南（主平台，待用户操作）

### 人工闸门：EdgeOne 控制台 Git 集成部署

1. **打开** EdgeOne Makers 控制台：https://edgeone.cloud.tencent.com/pages
2. **登录**：使用腾讯云账号或微信扫码登录
3. **创建项目**：点击「创建项目」→ 选择「从 Git 仓库导入」
4. **授权 GitHub**：首次需授权 EdgeOne 访问 GitHub 仓库
5. **选择仓库**：选择 `DAZJTT/rallytrace`
6. **填写配置**：

| 配置项 | 值 |
|---|---|
| Root Directory | `rallytrace` |
| Framework Preset | Vite（或 Other）|
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node 版本 | 18 或 20 |

7. **环境变量**：无需配置（生产环境已禁用 AI）
8. **点击部署**：等待构建完成（约 1-2 分钟）
9. **获取地址**：平台自动分配 `*.edgeone.app` HTTPS 地址

### 更新方式
- 推送代码到 GitHub `main` 分支 → EdgeOne 自动触发重新部署

### 回滚方式
- 在 EdgeOne 控制台「部署历史」中选择历史版本一键回滚

### 构建日志位置
- EdgeOne 控制台 → 项目详情 → 部署列表 → 点击具体部署查看日志

## 四、Vercel 部署指南（备用平台，待用户操作）

### 人工闸门：Vercel 控制台 Git 集成部署

1. **打开** Vercel 控制台：https://vercel.com/new
2. **登录**：使用 GitHub 账号一键登录（推荐）
3. **导入仓库**：选择 `DAZJTT/rallytrace`
4. **填写配置**：

| 配置项 | 值 |
|---|---|
| Root Directory | `rallytrace` |
| Framework Preset | Vite |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node 版本 | 20.x（默认）|

5. **环境变量**：无需配置
6. **点击 Deploy**：等待构建完成（约 1-2 分钟）
7. **获取地址**：平台自动分配 `*.vercel.app` HTTPS 地址

### 更新方式
- 推送代码到 GitHub `main` 分支 → Vercel 自动触发重新部署

### 回滚方式
- Vercel 控制台 → Deployments → 选择历史部署 → 点击「Instant Rollback」

### 构建日志位置
- Vercel 控制台 → 项目 → Deployments → 点击具体部署 → Build Logs

## 五、通用构建配置

### Node 版本
- **要求**：18+（Vite 5 最低要求）
- **推荐**：20.x（LTS）

### 构建命令
```bash
npm run build
# 等同于：tsc -b && vite build --config vite.config.mjs
```

### 输出目录
```
rallytrace/dist/
├── index.html
├── 404.html              # GitHub Pages SPA fallback
├── _redirects            # EdgeOne/Netlify SPA fallback
├── favicon.svg
├── assets/
│   ├── index-*.js        # 主 bundle (~185KB, gzip 60KB)
│   ├── index-*.css       # 主样式 (~36KB, gzip 6KB)
│   └── *.js / *.css      # 懒加载页面 chunks
├── mediapipe/
│   ├── pose_landmarker_lite.task  # 5.5MB 姿态识别模型
│   └── wasm/                      # 22MB MediaPipe WASM 运行时
└── sample/
    ├── tennis-forehand.mp4        # 6.3MB 示例视频
    ├── 正式测试视频.mp4             # 6.4MB 示例测试视频
    └── 示例视频.mp4                # 示例视频
```

### 环境变量
生产构建使用 `.env.production`：
```
VITE_AI_ENABLED=false
VITE_DEEPSEEK_API_KEY=
VITE_DEEPSEEK_MODEL=deepseek-chat
VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
```
> 所有变量非私密，可安全暴露到前端 bundle。AI 功能已禁用，使用规则模板降级。

### Vite 配置（base 路径自适应）
```js
// vite.config.mjs
export default defineConfig({
  base: process.env.VITE_BASE || '/',  // GitHub Pages 用 VITE_BASE=/rallytrace/
  // ...
});
```

### React Router 配置（basename 自适应）
```tsx
// main.tsx
<BrowserRouter basename={import.meta.env.BASE_URL}>
```
> 自动适配根域名（Vercel/EdgeOne）和子路径（GitHub Pages）。
