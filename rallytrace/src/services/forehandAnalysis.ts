/**
 * 正手技术要点分析服务
 *
 * 基于 MetricSet + PoseFrame 数据，使用确定性规则计算 16 个专业要点的代理值（10 核心 + 6 新手补充）。
 *
 * 设计原则：
 * - 每个要点都有明确的几何/运动学定义
 * - 所有结论都标注为"二维代理"，不声称三维精度
 * - 低置信度数据标记为 INSUFFICIENT_DATA，不强行给结论
 * - coachingTip 基于确定性规则，不调用外部模型
 */

import type {
  MetricSet,
  PoseFrame,
  ForehandCheckpoint,
  ForehandAnalysisResult,
  CheckpointStatus,
  CheckpointCategory,
  JointName,
  StageType,
} from '../data/types';

/* ===== 几何辅助函数 ===== */

function dist(a: [number, number], b: [number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
}

/** 肩线水平角度（用于判断开肩/转体） */
function shoulderLineAngle(frame: PoseFrame): number {
  const ls = frame.points.leftShoulder;
  const rs = frame.points.rightShoulder;
  return Math.atan2(rs[1] - ls[1], rs[0] - ls[0]) * (180 / Math.PI);
}

/** 髋线水平角度 */
function hipLineAngle(frame: PoseFrame): number {
  const lh = frame.points.leftHip;
  const rh = frame.points.rightHip;
  return Math.atan2(rh[1] - lh[1], rh[0] - lh[0]) * (180 / Math.PI);
}

/** 手腕相对肩部的高度（判断立腕/掉拍头） */
function wristRelativeHeight(frame: PoseFrame, side: 'left' | 'right'): number {
  const shoulder = frame.points[`${side}Shoulder` as JointName];
  const wrist = frame.points[`${side}Wrist` as JointName];
  // y 轴向下为正，所以 wrist 高于 shoulder 时差值为负
  return shoulder[1] - wrist[1];
}

/** 重心 x 坐标（判断重心前移） */
function bodyCenterX(frame: PoseFrame): number {
  const lh = frame.points.leftHip;
  const rh = frame.points.rightHip;
  return (lh[0] + rh[0]) / 2;
}

/* ===== 状态判定 ===== */

function determineStatus(
  value: number | null,
  range: { min: number; max: number },
  confidence: number
): CheckpointStatus {
  if (value === null || confidence < 0.5) return 'INSUFFICIENT_DATA';
  if (confidence < 0.7) return 'ATTENTION';
  if (value >= range.min && value <= range.max) return 'GOOD';
  return 'NEEDS_WORK';
}

/* ===== 核心技术要点计算（1-10） ===== */

/**
 * 1. 转胯（Hip Rotation）
 * 引拍阶段髋线旋转幅度
 * 代理：LOAD 帧与 READY 帧的髋线角度差
 */
function checkHipRotation(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const ready = frames.find((f) => f.stage === 'READY');
  const load = frames.find((f) => f.stage === 'LOAD');
  const value =
    ready && load
      ? Math.abs(hipLineAngle(load) - hipLineAngle(ready))
      : null;
  const range = { min: 15, max: 45 };
  const confidence = metrics.confidence * 0.8;

  return {
    id: 'hipRotation',
    name: '转胯',
    category: 'PREPARATION',
    proxyLabel: '髋线旋转幅度',
    value,
    unit: '°',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '基于二维视频的髋线角度差，不能等同于三维骨盆旋转角度。',
    coachingTip:
      '引拍时髋部应跟随转体自然旋转 15°-45°，过度旋转会失去击球稳定性，不足则力量来源受限。',
  };
}

/**
 * 2. 顶肘（Elbow Lead）
 * 向前挥拍阶段持拍侧肘部前移程度
 * 代理：FORWARD_SWING 帧中肘部 x 坐标相对肩部的向前位移
 */
function checkElbowLead(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const swing = frames.find((f) => f.stage === 'FORWARD_SWING');
  const value =
    swing
      ? (() => {
          const rs = swing.points.rightShoulder;
          const re = swing.points.rightElbow;
          // 右手持拍，肘部应在肩部前方（x 更大）
          return re[0] - rs[0];
        })()
      : null;
  const range = { min: 0.02, max: 0.12 };
  const confidence = metrics.confidence * 0.75;

  return {
    id: 'elbowLead',
    name: '顶肘',
    category: 'SWING',
    proxyLabel: '肘部前移量',
    value: value !== null ? Math.round(value * 1000) / 1000 : null,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的前移量，实际前移程度受拍摄角度影响。',
    coachingTip:
      '向前挥拍时肘部应领先于手腕先行前移，形成"顶肘"发力链，避免手臂僵硬直推。',
  };
}

/**
 * 3. 重心前移（Weight Transfer Forward）
 * 从加载到峰值阶段身体重心 x 坐标变化
 * 代理：PEAK_PROXY 帧与 LOAD 帧的髋部中心 x 位移
 */
function checkWeightTransfer(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const load = frames.find((f) => f.stage === 'LOAD');
  const peak = frames.find((f) => f.stage === 'PEAK_PROXY');
  const value =
    load && peak ? Math.round((bodyCenterX(peak) - bodyCenterX(load)) * 1000) / 1000 : null;
  const range = { min: 0.02, max: 0.1 };
  const confidence = metrics.confidence * 0.8;

  return {
    id: 'weightTransfer',
    name: '重心前移',
    category: 'CONTACT',
    proxyLabel: '髋部中心前移量',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的前移量，不等于真实三维重心位移。',
    coachingTip:
      '击球时重心应从后腿向前腿转移，髋部中心前移 0.02-0.1 个肩宽。前移不足会导致击球点靠后、力量丢失。',
  };
}

/**
 * 4. 立腕（Wrist Layback / Racket Head Lag）
 * 峰值代理点处手腕相对肩部的高度
 * 代理：PEAK_PROXY 帧中右手腕相对右肩的高度差
 */
function checkWristLayback(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const peak = frames.find((f) => f.stage === 'PEAK_PROXY');
  const value = peak ? Math.round(wristRelativeHeight(peak, 'right') * 1000) / 1000 : null;
  // 正值表示手腕高于肩部（立腕好），负值表示低于肩部（掉拍头）
  const range = { min: -0.05, max: 0.15 };
  const confidence = metrics.confidence * 0.7;

  return {
    id: 'wristLayback',
    name: '立腕',
    category: 'CONTACT',
    proxyLabel: '手腕相对肩部高度',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影无法区分手腕屈伸和尺偏桡偏。',
    coachingTip:
      '击球瞬间手腕应保持立腕姿势，拍头滞后于手腕。如果手腕低于肩部过多，说明拍头掉落，容易打出无力的球。',
  };
}

/**
 * 5. 转体引拍（Trunk Rotation / Takeback）
 * 引拍阶段肩线旋转幅度
 * 代理：LOAD 帧与 READY 帧的肩线角度差
 */
function checkTrunkRotation(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const ready = frames.find((f) => f.stage === 'READY');
  const load = frames.find((f) => f.stage === 'LOAD');
  const value =
    ready && load
      ? Math.abs(shoulderLineAngle(load) - shoulderLineAngle(ready))
      : null;
  const range = { min: 20, max: 50 };
  const confidence = metrics.confidence * 0.8;

  return {
    id: 'trunkRotation',
    name: '转体引拍',
    category: 'PREPARATION',
    proxyLabel: '肩线旋转幅度',
    value,
    unit: '°',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维肩线角度差，不等于三维躯干旋转角度。',
    coachingTip:
      '引拍时肩部应旋转 20°-50°，为向前挥拍储备能量。旋转不足会导致靠手臂发力，过度旋转则影响击球时机。',
  };
}

/**
 * 6. 不夹腋（Arm Away from Body）
 * 挥拍阶段持拍侧肘部与身体的距离
 * 代理：FORWARD_SWING 帧中肘部到髋部连线的距离
 */
function checkArmNotPinned(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const swing = frames.find((f) => f.stage === 'FORWARD_SWING');
  const value =
    swing
      ? (() => {
          const re = swing.points.rightElbow;
          const rh = swing.points.rightHip;
          return Math.round(dist(re, rh) * 1000) / 1000;
        })()
      : null;
  const range = { min: 0.1, max: 0.3 };
  const confidence = metrics.confidence * 0.7;

  return {
    id: 'armNotPinned',
    name: '不夹腋',
    category: 'SWING',
    proxyLabel: '肘髋距离',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的肘髋距离，受拍摄角度影响。',
    coachingTip:
      '挥拍时肘部应与身体保持自然距离（0.1-0.3 肩宽），夹腋会限制挥拍幅度和发力空间。',
  };
}

/**
 * 7. 不开肩（Shoulder Not Over-Rotated at Contact）
 * 峰值代理点处肩线角度
 * 代理：PEAK_PROXY 帧的肩线水平角度
 */
function checkShoulderNotOpen(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const peak = frames.find((f) => f.stage === 'PEAK_PROXY');
  // 肩线角度接近水平（接近 0°）表示没有过早打开
  const value = peak ? Math.round(Math.abs(shoulderLineAngle(peak)) * 10) / 10 : null;
  const range = { min: 0, max: 20 };
  const confidence = metrics.confidence * 0.65;

  return {
    id: 'shoulderNotOpen',
    name: '不开肩',
    category: 'CONTACT',
    proxyLabel: '峰值肩线倾斜度',
    value,
    unit: '°',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维肩线倾斜角度，不等于三维肩胛骨开合角度。',
    coachingTip:
      '击球瞬间肩部不应过早打开（倾斜 <20°），过早开肩会导致手臂被拉离身体、击球点不稳定。',
  };
}

/**
 * 8. 击球点判断（Contact Point Position）
 * 峰值代理点处手腕的空间位置
 * 代理：metrics.wristPositionAtPeak
 */
function checkContactPoint(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const x = metrics.wristPositionAtPeak.xShoulderWidths;
  // y 轴高度信息存入 limitation 说明
  // 击球点应在身体前方（x > 0.5）且略高于肩
  const value = Math.round(x * 100) / 100;
  const range = { min: 0.55, max: 0.85 };
  const confidence = metrics.confidence * 0.85;

  return {
    id: 'contactPoint',
    name: '击球点判断',
    category: 'CONTACT',
    proxyLabel: '手腕前移位置',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的手腕位置，不等于真实三维击球点。y 轴高度仅作参考。',
    coachingTip:
      '击球点应在身体前方约 0.55-0.85 个肩宽处，手腕高于肩部。击球点太后会导致借力击球、控制力下降。',
  };
}

/**
 * 9. 拍头滞后（Racket Head Lag）
 * 向前挥拍阶段手腕与肘部的相对高度差
 * 代理：FORWARD_SWING 帧中手腕低于肘部的程度
 */
function checkRacketHeadLag(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const swing = frames.find((f) => f.stage === 'FORWARD_SWING');
  const value =
    swing
      ? (() => {
          const re = swing.points.rightElbow;
          const rw = swing.points.rightWrist;
          // 手腕低于肘部（y 更大）表示拍头滞后
          return Math.round((rw[1] - re[1]) * 1000) / 1000;
        })()
      : null;
  const range = { min: 0.02, max: 0.15 };
  const confidence = metrics.confidence * 0.65;

  return {
    id: 'racketHeadLag',
    name: '拍头滞后',
    category: 'SWING',
    proxyLabel: '手腕低于肘部程度',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影无法区分拍头滞后和手腕屈曲。',
    coachingTip:
      '向前挥拍时拍头应滞后于手腕和前臂，形成鞭打效应。拍头与手腕齐平或超前会丧失加速度。',
  };
}

/**
 * 10. 掉拍头（Racket Head Drop）
 * 随挥阶段手腕是否低于肩部过多
 * 代理：FOLLOW_THROUGH 帧中右手腕相对右肩的高度差
 */
function checkRacketHeadDrop(
  frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const follow = frames.find((f) => f.stage === 'FOLLOW_THROUGH');
  const value = follow ? Math.round(wristRelativeHeight(follow, 'right') * 1000) / 1000 : null;
  // 正值表示手腕高于肩部（好），负值表示掉拍头
  const range = { min: -0.1, max: 0.2 };
  const confidence = metrics.confidence * 0.7;

  return {
    id: 'racketHeadDrop',
    name: '不掉拍头',
    category: 'FOLLOW_THROUGH',
    proxyLabel: '随挥手腕高度',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的手腕高度，不等于真实拍头高度。',
    coachingTip:
      '随挥阶段手腕不应大幅低于肩部。掉拍头通常意味着击球时手腕松懈或拍面控制不稳定。',
  };
}

/* ===== 新手补充指标（11-16） ===== */

/**
 * 11. 分腿垫步（Split Step）
 * 击球前是否有分腿垫步准备动作
 * 代理：MetricSet.splitStepDetected + READY 帧双脚距离
 */
function checkSplitStep(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const detected = metrics.splitStepDetected;
  const value = detected ? 1 : 0;
  const range = { min: 1, max: 1 };
  const confidence = metrics.confidence * 0.6;

  return {
    id: 'splitStep',
    name: '分腿垫步',
    category: 'PREPARATION',
    proxyLabel: '分腿垫步检测',
    value,
    unit: '',
    referenceRange: range,
    status: detected ? 'GOOD' : 'NEEDS_WORK',
    confidence,
    limitation: '基于二维视频中双脚距离变化的代理判断，无法检测腾空高度。',
    coachingTip:
      '每次击球前应做分腿垫步（双脚轻微跳开），这是网球最基础的准备动作。缺少分腿垫步会导致启动慢、击球节奏乱。',
  };
}

/**
 * 12. 头稳定性（Head Stability）
 * 挥拍过程中头部位置的稳定性
 * 代理：MetricSet.headStabilityScore（各帧头部 y 坐标的反向标准差）
 */
function checkHeadStability(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const value = Math.round(metrics.headStabilityScore * 100) / 100;
  const range = { min: 0.7, max: 1 };
  const confidence = metrics.confidence * 0.7;

  return {
    id: 'headStability',
    name: '头稳定性',
    category: 'CONTACT',
    proxyLabel: '头部位置稳定性评分',
    value,
    unit: '',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '基于二维投影的头部位置波动，不等于三维头部运动。',
    coachingTip:
      '击球过程中头部应保持稳定，注视击球点。过早抬头或头部晃动会导致击球点不稳、力量传递中断。',
  };
}

/**
 * 13. 非持拍手协同（Non-dominant Hand Sync）
 * 引拍时非持拍手是否与持拍手分离
 * 代理：MetricSet.nonDominantHandDistance（LOAD 帧双手距离，肩宽归一化）
 */
function checkNonDominantHandSync(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const value = Math.round(metrics.nonDominantHandDistance * 1000) / 1000;
  const range = { min: 0.1, max: 0.4 };
  const confidence = metrics.confidence * 0.65;

  return {
    id: 'nonDominantHandSync',
    name: '非持拍手协同',
    category: 'PREPARATION',
    proxyLabel: '非持拍手分离距离',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的双手距离，无法判断非持拍手的具体功能。',
    coachingTip:
      '引拍时非持拍手应与持拍手分离，辅助转体和平衡。非持拍手紧贴身体或完全不动会影响转体幅度和击球稳定性。',
  };
}

/**
 * 14. 膝部伸展（Knee Extension）
 * 从加载到击球的膝盖伸展幅度
 * 代理：MetricSet.kneeExtensionDeg
 */
function checkKneeExtension(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const value = Math.round(metrics.kneeExtensionDeg * 10) / 10;
  const range = { min: 10, max: 35 };
  const confidence = metrics.confidence * 0.75;

  return {
    id: 'kneeExtension',
    name: '膝部伸展',
    category: 'LOADING',
    proxyLabel: '膝部伸展角度',
    value,
    unit: '°',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的膝部角度变化，不等于三维膝关节伸展角度。',
    coachingTip:
      '从加载到击球膝盖应伸展 10°-35°，形成从下到上的动力链传递。膝部伸展不足会导致力量来源仅靠手臂，过度伸展则影响平衡。',
  };
}

/**
 * 15. 站位宽度（Stance Width）
 * 双脚站立的宽度
 * 代理：MetricSet.stanceWidthShoulderRatio（双脚距离 / 肩宽）
 */
function checkStanceWidth(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const value = Math.round(metrics.stanceWidthShoulderRatio * 100) / 100;
  const range = { min: 1.0, max: 1.8 };
  const confidence = metrics.confidence * 0.7;

  return {
    id: 'stanceWidth',
    name: '站位宽度',
    category: 'PREPARATION',
    proxyLabel: '双脚间距/肩宽比',
    value,
    unit: '',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的双脚距离，受拍摄角度影响。',
    coachingTip:
      '站位宽度应在肩宽的 1.0-1.8 倍之间。过窄的站位影响平衡和发力基础，过宽则影响移动和转体效率。',
  };
}

/**
 * 16. 随挥收拍位置（Follow-through Finish Position）
 * 随挥结束时手腕/拍头的最终位置
 * 代理：MetricSet.followThroughFinishPosition
 */
function checkFollowThroughFinish(
  _frames: PoseFrame[],
  metrics: MetricSet
): ForehandCheckpoint {
  const x = metrics.followThroughFinishPosition.xShoulderWidths;
  const value = Math.round(x * 100) / 100;
  // 理想的随挥收拍位置：拍头在非持拍侧肩部上方（x < 0.5）
  const range = { min: 0.2, max: 0.5 };
  const confidence = metrics.confidence * 0.65;

  return {
    id: 'followThroughFinish',
    name: '随挥收拍位置',
    category: 'FOLLOW_THROUGH',
    proxyLabel: '收拍水平位置',
    value,
    unit: '（肩宽比）',
    referenceRange: range,
    status: determineStatus(value, range, confidence),
    confidence,
    limitation: '二维投影的手腕位置，不等于真实拍头三维位置。',
    coachingTip:
      '随挥应自然收拍到非持拍侧肩上方或绕身结束。收拍位置过低或过早停止通常意味着挥拍不完整、击球力量未充分释放。',
  };
}

/* ===== 主分析函数 ===== */

/**
 * 对单次击球执行完整的 16 要点分析（10 核心 + 6 新手补充）
 *
 * @param strokeId 击球 ID
 * @param metrics 击球指标
 * @param poseFrames 姿态帧序列（完整视频帧或 6 帧模板）
 * @param stageFrameIndices 可选：当前击球 6 个阶段对应的帧索引。
 *   - 提供时：按索引精确提取 6 帧，避免多 stroke 视频中 find(stage) 取错帧
 *   - 不提供时：回退到 frames.find(stage) 逻辑（兼容 seed 6 帧模板）
 */
export function analyzeForehand(
  strokeId: string,
  metrics: MetricSet,
  poseFrames: PoseFrame[],
  stageFrameIndices?: Partial<Record<StageType, number>>
): ForehandAnalysisResult {
  // 如果提供了 stageFrameIndices，按索引精确提取 6 帧
  const analysisFrames: PoseFrame[] = stageFrameIndices
    ? (['READY', 'LOAD', 'FORWARD_SWING', 'PEAK_PROXY', 'FOLLOW_THROUGH', 'RECOVERY'] as StageType[])
        .map((stage) => {
          const idx = stageFrameIndices[stage];
          return idx !== undefined ? poseFrames[idx] : undefined;
        })
        .filter((f): f is PoseFrame => f !== undefined)
    : poseFrames;

  const checkpoints: ForehandCheckpoint[] = [
    checkHipRotation(analysisFrames, metrics),
    checkElbowLead(analysisFrames, metrics),
    checkWeightTransfer(analysisFrames, metrics),
    checkWristLayback(analysisFrames, metrics),
    checkTrunkRotation(analysisFrames, metrics),
    checkArmNotPinned(analysisFrames, metrics),
    checkShoulderNotOpen(analysisFrames, metrics),
    checkContactPoint(analysisFrames, metrics),
    checkRacketHeadLag(analysisFrames, metrics),
    checkRacketHeadDrop(analysisFrames, metrics),
    // 新手补充指标
    checkSplitStep(analysisFrames, metrics),
    checkHeadStability(analysisFrames, metrics),
    checkNonDominantHandSync(analysisFrames, metrics),
    checkKneeExtension(analysisFrames, metrics),
    checkStanceWidth(analysisFrames, metrics),
    checkFollowThroughFinish(analysisFrames, metrics),
  ];

  const validCheckpoints = checkpoints.filter(
    (c) => c.status !== 'INSUFFICIENT_DATA'
  );
  const overallConfidence =
    validCheckpoints.length > 0
      ? validCheckpoints.reduce((sum, c) => sum + c.confidence, 0) /
        validCheckpoints.length
      : 0;

  return {
    strokeId,
    checkpoints,
    overallConfidence: Math.round(overallConfidence * 100) / 100,
    notice:
      '以上分析基于二维视频的代理指标，不等于三维运动捕捉数据。仅用于个人纵向比较，不作为伤病诊断或医学判断依据。',
  };
}

/**
 * 获取按阶段分组的要点
 */
export function getCheckpointsByCategory(
  checkpoints: ForehandCheckpoint[]
): Record<CheckpointCategory, ForehandCheckpoint[]> {
  const result: Record<CheckpointCategory, ForehandCheckpoint[]> = {
    PREPARATION: [],
    LOADING: [],
    SWING: [],
    CONTACT: [],
    FOLLOW_THROUGH: [],
  };

  for (const cp of checkpoints) {
    result[cp.category].push(cp);
  }

  return result;
}

/**
 * 统计要点状态
 */
export function summarizeCheckpoints(
  checkpoints: ForehandCheckpoint[]
): {
  good: number;
  attention: number;
  needsWork: number;
  insufficient: number;
} {
  return {
    good: checkpoints.filter((c) => c.status === 'GOOD').length,
    attention: checkpoints.filter((c) => c.status === 'ATTENTION').length,
    needsWork: checkpoints.filter((c) => c.status === 'NEEDS_WORK').length,
    insufficient: checkpoints.filter((c) => c.status === 'INSUFFICIENT_DATA').length,
  };
}

/**
 * 比较两次训练的要点变化
 */
export function compareCheckpoints(
  baseline: ForehandAnalysisResult,
  current: ForehandAnalysisResult
): {
  checkpointId: string;
  name: string;
  baselineStatus: CheckpointStatus;
  currentStatus: CheckpointStatus;
  improved: boolean;
}[] {
  return baseline.checkpoints.map((bc) => {
    const cc = current.checkpoints.find((c) => c.id === bc.id);
    const statusOrder: Record<CheckpointStatus, number> = {
      GOOD: 3,
      ATTENTION: 2,
      NEEDS_WORK: 1,
      INSUFFICIENT_DATA: 0,
    };
    const baselineStatus = bc.status;
    const currentStatus = cc?.status ?? 'INSUFFICIENT_DATA';
    return {
      checkpointId: bc.id,
      name: bc.name,
      baselineStatus,
      currentStatus,
      improved: statusOrder[currentStatus] > statusOrder[baselineStatus],
    };
  });
}

/* ===== 分层渐进式呈现 ===== */

/** 用户水平等级 */
export type UserLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

/**
 * 各水平等级默认展示的要点 ID
 *
 * 分层原则：
 * - BEGINNER（新手 0-1 年）：3 项最基础、最易自检的要点
 * - INTERMEDIATE（进阶 1-3 年）：6 项，增加核心力学要点
 * - ADVANCED（高级 3 年+）：全部 16 项
 */
export const CHECKPOINT_LEVELS: Record<UserLevel, string[]> = {
  BEGINNER: [
    'splitStep',          // 分腿垫步 — 最基础的准备动作
    'contactPoint',       // 击球点判断 — 最影响击球质量
    'followThroughFinish', // 随挥收拍位置 — 最易自检
  ],
  INTERMEDIATE: [
    'splitStep',
    'contactPoint',
    'followThroughFinish',
    'hipRotation',        // 转胯
    'weightTransfer',     // 重心前移
    'racketHeadDrop',     // 不掉拍头
  ],
  ADVANCED: [
    // 全部 16 项
    'hipRotation',
    'elbowLead',
    'weightTransfer',
    'wristLayback',
    'trunkRotation',
    'armNotPinned',
    'shoulderNotOpen',
    'contactPoint',
    'racketHeadLag',
    'racketHeadDrop',
    'splitStep',
    'headStability',
    'nonDominantHandSync',
    'kneeExtension',
    'stanceWidth',
    'followThroughFinish',
  ],
};

/**
 * 按用户水平筛选要点
 *
 * @param checkpoints 完整的 16 项要点
 * @param level 用户水平
 * @returns 该水平应展示的要点子集
 */
export function filterCheckpointsByLevel(
  checkpoints: ForehandCheckpoint[],
  level: UserLevel
): ForehandCheckpoint[] {
  const allowedIds = CHECKPOINT_LEVELS[level];
  return checkpoints.filter((cp) => allowedIds.includes(cp.id));
}
