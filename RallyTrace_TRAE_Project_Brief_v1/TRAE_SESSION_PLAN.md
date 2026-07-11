# RallyTrace — TRAE 分会话开发计划

## Session 1：工程、数据与首页

```text
请先阅读 README.md、.trae/rules/project-rules.md 和 RALLYTRACE_TRAE_PRODUCT_SPEC.md。

本轮只完成：
1. Vite + React + TypeScript 工程；
2. TypeScript 严格模式；
3. 首页、拍摄引导和 /demo 路由；
4. 接入 seed_data/rallytrace_sessions.json，并定义严格类型；
5. Seed Data 解析错误状态；
6. 建立基础主题和响应式布局；
7. 添加 dev、build、test scripts；
8. 运行测试和 npm run build。

不要接入 MediaPipe，不做指标比较。开始前先给出文件清单和验收方案。
```

## Session 2：Session 工作台与候选击球审核

```text
本轮实现训练 Session 工作台。

要求：
1. 两个 Session 可切换；
2. 左侧显示候选正手列表和置信度；
3. 用户可标记 VALID 或 EXCLUDED；
4. 状态变化后有效样本数和指标统计即时重算；
5. 中部先实现 SVG 动作示意或视频占位，不接真实姿态模型；
6. 右侧显示当前击球四项指标与限制；
7. 添加 getValidStrokes、median 和 IQR 测试；
8. 完成后运行测试和 npm run build。
```

## Session 3：姿态重放与动作峰值代理点

```text
本轮只实现 Seed Data 驱动的动作重放视觉。

要求：
1. 使用 SVG/Canvas 绘制简化人体骨架；
2. 时间滑块控制 8—12 个示意关键帧；
3. 标记“动作峰值代理点”；
4. 展示 start、peak、end 三个阶段；
5. 明确标注示意姿态，不写成真实三维测量；
6. 允许用户微调 peakSec，仅影响当前 Demo 状态；
7. 不接入外部模型和后端。
```

## Session 4：前后比较与训练卡

```text
本轮完成前后比较和下一次训练卡。

要求：
1. 计算两次训练四项指标的中位数、离散度和样本数；
2. 不显示总分；
3. 选择三组最能说明变化的前后击球证据；
4. 左右同步重放；
5. 使用确定性规则生成一个训练重点；
6. 每个结论显示置信度与限制；
7. 添加比较和训练重点选择函数测试；
8. 完成后运行全部测试和 npm run build。
```

## Session 5：可选上传质量检查、体验打磨与交付

```text
先完成主链路回归，再决定是否实现实验性上传。

必须完成：
1. 首页—Session—对比—训练卡完整检查；
2. 加载、错误、空状态和重置；
3. 1280px 和 390px 响应式检查；
4. 搜索并清理无关模板文字和历史工具名称；
5. 运行全部测试和 npm run build；
6. 输出 90 秒演示脚本和部署建议。

如果以上全部通过且时间充足，再在 EXPERIMENTAL_POSE=false Feature Flag 后增加：
- 本地视频文件选择；
- 文件类型、大小、时长和分辨率检查；
- 仅做上传质量预检；
- 不承诺自动正手切分。
```
