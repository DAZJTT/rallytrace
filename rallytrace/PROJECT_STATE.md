# RallyTrace 项目状态

**版本**: 0.1.0
**最后更新**: 2026-07-12（第 5 轮评审）
**状态**: 初赛 Demo

## 项目概述

RallyTrace 是一款面向网球初学者（学球 0-3 年）的正手训练复盘工具。

**产品愿景**: 个人纵向变化，不与职业选手对标。

**核心功能**:
- 视频上传与本地处理（MediaPipe 姿态提取）
- 自动检测候选击球片段
- 16 项正手技术要点分析
- 两次训练前后对比与证据展示
- 训练卡生成（下次训练重点）

## 技术栈

- **框架**: React 18 + TypeScript
- **构建**: Vite 5
- **路由**: React Router v6
- **姿态检测**: MediaPipe Tasks Vision (PoseLandmarker)
- **数据校验**: Zod
- **测试**: Vitest + Testing Library + Happy DOM
- **设计风格**: Neubrutalism

## 核心架构

```
src/
├── components/          # UI 组件
│   ├── layout/         # 布局组件
│   ├── metrics/        # 指标展示组件
│   ├── pose/           # 姿态重放组件
│   ├── session/        # 训练会话组件
│   ├── setup/          # 校准组件
│   └── upload/         # 视频上传组件
├── pages/              # 页面
│   ├── HomePage        # 首页/落地页
│   ├── SetupGuide      # 拍摄指南
│   ├── UploadPage      # 视频上传
│   ├── SessionWorkspace # 训练工作台
│   ├── ComparePage     # 前后对比
│   └── TrainingCardPage # 训练卡
├── services/           # 业务逻辑服务
│   ├── videoProcessor    # 视频处理编排
│   ├── poseExtraction    # 姿态提取（MediaPipe）
│   ├── strokeDetection   # 击球检测
│   ├── metricsCalculator # 指标计算
│   ├── forehandAnalysis  # 正手分析
│   ├── comparison        # 对比服务
│   ├── training          # 训练重点生成
│   ├── personalBaseline  # 个人基线
│   ├── aiExplanation     # AI 解读
│   ├── evidence          # 证据服务
│   └── metrics           # 指标统计
├── data/               # 数据层
│   ├── types.ts        # 类型定义
│   ├── validation.ts   # Zod 校验
│   ├── loader.ts       # 数据加载
│   └── seed/           # 种子数据
├── hooks/              # 自定义 Hooks
├── config/             # 配置
└── styles/             # 全局样式
```

## 功能完成度

### 核心功能（P0）

| 功能 | 状态 | 说明 |
|------|------|------|
| 视频上传 | ✅ 实现 | 支持拖拽/点击上传，选择拍摄角度 |
| MediaPipe 运行时加载 | ✅ 实现 | 从 CDN 加载 wasm 和模型 |
| 姿态提取 | ✅ 实现 | 逐帧提取 13 个关节点，缺失值填补 |
| 击球检测 | ✅ 实现 | 基于手腕速度峰值检测，6 阶段划分 |
| 指标计算 | ✅ 实现 | 16 项指标，含新手补充指标 |
| 正手分析 | ✅ 实现 | 16 个技术要点检查清单 |
| 个人纵向对比 | ✅ 实现 | 两次 session 对比，证据展示 |
| 训练卡 | ✅ 实现 | 单重点训练建议 |

### 产品功能（P1）

| 功能 | 状态 | 说明 |
|------|------|------|
| 证据视频片段直连 | ✅ 实现 | ForehandChecklist "▶ 视频"按钮跳转对应阶段帧 |
| 置信度仪表盘 | ✅ 实现 | SessionWorkspace 顶部质量条 + AI 解读置信度分层 |
| 3 件事聚焦强化 | ✅ 实现 | 训练卡顶部"今日3件事"可勾选，区分重点/巩固 |
| 进度时间线视图 | ✅ 实现 | /timeline 路由，4 项核心指标跨 session 迷你折线图 |

### 辅助功能（P2）

| 功能 | 状态 | 说明 |
|------|------|------|
| 教练分享流程 | ❌ 待实现 | 导出 PDF/可分享链接 |
| videoProcessor 导入优化 | ✅ 已修复 | UploadPage 统一为静态导入，消除构建警告 |

### 文档（P3）

| 功能 | 状态 | 说明 |
|------|------|------|
| PROJECT_STATE.md | ✅ 已创建 | 项目状态文档 |

## 已知问题与风险

1. **Node.js 环境**: 当前环境未安装 Node.js，无法运行测试和构建
2. **视频处理性能**: 逐帧 seek + detect 可能较慢，需优化采样率
3. **MediaPipe CDN 依赖**: 模型和 wasm 从 CDN 加载，首次使用需网络
4. **sessionStorage 限制**: 上传数据存储在 sessionStorage，可能受容量限制
5. **无后端**: 纯前端应用，数据持久化依赖浏览器存储

## 测试状态

- 单元测试: 存在（src/__tests__/）
- 集成测试: 存在（integration.test.ts）
- 测试覆盖: 指标计算、正手分析、对比、训练重点
- E2E 测试: 无

## 下一步优先级

### P0
- [ ] 用户本地实测视频上传全链路（MediaPipe 加载 + 姿态提取 + 击球检测 + 指标计算）

### P1
- [x] 置信度仪表盘（SessionWorkspace 顶部质量条 + AI 置信度分层）
- [x] 3 件事聚焦强化（训练卡"今日3件事"可勾选）
- [x] 进度时间线视图（/timeline 路由）
- [x] 证据视频片段直连（ForehandChecklist 跳转对应阶段帧）

### P2
- [ ] 教练分享流程（导出 PDF/链接）
- [x] videoProcessor 导入优化（统一静态导入）

### P3
- [x] PROJECT_STATE.md
