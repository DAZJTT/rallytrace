# RallyTrace 一拍一成长 — TRAE 开发包

## 目标

使用 TRAE IDE 或 TRAE Work，从零完成一个可公开体验的初赛 Web Demo：

> 将两次固定机位正手训练整理为候选击球片段、个人动作指标和前后证据对比，让用户看见一个训练重点是否发生稳定变化。

## 为什么采用“双层 MVP”

网球视频分析涉及视频解码、姿态估计、动作切分和科学解释。为了保证初赛版本一定能运行，本项目分为：

### 必须交付：可靠 Demo 模式

- 使用本地预计算 Session 数据；
- 可浏览候选击球；
- 可确认或排除片段；
- 可查看动作关键帧示意；
- 可比较两次训练；
- 可生成一条下一次训练重点；
- 无模型文件、无 GPU、无 API Key 也能运行。

### 可选增强：浏览器端姿态实验

在必须交付完成后，再尝试接入 MediaPipe Pose 对用户上传的短视频生成关键点。该功能必须放在 Feature Flag 后，失败不能影响 Demo 主链路。

## 建议技术栈

- Vite
- React
- TypeScript
- React Router
- HTML5 Video（有真实素材时）
- Canvas 或 SVG 骨架覆盖层
- 普通 CSS / CSS Modules
- Vitest

## 文件阅读顺序

1. `.trae/rules/project-rules.md`
2. `RALLYTRACE_TRAE_PRODUCT_SPEC.md`
3. `TRAE_SESSION_PLAN.md`
4. `docs/ACCEPTANCE_TESTS.md`
5. `START_PROMPT.md`
