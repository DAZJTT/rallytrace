# RallyTrace 一拍一成长 — TRAE 初赛 MVP 产品与工程规格

## 0. 一句话定义

RallyTrace 面向学球 0—3 年、会架手机录制训练却难以复盘的网球爱好者。它自动整理固定机位正手训练中的候选击球，用少量可解释的个人指标比较两次训练，并选择最能证明变化的前后证据。

## 1. 现实使用场景

### 首要场景：定点喂球正手复测

- 单人；
- 固定手机机位；
- 后侧约 45°；
- 30—90 秒；
- 8—20 次正手；
- 用户在一次教练课后带着一个训练重点自主练习；
- 一周后复测，比较该重点是否稳定改善。

### 核心用户

- 业余新手和进阶者；
- 每周训练但不能每次请教练的人；
- 已录大量视频但不愿手动剪辑的人；
- 希望快速查看学员课间训练证据的教练。

### 不适用

- 正式比赛全场；
- 多人同框；
- 手持跟拍；
- 发球、反手、截击混合分析；
- 医疗、伤病或实验室级生物力学判断。

## 2. 初赛 MVP 的核心故事

评委进入首页，点击“查看示例球员两周变化”：

1. 查看拍摄规范；
2. 进入第 1 周训练，系统已列出 9 个候选正手；
3. 将其中一个误检标记为排除；
4. 查看某次正手的动作峰值代理点和骨架示意；
5. 切换第 4 周；
6. 查看三项指标分布，而不是单一总分；
7. 打开前后对比，播放或拖动两段同步示意；
8. 系统指出：回位时间更稳定、随挥完整度提高，但肩髋旋转代理的置信度一般；
9. 生成下一次只关注一个目标的训练卡。

## 3. 产品承诺与科学边界

### 可以承诺

在相同拍摄条件、相同动作、同一用户的前提下，展示：

- 动作时间结构；
- 膝部屈曲二维趋势；
- 肩线和髋线旋转二维代理；
- 主动手腕轨迹与速度峰值；
- 随挥时长或完整度代理；
- 回位时间；
- 多次击球的一致性；
- 两次训练之间的稳定变化。

### 不能承诺

- 单目视频等同三维动作捕捉；
- 手腕速度峰值等同真实触球；
- 精准球速、旋转、拍面角；
- 伤病诊断；
- 所有人都应达到相同关节角；
- 与职业运动员越像越正确。

界面必须使用“动作峰值代理点”“二维趋势”“个人纵向变化”等准确表述。

## 4. 双层 MVP 范围

### P0A：必须完成的可靠 Demo

使用 `seed_data/rallytrace_sessions.json`：

- 首页和拍摄引导；
- 两个训练 Session；
- 候选击球列表；
- 有效 / 排除状态切换；
- 单次击球详情；
- 指标分布和置信度；
- 两次训练比较；
- 三组前后证据；
- 下一次训练卡；
- 断网可运行。

### P0B：视觉增强

Seed Data 可驱动 SVG 动作重放：

- 使用 8—12 个简化关键帧；
- 绘制头、肩、肘、腕、髋、膝、踝；
- 时间滑块控制姿态；
- 标记动作峰值代理点；
- 与指标卡同步。

如果 Seed Data 暂无逐帧坐标，可由 TRAE 根据模板生成一组明确标注为“示意姿态”的坐标，不得写成真实测量。

### P0C：可选实验性上传分析

完成 P0A/P0B 后才尝试：

- 用户选择本地视频；
- 浏览器读取时长、分辨率、帧率近似值；
- 检查文件类型和时长；
- 可选接入 MediaPipe Pose；
- 只输出关键点预览和质量检查；
- 不要求在初赛前完成自动正手切分。

使用 `EXPERIMENTAL_POSE=false` 默认关闭。

## 5. 页面与 UI 结构

### 页面 A：首页

- 一句话定位；
- 拍摄规范缩略图；
- “体验示例球员”主按钮；
- “上传自己的视频（实验性）”次按钮；
- 科学边界说明。

### 页面 B：拍摄引导

用 4 张步骤卡说明：

1. 后侧约 45°；
2. 全身和挥拍范围入镜；
3. 固定三脚架，不跟拍；
4. 每次尽量保持同一位置和喂球条件。

### 页面 C：Session 分析

推荐布局：

- 左：候选正手列表；
- 中：视频或 SVG 姿态重放；
- 右：本次击球指标；
- 顶部：Session 选择、质量状态、样本数；
- 底部：训练内分布和置信度说明。

用户操作：

- 标记有效 / 排除；
- 选择动作峰值代理点；
- 切换击球；
- 查看为什么该指标置信度较低。

### 页面 D：前后对比

- 左右同步显示基线和复测；
- 同一个时间滑块；
- 只展示 3 个最相关指标；
- 指标既显示中位数变化，也显示离散程度；
- 自动选择三组证据，但允许用户切换；
- 不显示单一总分。

### 页面 E：训练卡

示例：

> 下次只关注“击球后回到准备姿势”。在 10 个定点正手中，尝试让 8 个击球在 0.62 秒内完成回位。继续保持相同机位复测。

训练卡必须包含：

- 目标行为；
- 可测量条件；
- 建议样本数；
- 拍摄要求；
- 当前证据和限制。

## 6. 建议指标

P0 只展示四项：

1. `recoveryDurationMs`：回位时间；
2. `followThroughCompleteness`：随挥完整度代理；
3. `kneeLoadAngleDeg`：加载阶段膝部二维角度趋势；
4. `separationProxyDeg`：肩髋分离二维代理。

每项必须展示：

- Session 中位数；
- 四分位范围或简单离散度；
- 有效样本数；
- 置信度；
- 解释和限制。

## 7. TypeScript 类型

```ts
export type StrokeStatus = 'VALID' | 'EXCLUDED' | 'UNREVIEWED';

export interface MetricSet {
  confidence: number;
  kneeLoadAngleDeg: number;
  separationProxyDeg: number;
  followThroughCompleteness: number;
  recoveryDurationMs: number;
}

export interface StrokeRep {
  id: string;
  startSec: number;
  peakSec: number;
  endSec: number;
  detectionConfidence: number;
  userStatus: StrokeStatus;
  metrics: MetricSet;
}

export interface TrainingSession {
  id: string;
  title: string;
  date: string;
  captureMode: 'REAR_OBLIQUE_45';
  quality: {
    passed: boolean;
    cameraStability: number;
    fullBodyVisibility: number;
    medianLandmarkConfidence: number;
    warnings: string[];
  };
  strokes: StrokeRep[];
}
```

## 8. 业务纯函数

至少实现并测试：

- `getValidStrokes`
- `calculateMedian`
- `calculateInterquartileRange`
- `summarizeSessionMetrics`
- `compareSessionMetric`
- `rankEvidencePairs`
- `selectNextTrainingFocus`
- `deriveQualityWarnings`

训练重点规则必须是确定性规则，不调用外部模型。

## 9. 验收标准

### 功能

- 可进入示例球员；
- 可在两个 Session 间切换；
- 可排除误检并看到统计即时变化；
- 单次击球详情可定位峰值代理点；
- 至少四项指标显示样本数和置信度；
- 前后比较展示中位数与离散度；
- 有三组证据对比；
- 生成一个训练重点；
- 页面明确科学边界。

### 工程

- 主链路无 API Key；
- 断网可运行；
- `npm run build` 成功；
- 无 TypeScript 错误；
- 关键统计函数有测试；
- 实验功能关闭时不加载姿态模型；
- 手机端无严重溢出。
