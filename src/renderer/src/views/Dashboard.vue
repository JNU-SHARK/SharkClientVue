<script setup lang="ts">
import {
  ref,
  reactive,
  onMounted,
  onUnmounted,
  computed,
  onActivated,
  onDeactivated,
  nextTick,
  watch
} from 'vue'
import { storeToRefs } from 'pinia'
import HudPanel from '../components/HudPanel.vue'
import VideoSourceManager from '../components/Dashboard/VideoSourceManager.vue'
import DetectionService from '../components/Dashboard/DetectionService.vue'
import RobotStateManager from '../components/Dashboard/RobotStateManager.vue'
import PerformanceOptimizer from '../components/Dashboard/PerformanceOptimizer.vue'
import ConfigPanels from '../components/Dashboard/ConfigPanels.vue'
import DetectionOverlay from '../components/DetectionOverlay.vue'
import CrosshairSettings, { type CrosshairConfig } from '../components/CrosshairSettings.vue'
import CustomSelect, { type SelectOption } from '../components/CustomSelect.vue'
import AmmoPurchaseMenu from '../components/AmmoPurchaseMenu.vue'
import RemoteAmmoPurchaseMenu from '../components/RemoteAmmoPurchaseMenu.vue'
import RoboControl from '../components/RoboControl.vue'
import RobotActionHint from '../components/RobotActionHint.vue'
import VehicleAttitude from '../components/VehicleAttitude.vue'
import PitchIndicator from '../components/PitchIndicator.vue'
import WeaponStatus from '../components/WeaponStatus.vue'
import MqttCommandPanel from '../components/MqttCommandPanel.vue'
import HudContextMenu from '../components/HudContextMenu.vue'
import ModuleStatus from '../components/ModuleStatus.vue'
import DrawingLayer from '../components/DrawingLayer.vue'
import PanelWidgetContainer from '../components/PanelWidgetContainer.vue'
import MiniMap from '../components/Dashboard/MiniMap.vue'
import MessageWindow from '../components/MessageWindow.vue'
import MessageList from '../components/MessageList.vue'
import ViewportFrame from '../components/ViewportFrame.vue'
import RoboModeSettings from '../components/Dashboard/RoboModeSettings.vue'
import DashboardConfigManager from '../components/Dashboard/DashboardConfigManager.vue'
import type { DashboardLayoutConfig } from '../components/Dashboard/DashboardConfigManager.vue'

// 导入 Pinia Store
import { useDashboardStore } from '../store'
import { useHudTemplatesStore } from '../store/modules/hud-templates'
import { useMqttDataStore } from '../store/modules/mqtt_data' // <--- 新增
import { panelRegistry } from '../store/panels' // 面板注册表，用于获取实时位置

// 导入类型和常量
import type { PipeServerStatus, PerformancePreset } from '../../../components/Dashboard/types'
import {
  VIDEO_CONSTRAINTS,
  MAX_MUZZLE_HEAT,
  RING_RADIUS,
  HEAT_SIMULATION_INTERVAL,
  PERFORMANCE_PRESETS,
  H264_DECODER_CONFIG,
  H265_DECODER_CONFIG
} from '../../../components/Dashboard/constants'

// ==================== Pinia Store ====================
const store = useDashboardStore()
const mqttDataStore = useMqttDataStore()

// 使用 storeToRefs 解构响应式状态（保持 ref 特性）
const {
  // UI 状态
  isSettingsVisible,
  isCrosshairSettingsVisible,
  isAmmoPurchaseVisible,
  isRemoteAmmoPurchaseVisible,
  activeTab,
  isHudInteractive,
  // 视频状态
  videoStatus,
  cameraStatus,
  videoSource,
  videoFilePath,
  selectedCameraId,
  isConnecting,
  wasConnected,
  videoSize,
  // 绘图模式
  isDrawingMode,
  // 检测状态
  detectionEnabled,
  detectionServerStatus,
  detections,
  // UDP 状态
  udpStreamStatus,
  udpStats,
  // MQTT 状态
  mqttStatus,
  mqttMessages,
  mqttStats,
  useLocalBroker,
  localBrokerPort,
  localBrokerStatus,
  // Pipe 服务器状态
  pipeServerStatus,
  // 机器人状态
  robotTypes,
  selectedRobot,
  remainingAmmo,
  exchangeableAmmo,
  // 性能状态
  enableSimulation,
  performancePreset,
  // WebRTC 分发状态
  webrtcDistributeEnabled,
  webrtcSignalingStatus,
  webrtcSignalingAddress,
  webrtcConnectedClients,
  // 全局配置
  globalConfig
} = storeToRefs(store)

// 计算属性直接从 store 获取
// 注意: 直接解构 computed 会失去响应性，需要通过包装保持响应式
const { selectedTeam, commConnected } = store

// 需要响应式的 computed，通过包装保持响应性
const encodingMethod = computed(() => store.encodingMethod)
const commMode = computed(() => store.commMode)

// 配置对象需要保持响应式（用于传递给子组件和 v-model 绑定）
// 使用 computed 包装，在 script 中需要用 .value 访问
const encodeConfig = computed({
  get: () => store.encodeConfig,
  set: (val) => {
    store.encodeConfig = val
  }
})
const detectionConfig = computed({
  get: () => store.detectionConfig,
  set: (val) => {
    store.detectionConfig = val
  }
})
const udpConfig = computed({
  get: () => store.udpConfig,
  set: (val) => {
    store.udpConfig = val
  }
})
const mqttConfig = computed({
  get: () => store.mqttConfig,
  set: (val) => {
    store.mqttConfig = val
  }
})

// 网络配置（本地保留，不在 store 中）
const ipAddress = ref('192.168.12.1')

// 车辆姿态数据（模拟数据，后续可从 MQTT/UDP 获取）
const chassisYaw = ref(45) // 底盘朝向角度
const gimbalYaw = ref(90) // 云台朝向角度
const gimbalPitch = ref(0) // 云台俯仰角度（正值为抬头，负值为低头）

// 最大 MQTT 消息数量常量
const maxMqttMessages = 50

// --- 机器人配置系统（由 RobotStateManager 组件管理，此处仅保留必要的引用）---
import type { RobotConfigFile, RobotConfigResult } from '../../../preload/index.d'

const robotConfig = ref<RobotConfigFile | null>(null)
const currentRobotConfig = ref<RobotConfigResult | null>(null)
// --- 结束 ---

// 准星配置（本地保留，UI 特定配置）
const crosshairConfig = ref<CrosshairConfig>({
  style: 'cross',
  color: '#00ff0d',
  outlineColor: '#000000',
  outlineThickness: 0,
  size: 12,
  thickness: 2,
  gap: 4,
  centerDot: false,
  centerDotSize: 2,
  dynamic: false,
  dynamicSplit: 5,
  opacity: 0.85
})

// ==================== 低血量屏幕效果 ====================
/**
 * 计算当前机器人的血量百分比
 * 根据选择的队伍和机器人类型从 MQTT 数据中获取血量
 */
const currentRobotHealthPercentage = computed(() => {
  const team = selectedTeam || 'red'
  const robotList = team === 'red' ? mqttDataStore.redRobotList : mqttDataStore.blueRobotList

  // 如果没有机器人数据，返回满血（避免误触发低血量效果）
  if (robotList.length === 0) {
    return 100
  }

  // 简单实现：使用第一个机器人的血量
  // TODO: 根据 selectedRobot 匹配具体机器人类型
  const robot = robotList[0]
  if (!robot || robot.maxHealth <= 0) {
    return 100
  }

  return (robot.currentHealth / robot.maxHealth) * 100
})

/**
 * 计算低血量渐晕的不透明度
 * 血量 > 50%: 不显示
 * 血量 25%-50%: 渐变显示 (0-0.3)
 * 血量 < 25%: 强烈显示 (0.3-0.6)
 */
const lowHealthVignetteOpacity = computed(() => {
  const healthPercent = currentRobotHealthPercentage.value

  if (healthPercent >= 50) {
    return 0
  } else if (healthPercent >= 25) {
    // 25-50% 血量：线性插值 0 -> 0.3
    return ((50 - healthPercent) / 25) * 0.3
  } else {
    // 0-25% 血量：线性插值 0.3 -> 0.6
    return 0.3 + ((25 - healthPercent) / 25) * 0.3
  }
})

/**
 * 低血量脉搏动画触发条件（血量 < 25%）
 */
const isLowHealthCritical = computed(() => currentRobotHealthPercentage.value < 25)

/**
 * 是否有任何菜单打开（用于禁用鼠标捕获）
 */
const isAnyMenuOpen = computed(
  () =>
    isSettingsVisible.value ||
    isCrosshairSettingsVisible.value ||
    isAmmoPurchaseVisible.value ||
    isRemoteAmmoPurchaseVisible.value ||
    // 工程装配菜单打开时也需要释放鼠标捕获
    robotActionHintRef.value?.isAssemblyMenuOpen ||
    // 无人机飞镖瞄准时也需要释放鼠标捕获
    robotActionHintRef.value?.isDartTargeting
)

// 鼠标捕获状态
const isMouseCaptured = ref(false)

// 视频缩放状态
const videoZoom = ref(1.0) // 缩放倍率，1.0 为原始大小
const MIN_ZOOM = 1.0 // 最小缩放（原始大小，不允许缩小）
const MAX_ZOOM = 4.0 // 最大缩放 4 倍
const ZOOM_STEP = 0.25 // 每次缩放步进

// 监听 Pipe 服务器状态变化
if (window.api?.pipeServer?.onStatusChanged) {
  window.api.pipeServer.onStatusChanged((status: string) => {
    console.log('[Dashboard] Pipe 服务器状态变化:', status)
    store.setPipeServerStatus(status as PipeServerStatus)
  })
}

// 视频状态（本地 DOM 引用）
const videoEl = ref<HTMLVideoElement | null>(null)
const tabsContentEl = ref<HTMLDivElement | null>(null)
const detectionServiceRef = ref<InstanceType<typeof DetectionService> | null>(null)
const robotStateRef = ref<InstanceType<typeof RobotStateManager> | null>(null)
const performanceOptimizerRef = ref<InstanceType<typeof PerformanceOptimizer> | null>(null)
const configPanelsRef = ref<InstanceType<typeof ConfigPanels> | null>(null)
const dashboardConfigRef = ref<InstanceType<typeof DashboardConfigManager> | null>(null)
const robotActionHintRef = ref<InstanceType<typeof RobotActionHint> | null>(null)
const cameraDevices = ref<MediaDeviceInfo[]>([])

// WebRTC 分发连接管理（本地变量）
let localStream: MediaStream | null = null
let rtcPeerConnections: Map<string, RTCPeerConnection> = new Map()

// ==================== 目标检测相关 ====================
// detections, detectionFrameSize, videoSize 现在从 Pinia store 获取

// 监听主进程服务器状态变化
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    console.log('[Dashboard] 服务器状态变化:', status)
    if (status === 'running') {
      store.setDetectionServerStatus('running')
    } else if (status === 'stopped') {
      store.setDetectionServerStatus('stopped')
      store.setDetectionEnabled(false)
      if (detectionServiceRef.value) {
        detectionServiceRef.value.stopDetection()
      }
      detections.value = []
    }
  })
}

// 子组件 video-connected 事件回调：更新父级状态
function handleVideoConnected(connected: boolean): void {
  wasConnected.value = connected
  if (connected) {
    cameraStatus.value =
      videoSource.value === 'camera'
        ? '摄像头 (直连)'
        : videoSource.value === 'file'
          ? '视频文件播放中'
          : `UDP (${udpConfig.value.port})`
  } else {
    cameraStatus.value = '未连接'
  }
}

// ==================== DetectionService 事件处理 ====================
// 注意: 子组件现在直接同步状态到 Pinia store，以下处理函数仅用于日志记录

/**
 * 处理通信状态变化事件（仅日志）
 */
function handleCommunicationStatusChange(connected: boolean): void {
  console.log('[Dashboard] 检测通信状态变化:', connected ? '已连接' : '已断开')
}

// ==================== RobotStateManager 事件处理 ====================
// 注意: 子组件现在直接同步状态到 Pinia store

/**
 * 处理机器人配置加载事件
 */
function handleRobotConfigLoaded(config: RobotConfigResult | null): void {
  currentRobotConfig.value = config
  console.log('[Dashboard] 机器人配置已加载:', config?.type)
}

/**
 * 处理机器人选择变化
 */
function handleRobotChange(robotName: string): void {
  selectedRobot.value = robotName
  console.log('[Dashboard] 机器人选择已更新:', robotName)
}

/**
 * 处理性能指令发送
 */
function handleSendPerformanceCommand(command: { shooter: number; chassis: number }): void {
  console.log('[Dashboard] 发送性能指令:', command)
  // 通过 MQTT 发送 RobotPerformanceSelectionCommand
  if (window.api?.mqtt?.publish) {
    window.api.mqtt.publish({
      topic: 'RobotPerformanceSelectionCommand',
      messageType: 'RobotPerformanceSelectionCommand',
      payload: {
        shooter: command.shooter,
        chassis: command.chassis
      }
    })
  }
}

// ==================== PerformanceOptimizer 事件处理 ====================
// 注意: 子组件现在直接同步状态到 Pinia store

/**
 * 运行编码性能测试（委托给 PerformanceOptimizer 组件）
 */
const runEncodingBenchmark = async (): Promise<void> => {
  if (!performanceOptimizerRef.value) {
    console.warn('[性能测试] PerformanceOptimizer 组件未就绪')
    return
  }
  performanceOptimizerRef.value.runBenchmark()
}

// ==================== ConfigPanels 事件处理 ====================
// 注意: 子组件现在直接同步状态到 Pinia store

// ==================== Pipe 服务器管理 ====================
/**
 * 启动 Pipe 服务器
 */
const startPipeServer = async (): Promise<boolean> => {
  if (!window.api?.pipeServer) {
    console.error('[Pipe Server] pipeServer API 不可用')
    return false
  }

  try {
    // 获取 Python 项目路径
    const pythonPath = await window.api.getPythonProjectPath()
    if (!pythonPath) {
      console.error('[Pipe Server] 未配置 Python 项目路径')
      alert('请先在设置中配置 SharkVisionLiteServer 路径')
      return false
    }

    console.log('[Pipe Server] 正在启动...', pythonPath)
    pipeServerStatus.value = 'starting'

    const result = await window.api.pipeServer.start(pythonPath)
    if (result.success) {
      pipeServerStatus.value = result.status
      console.log('[Pipe Server] 启动成功')
      return true
    } else {
      pipeServerStatus.value = 'error'
      console.error('[Pipe Server] 启动失败')
      return false
    }
  } catch (error) {
    console.error('[Pipe Server] 启动异常:', error)
    pipeServerStatus.value = 'error'
    return false
  }
}

/**
 * 停止 Pipe 服务器
 */
const stopPipeServer = async (): Promise<void> => {
  if (!window.api?.pipeServer) return

  try {
    // 通过 DetectionService 组件断开 Pipe 连接（如果有）
    if (detectionServiceRef.value) {
      await detectionServiceRef.value.disconnectCommunication()
    }

    await window.api.pipeServer.stop()
    pipeServerStatus.value = 'stopped'
    console.log('[Pipe Server] 已停止')
  } catch (error) {
    console.error('[Pipe Server] 停止失败:', error)
  }
}

/**
 * 应用性能预设
 * 更新 globalConfig 中的编码和检测配置
 */
function applyPreset(preset: PerformancePreset): void {
  const config = PERFORMANCE_PRESETS[preset]
  performancePreset.value = preset
  globalConfig.value.performancePreset = preset

  // 应用编码配置到 globalConfig
  globalConfig.value.encode = {
    quality: config.encode.quality,
    maxSize: config.encode.maxSize,
    enableDownsample: config.encode.enableDownsample
  }

  // 应用检测配置到 globalConfig
  globalConfig.value.detection = {
    ...globalConfig.value.detection,
    armorConf: config.detect.armorConf,
    carConf: config.detect.carConf,
    maxSize: config.detect.maxSize
  }

  console.log(`[Dashboard] 切换到预设: ${preset} - ${config.desc}`)
}

/**
 * 切换目标检测功能（委托给 DetectionService 组件）
 */
async function toggleDetection(): Promise<void> {
  // 切换父组件（Dashboard）的 detectionEnabled 状态，子组件通过 props.watch 响应
  detectionEnabled.value = !detectionEnabled.value
}

/**
 * 停止检测（委托给 DetectionService 组件）
 */
function stopDetection(): void {
  // 停止检测：切换父级状态为 false，子组件会通过 props.watch 停止检测
  detectionEnabled.value = false
}

// ==================== 摄像头设备管理 ====================
/**
 * 加载并枚举摄像头设备
 */
async function loadCameraDevices(): Promise<void> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    cameraDevices.value = devices.filter((d) => d.kind === 'videoinput')

    // 自动选择第一个物理摄像头（过滤虚拟摄像头）
    if (cameraDevices.value.length > 0 && !selectedCameraId.value) {
      const virtualKeywords = ['virtual', 'obs', 'eshare', 'snap camera']
      const physicalCamera = cameraDevices.value.find(
        (d) => !virtualKeywords.some((keyword) => d.label.toLowerCase().includes(keyword))
      )
      selectedCameraId.value = physicalCamera?.deviceId || cameraDevices.value[0].deviceId
    }

    console.log(
      `[Dashboard] 加载摄像头设备: 共 ${cameraDevices.value.length} 个`,
      cameraDevices.value.map((d) => ({ id: d.deviceId.slice(0, 12), label: d.label }))
    )
  } catch (error) {
    console.error('[Dashboard] 加载摄像头设备失败:', error)
    cameraDevices.value = []
  }
}

// ==================== 枪口热量模拟 ====================
const muzzleHeat = ref(0)
let heatTimer: number | null = null

/**
 * 热量百分比 (0-1)
 */
const heatPercent = computed(() => Math.max(0, Math.min(1, muzzleHeat.value / MAX_MUZZLE_HEAT)))

/**
 * 根据热量动态计算环形颜色 (绿 -> 红)
 */
const ringColor = computed(() => {
  const t = heatPercent.value
  const r = Math.round(34 + (239 - 34) * t) // 34 -> 239
  const g = Math.round(197 + (68 - 197) * t) // 197 -> 68
  const b = Math.round(94 + (68 - 94) * t) // 94 -> 68
  return `rgb(${r}, ${g}, ${b})`
})

/**
 * 环形周长
 */
const ringCircumference = 2 * Math.PI * RING_RADIUS

/**
 * 启动热量模拟动画
 */
function startHeatSimulation(): void {
  if (heatTimer || !enableSimulation.value) return

  const startTime = performance.now()
  heatTimer = window.setInterval(() => {
    const elapsedSeconds = (performance.now() - startTime) / 1000
    // 正弦波模拟热量变化
    muzzleHeat.value = ((Math.sin((elapsedSeconds * Math.PI) / 3) + 1) / 2) * MAX_MUZZLE_HEAT
  }, HEAT_SIMULATION_INTERVAL)
}

/**
 * 停止热量模拟动画
 */
function stopHeatSimulation(): void {
  if (heatTimer) {
    clearInterval(heatTimer)
    heatTimer = null
    muzzleHeat.value = 0
  }
}

// ==================== WebRTC 控制 ====================
/**
 * 获取媒体流（摄像头）
 */
async function getMediaStream(): Promise<MediaStream> {
  if (videoSource.value !== 'camera') {
    throw new Error('视频文件模式不支持 WebRTC')
  }

  videoStatus.value = '请求摄像头权限...'

  const constraints: MediaStreamConstraints = {
    video: {
      deviceId: selectedCameraId.value ? { exact: selectedCameraId.value } : undefined,
      ...VIDEO_CONSTRAINTS
    },
    audio: false
  }

  console.log('[Dashboard] getUserMedia 约束:', constraints)
  const stream = await navigator.mediaDevices.getUserMedia(constraints)

  // 记录实际获取的设备信息
  const videoTrack = stream.getVideoTracks()[0]
  if (videoTrack) {
    const settings = videoTrack.getSettings()
    console.log('[Dashboard] 摄像头设置:', {
      label: videoTrack.label,
      width: settings.width,
      height: settings.height,
      deviceId: settings.deviceId
    })
  }

  return stream
}

/**
 * 清理视频流和相关资源
 */
function cleanup(): void {
  // 性能优化：清理时停止模拟
  stopHeatSimulation()
  // 状态模拟由 RobotStateManager 组件内部管理

  // 停止 WebRTC 分发
  stopWebRTCDistribution()

  // 停止所有媒体轨道
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      track.stop()
      console.log(`[Dashboard] 停止媒体轨道: ${track.kind}`)
    })
    localStream = null
  }

  // 停止 UDP 视频流
  stopUdpStream()

  // 清空视频元素
  if (videoEl.value) {
    const video = videoEl.value
    video.srcObject = null
    video.src = ''
    video.poster = ''
  }

  console.log('[Dashboard] 视频资源已清理')
}

// ==================== UDP 图传相关 ====================
let udpCleanupHandler: (() => void) | null = null
let udpFpsTimer: number | null = null
let udpFrameCountForFps = 0
let udpBytesReceived = 0
let udpFpsStartTime = 0

// UDP Canvas -> MediaStream (通过 captureStream 创建视频流)
const udpCanvasEl = ref<HTMLCanvasElement | null>(null)
let udpCanvasCtx: CanvasRenderingContext2D | null = null
let udpMediaStream: MediaStream | null = null
let pendingUdpImage: HTMLImageElement | null = null // 复用 Image 对象减少 GC

// WebCodecs 解码器 (支持 H.264/H.265/MJPEG)
let videoDecoder: VideoDecoder | null = null
let videoDecoderConfigured = false
let pendingVideoChunks: EncodedVideoChunk[] = []
let currentDecoderCodec: string = ''

// 使用从 constants 导入的 H.264/H.265 解码器配置

// 编码类型选项
const codecOptions = [
  { value: 'auto', label: '自动检测' },
  { value: 'mjpeg', label: 'MJPEG' },
  { value: 'h264', label: 'H.264' },
  { value: 'h265', label: 'H.265 (HEVC)' }
]

/**
 * 处理接收到的帧数据（直接从 IPC 调用）
 * 架构: UDP → 主进程 → IPC → 渲染器 → WebCodecs/Image → Canvas
 */
function processReceivedFrame(
  data: ArrayBuffer,
  frameInfo: { type: string; isKeyframe: boolean }
): void {
  // 根据编码类型分发到对应解码器
  const codecType =
    udpConfig.value.codec === 'auto' ? frameInfo.type || 'jpeg' : udpConfig.value.codec

  console.log(
    `[UDP] 处理帧: 类型=${codecType}, 大小=${data.byteLength}, 关键帧=${frameInfo.isKeyframe}`
  )

  if (codecType === 'h264') {
    decodeH264Frame(data, frameInfo.isKeyframe)
  } else if (codecType === 'h265') {
    decodeH265Frame(data, frameInfo.isKeyframe)
  } else {
    // MJPEG 或其他，使用 Image API 解码
    decodeMjpegFrame(data)
  }
}

/**
 * 启动 UDP 视频流接收
 * 架构: UDP → IPC → WebRTC DataChannel → WebCodecs → Canvas → MediaStream
 */
async function startUdpStream(): Promise<void> {
  if (!window.api?.udpStream) {
    console.error('[UDP] UDP API 不可用')
    videoStatus.value = 'UDP 功能不可用'
    return
  }

  if (!udpCanvasEl.value || !videoEl.value) {
    console.error('[UDP] Canvas 或 Video 元素未找到')
    videoStatus.value = 'UI 元素未就绪'
    return
  }

  try {
    udpStreamStatus.value = 'connecting'
    videoStatus.value = '正在初始化解码器...'

    // 1. 初始化 Canvas 上下文
    udpCanvasCtx = udpCanvasEl.value.getContext('2d', {
      alpha: false,
      desynchronized: true // 降低延迟
    })
    if (!udpCanvasCtx) {
      throw new Error('无法创建 Canvas 2D 上下文')
    }

    // 2. 初始化 WebCodecs 解码器（H.264/H.265）
    await initVideoDecoder(udpConfig.value.codec)

    // 3. 预创建 Image 对象（用于 MJPEG 解码）
    pendingUdpImage = new Image()

    videoStatus.value = '正在启动 UDP 接收...'

    // 4. 启动 UDP 服务器
    const result = await window.api.udpStream.start({
      host: udpConfig.value.host,
      port: udpConfig.value.port,
      bufferSize: udpConfig.value.bufferSize,
      codec: udpConfig.value.codec
    })

    if (result.success) {
      udpStreamStatus.value = 'connected'
      const codecLabel = codecOptions.find((c) => c.value === udpConfig.value.codec)?.label || ''
      cameraStatus.value = `UDP [${codecLabel}] (${udpConfig.value.port})`
      videoStatus.value = '等待首帧...'
      wasConnected.value = true

      // 重置统计
      udpStats.value = {
        receivedFrames: 0,
        fps: 0,
        bitrate: 0,
        lastFrameTime: Date.now()
      }
      udpFrameCountForFps = 0
      udpBytesReceived = 0
      udpFpsStartTime = performance.now()

      // 5. 监听 IPC 帧数据，直接送入 WebCodecs 解码
      if (window.api.udpStream.onFrame) {
        udpCleanupHandler = window.api.udpStream.onFrame(
          (frameData: { data: ArrayBuffer; info: { type: string; isKeyframe: boolean } }) => {
            // 更新统计
            udpStats.value.receivedFrames++
            udpStats.value.lastFrameTime = Date.now()
            udpFrameCountForFps++
            udpBytesReceived += frameData.data.byteLength

            // 直接处理帧数据（IPC → WebCodecs → Canvas）
            processReceivedFrame(frameData.data, frameData.info)
          }
        )
      }

      // 启动 FPS 计算定时器
      udpFpsTimer = window.setInterval(() => {
        const now = performance.now()
        const elapsed = (now - udpFpsStartTime) / 1000
        if (elapsed > 0) {
          udpStats.value.fps = Math.round(udpFrameCountForFps / elapsed)
          udpStats.value.bitrate = Math.round((udpBytesReceived * 8) / elapsed)
        }
        udpFrameCountForFps = 0
        udpBytesReceived = 0
        udpFpsStartTime = now
      }, 1000)

      console.log('[UDP] WebRTC + WebCodecs 视频流管道已启动')
    } else {
      udpStreamStatus.value = 'error'
      videoStatus.value = `UDP 启动失败: ${result.error || '未知错误'}`
      console.error('[UDP] 启动失败:', result.error)
    }
  } catch (error) {
    udpStreamStatus.value = 'error'
    videoStatus.value = `UDP 错误: ${error instanceof Error ? error.message : '未知错误'}`
    console.error('[UDP] 启动异常:', error)
  }
}

/**
 * 停止 UDP 视频流接收
 */
async function stopUdpStream(): Promise<void> {
  if (udpFpsTimer) {
    clearInterval(udpFpsTimer)
    udpFpsTimer = null
  }

  if (udpCleanupHandler) {
    udpCleanupHandler()
    udpCleanupHandler = null
  }

  if (window.api?.udpStream) {
    try {
      await window.api.udpStream.stop()
    } catch (error) {
      console.error('[UDP] 停止失败:', error)
    }
  }

  // 释放 MediaStream 资源
  if (udpMediaStream) {
    udpMediaStream.getTracks().forEach((track) => track.stop())
    udpMediaStream = null
  }

  // 清理 WebCodecs 解码器
  if (videoDecoder) {
    try {
      videoDecoder.close()
    } catch (e) {
      console.warn('[UDP] 关闭解码器失败:', e)
    }
    videoDecoder = null
    videoDecoderConfigured = false
    pendingVideoChunks = []
    currentDecoderCodec = ''
  }

  // 清理 Canvas 上下文和 Image 对象
  udpCanvasCtx = null
  pendingUdpImage = null

  // 清除 video 的 srcObject
  if (videoEl.value) {
    videoEl.value.srcObject = null
  }

  udpStreamStatus.value = 'disconnected'
  cameraStatus.value = '未连接'
  console.log('[UDP] 视频流接收已停止')
}

/**
 * 连接 MQTT 服务器
 */
async function connectMqtt(): Promise<void> {
  if (!window.api?.mqtt) {
    console.error('[MQTT] API 不可用')
    return
  }

  try {
    mqttStatus.value = 'connecting'

    // 如果使用本地 Broker，自动使用本地地址
    const brokerUrl = useLocalBroker.value
      ? `mqtt://127.0.0.1:${localBrokerPort.value}`
      : mqttConfig.value.brokerUrl

    console.log('[MQTT] 正在连接:', brokerUrl)

    // 将 Reactive Proxy 对象转换为纯对象（避免序列化错误）
    const result = await window.api.mqtt.connect({
      brokerUrl,
      clientId: mqttConfig.value.clientId || undefined,
      username: mqttConfig.value.username || undefined,
      password: mqttConfig.value.password || undefined,
      topics: mqttConfig.value.topics ? [...mqttConfig.value.topics] : undefined
    })

    if (result.success) {
      mqttStatus.value = 'connected'
      console.log('[MQTT] 连接成功')
    } else {
      mqttStatus.value = 'error'
      console.error('[MQTT] 连接失败:', result.error)
    }
  } catch (error) {
    mqttStatus.value = 'error'
    console.error('[MQTT] 连接错误:', error)
  }
}

/**
 * 断开 MQTT 连接
 */
async function disconnectMqtt(): Promise<void> {
  if (!window.api?.mqtt) {
    return
  }

  try {
    await window.api.mqtt.disconnect()
    mqttStatus.value = 'disconnected'
    console.log('[MQTT] 已断开连接')
  } catch (error) {
    console.error('[MQTT] 断开失败:', error)
  }
}

/**
 * 初始化 WebCodecs 视频解码器
 * 根据设置界面选择的编码类型初始化对应解码器
 */
async function initVideoDecoder(codecType: string): Promise<void> {
  if (!('VideoDecoder' in window)) {
    console.warn('[WebCodecs] 不支持，将使用 MJPEG 软解码')
    return
  }

  // MJPEG 不需要 WebCodecs 解码器
  if (codecType === 'mjpeg') {
    console.log('[WebCodecs] MJPEG 模式，使用 Image API 解码')
    return
  }

  try {
    // 创建解码器
    videoDecoder = new VideoDecoder({
      output: (frame: VideoFrame) => {
        renderDecodedFrame(frame)
      },
      error: (e: DOMException) => {
        console.error(`[WebCodecs] ${codecType} 解码错误:`, e.message)
        videoDecoderConfigured = false
      }
    })

    currentDecoderCodec = codecType

    // H.264 立即配置，H.265 等待关键帧配置（需要 description）
    if (codecType === 'h264') {
      const support = await VideoDecoder.isConfigSupported(H264_DECODER_CONFIG)
      if (!support.supported) {
        console.warn('[WebCodecs] H.264 解码器不支持:', H264_DECODER_CONFIG.codec)
        return
      }

      videoDecoder.configure(H264_DECODER_CONFIG)
      videoDecoderConfigured = true
      console.log('[WebCodecs] H.264 解码器已配置')
    } else if (codecType === 'h265') {
      // H.265 需要从关键帧中提取 description，暂不配置
      videoDecoderConfigured = false
      console.log('[WebCodecs] H.265 解码器已创建，等待关键帧提取 description...')
    }
  } catch (error) {
    console.error('[WebCodecs] 创建解码器失败:', error)
  }
}

/**
 * 渲染解码后的视频帧到 Canvas
 */
function renderDecodedFrame(frame: VideoFrame): void {
  if (!udpCanvasEl.value || !udpCanvasCtx || !videoEl.value) {
    frame.close()
    return
  }

  const canvas = udpCanvasEl.value
  const ctx = udpCanvasCtx
  const video = videoEl.value

  // 调整 Canvas 尺寸
  if (canvas.width !== frame.displayWidth || canvas.height !== frame.displayHeight) {
    canvas.width = frame.displayWidth
    canvas.height = frame.displayHeight
    videoSize.value = { width: frame.displayWidth, height: frame.displayHeight }

    // 创建 MediaStream
    if (!udpMediaStream) {
      udpMediaStream = canvas.captureStream(0)
      video.srcObject = udpMediaStream
      video.src = ''
      video.poster = ''
      video.play().catch((e) => console.warn('[UDP] video.play() 失败:', e))
      videoStatus.value = ''
      console.log(
        `[WebCodecs] ${currentDecoderCodec} MediaStream 已创建，尺寸:`,
        frame.displayWidth,
        'x',
        frame.displayHeight
      )
    }
  }

  // 绘制解码帧到 Canvas
  ctx.drawImage(frame, 0, 0)

  // 手动触发帧捕获
  const track = udpMediaStream?.getVideoTracks()[0] as MediaStreamTrack & {
    requestFrame?: () => void
  }
  if (track?.requestFrame) {
    track.requestFrame()
  }

  // 释放帧资源
  frame.close()
}

/**
 * H.264 帧解码
 */
function decodeH264Frame(data: ArrayBuffer, isKeyframe: boolean): void {
  if (!videoDecoder) {
    console.warn('[WebCodecs] H.264 解码器未就绪')
    return
  }

  try {
    // 首个关键帧时配置解码器
    if (!videoDecoderConfigured && isKeyframe) {
      videoDecoder.configure(H264_DECODER_CONFIG)
      videoDecoderConfigured = true
      console.log('[WebCodecs] H.264 解码器已配置')

      // 处理等待中的帧
      for (const chunk of pendingVideoChunks) {
        videoDecoder.decode(chunk)
      }
      pendingVideoChunks = []
    }

    // 创建编码视频块
    const chunk = new EncodedVideoChunk({
      type: isKeyframe ? 'key' : 'delta',
      timestamp: performance.now() * 1000,
      data
    })

    if (videoDecoderConfigured) {
      videoDecoder.decode(chunk)
    } else {
      // 等待关键帧
      if (pendingVideoChunks.length < 30) {
        pendingVideoChunks.push(chunk)
      }
    }
  } catch (error) {
    console.error('[WebCodecs] H.264 帧解码失败:', error)
  }
}

/**
 * H.265/HEVC 帧解码
 */
function decodeH265Frame(data: ArrayBuffer, isKeyframe: boolean): void {
  if (!videoDecoder) {
    console.warn('[WebCodecs] H.265 解码器未就绪')
    return
  }

  // 检查解码器状态
  if (videoDecoder.state === 'closed') {
    console.error('[WebCodecs] H.265 解码器已关闭，无法解码')
    // 尝试重新创建解码器
    videoDecoderConfigured = false
    initVideoDecoder('h265')
    return
  }

  try {
    // 首个关键帧时配置解码器（Annex B 格式不需要 description）
    if (!videoDecoderConfigured && isKeyframe) {
      // 对于 Annex B 格式的 H.265，不提供 description
      // 解码器会从关键帧中自动提取 VPS/SPS/PPS
      console.log('[WebCodecs] H.265 配置 (Annex B 格式):', {
        codec: H265_DECODER_CONFIG.codec,
        keyframeSize: data.byteLength,
        decoderState: videoDecoder.state
      })

      videoDecoder.configure(H265_DECODER_CONFIG)
      videoDecoderConfigured = true
      console.log('[WebCodecs] H.265 解码器已配置，准备解码关键帧')
    }

    // 创建编码视频块
    const chunk = new EncodedVideoChunk({
      type: isKeyframe ? 'key' : 'delta',
      timestamp: performance.now() * 1000,
      data
    })

    if (videoDecoderConfigured) {
      videoDecoder.decode(chunk)
    } else {
      // 等待关键帧配置解码器
      if (isKeyframe) {
        // 如果是关键帧但解码器未配置，说明配置失败了，跳过
        console.warn('[WebCodecs] H.265 收到关键帧但解码器未配置，跳过')
      } else {
        // 非关键帧，缓存等待
        if (pendingVideoChunks.length < 100) {
          pendingVideoChunks.push(chunk)
          if (pendingVideoChunks.length === 1 || pendingVideoChunks.length % 20 === 0) {
            console.log(`[WebCodecs] H.265 等待关键帧，已缓存 ${pendingVideoChunks.length} 帧`)
          }
        } else {
          console.warn('[WebCodecs] H.265 缓存队列已满，丢弃帧')
        }
      }
    }
  } catch (error) {
    console.error('[WebCodecs] H.265 帧解码失败:', error)
    // 解码失败时重置状态，等待下一个关键帧
    if (
      error instanceof Error &&
      (error.message.includes('key frame is required') || error.message.includes('hvcC'))
    ) {
      videoDecoderConfigured = false
      pendingVideoChunks = []
      console.log('[WebCodecs] H.265 解码器已重置，等待关键帧')
    }
  }
}

/**
 * MJPEG 帧解码（使用 Image API）
 */
function decodeMjpegFrame(frameData: ArrayBuffer): void {
  if (!pendingUdpImage || !udpCanvasEl.value || !udpCanvasCtx || !videoEl.value) return

  const blob = new Blob([frameData], { type: 'image/jpeg' })
  const url = URL.createObjectURL(blob)

  const img = pendingUdpImage
  const canvas = udpCanvasEl.value
  const ctx = udpCanvasCtx
  const video = videoEl.value

  img.onload = () => {
    if (canvas.width !== img.width || canvas.height !== img.height) {
      canvas.width = img.width
      canvas.height = img.height
      videoSize.value = { width: img.width, height: img.height }

      if (!udpMediaStream) {
        udpMediaStream = canvas.captureStream(0)
        video.srcObject = udpMediaStream
        video.src = ''
        video.poster = ''
        video.play().catch((e) => console.warn('[UDP] video.play() 失败:', e))
        videoStatus.value = ''
        console.log('[MJPEG] MediaStream 已创建，尺寸:', img.width, 'x', img.height)
      }
    }

    ctx.drawImage(img, 0, 0)

    const track = udpMediaStream?.getVideoTracks()[0] as MediaStreamTrack & {
      requestFrame?: () => void
    }
    if (track?.requestFrame) {
      track.requestFrame()
    }

    URL.revokeObjectURL(url)
  }

  img.onerror = () => {
    URL.revokeObjectURL(url)
    console.warn('[MJPEG] 无效的帧数据')
  }

  img.src = url
}

// ==================== 结束 UDP 图传相关 ====================

/**
 * 启动视频文件播放
 */
async function startVideoFile(): Promise<void> {
  if (!videoEl.value) {
    throw new Error('Video 元素未找到')
  }

  // 清理旧的视频流
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop())
    localStream = null
  }

  console.log('[Dashboard] 加载视频文件:', videoFilePath.value)
  videoStatus.value = '加载视频文件...'

  try {
    // 通过 IPC 安全读取文件
    const arrayBuffer = await window.api.readVideoFile(videoFilePath.value)
    const blob = new Blob([arrayBuffer], { type: 'video/mp4' })
    const blobUrl = URL.createObjectURL(blob)

    console.log(
      '[Dashboard] Blob URL 已创建，大小:',
      (arrayBuffer.byteLength / 1024 / 1024).toFixed(2),
      'MB'
    )

    const video = videoEl.value
    video.srcObject = null
    video.src = blobUrl
    video.loop = true

    await video.play()

    videoStatus.value = ''
    cameraStatus.value = '视频文件播放中'
    wasConnected.value = true

    console.log('[Dashboard] 视频文件播放成功')
  } catch (error) {
    console.error('[Dashboard] 加载视频失败:', error)
    videoStatus.value = `加载失败: ${error instanceof Error ? error.message : '未知错误'}`
    cameraStatus.value = '错误'
    throw error
  }
}

/**
 * 连接视频源（摄像头、文件或UDP）
 */
async function connect(): Promise<void> {
  if (isConnecting.value) {
    console.log('[Dashboard] 连接中，跳过重复请求')
    return
  }

  isConnecting.value = true

  // 使用微任务让 UI 立即响应
  queueMicrotask(async () => {
    try {
      if (videoSource.value === 'file') {
        await startVideoFile()
        return
      }

      if (videoSource.value === 'udp') {
        await startUdpStream()
        return
      }

      // 摄像头模式：使用 WebRTC
      await connectCamera()
    } catch (error) {
      console.error('[Dashboard] 连接失败:', error)
      videoStatus.value = `错误: ${error instanceof Error ? error.message : '未知错误'}`
      cameraStatus.value = '错误'
      cleanup()
    } finally {
      isConnecting.value = false
    }
  })

  // 子组件 video-connected 事件回调：更新父级状态
}

// Helper that wraps connect and closes settings modal
function handleConnectAndClose(): void {
  connect()
  isSettingsVisible.value = false
}

/**
 * 连接摄像头（直连模式）
 * 直接将 MediaStream 播放到 video 元素，无 WebRTC 本地回环开销
 */
async function connectCamera(): Promise<void> {
  cleanup()
  videoStatus.value = '请授权摄像头访问...'

  // 等待下一帧渲染，确保 UI 更新
  await new Promise((resolve) => requestAnimationFrame(resolve))

  console.log('[Dashboard] 请求摄像头权限...')
  localStream = await getMediaStream()
  console.log('[Dashboard] 摄像头流获取成功, tracks:', localStream.getTracks().length)

  // 直接将摄像头流播放到 video 元素（不使用 WebRTC 本地回环）
  if (videoEl.value) {
    videoEl.value.srcObject = localStream
    videoStatus.value = ''
    cameraStatus.value = '摄像头 (直连)'
    wasConnected.value = true
    console.log('[Dashboard] 摄像头直连成功')

    // 性能优化：视频连接后可选启动模拟（如果用户启用）
    if (enableSimulation.value) {
      startHeatSimulation()
      // 状态模拟由 RobotStateManager 组件内部管理
    }

    // 如果启用了 WebRTC 分发，则启动分发（仅用于远程客户端）
    if (webrtcDistributeEnabled.value && webrtcSignalingStatus.value !== 'running') {
      await startWebRTCDistribution()
    }
  }
}

// ==================== WebRTC 网络分发 ====================
/**
 * 启动 WebRTC 网络分发
 * 创建信令服务器，允许其他设备连接观看视频流
 */
async function startWebRTCDistribution(): Promise<void> {
  try {
    webrtcSignalingStatus.value = 'starting'

    // 通过 IPC 启动信令服务器
    const result = await window.api?.startSignalingServer?.()
    if (result?.success) {
      webrtcSignalingStatus.value = 'running'
      webrtcSignalingAddress.value = result.address || ''
      console.log('[WebRTC分发] 信令服务器已启动:', webrtcSignalingAddress.value)
    } else {
      webrtcSignalingStatus.value = 'error'
      console.error('[WebRTC分发] 启动失败:', result?.error)
    }
  } catch (error) {
    webrtcSignalingStatus.value = 'error'
    console.error('[WebRTC分发] 启动异常:', error)
  }
}

/**
 * 停止 WebRTC 网络分发
 */
async function stopWebRTCDistribution(): Promise<void> {
  // 关闭所有对等连接
  rtcPeerConnections.forEach((pc, clientId) => {
    console.log('[WebRTC分发] 关闭客户端连接:', clientId)
    pc.close()
  })
  rtcPeerConnections.clear()
  webrtcConnectedClients.value = 0

  // 停止信令服务器
  if (webrtcSignalingStatus.value === 'running') {
    try {
      await window.api?.stopSignalingServer?.()
    } catch (e) {
      console.warn('[WebRTC分发] 停止信令服务器失败:', e)
    }
  }

  webrtcSignalingStatus.value = 'stopped'
  webrtcSignalingAddress.value = ''
  console.log('[WebRTC分发] 已停止')
}

/**
 * 切换 WebRTC 分发开关
 */
async function toggleWebRTCDistribution(): Promise<void> {
  if (webrtcDistributeEnabled.value) {
    // 启用时立即启动信令服务器
    await startWebRTCDistribution()
  } else {
    await stopWebRTCDistribution()
  }
}

/**
 * 复制信令服务器地址到剪贴板
 */
async function copySignalingAddress(): Promise<void> {
  if (!webrtcSignalingAddress.value) return

  try {
    await navigator.clipboard.writeText(webrtcSignalingAddress.value)
    console.log('[WebRTC分发] 地址已复制:', webrtcSignalingAddress.value)
  } catch (error) {
    console.error('[WebRTC分发] 复制失败:', error)
  }
}

// ==================== 键盘事件 ====================
/**
 * 处理全局快捷键
 */
function handleKeyDown(event: KeyboardEvent): void {
  // 如果正在输入或模态框打开，忽略快捷键
  if (
    renameModal.visible ||
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement
  ) {
    return
  }

  const key = event.key.toLowerCase()
  const code = event.code
  const keyCode = event.keyCode

  // F3 (被系统映射为 ShowAllWindows, keyCode 182): 打开/关闭开发者工具
  if (code === 'ShowAllWindows' || keyCode === 182) {
    window.api?.isDevToolsOpened?.().then((devToolsOpened) => {
      if (devToolsOpened) {
        window.api?.closeDevTools?.()
      } else {
        window.api?.openDevTools?.()
      }
    })
    event.preventDefault()
    return
  }

  switch (key) {
    case 'p':
      // 切换设置菜单（HUD 编辑模式独立控制，不随菜单关闭）
      isSettingsVisible.value = !isSettingsVisible.value
      break
    case 'escape':
      // ESC 退出 HUD 编辑模式
      if (isHudInteractive.value) {
        isHudInteractive.value = false
      }
      break
    case 'd':
      toggleDetection()
      break
    case 'e':
      isCrosshairSettingsVisible.value = !isCrosshairSettingsVisible.value
      break
    case 'b':
      // 切换弹丸购买菜单
      isAmmoPurchaseVisible.value = !isAmmoPurchaseVisible.value
      break
    case 'h':
      // 切换远程弹丸购买菜单
      isRemoteAmmoPurchaseVisible.value = !isRemoteAmmoPurchaseVisible.value
      break
    case '+':
    case '=': // 键盘上 + 和 = 是同一个键
      // 放大视频
      handleZoomIn()
      event.preventDefault()
      break
    case '-':
    case '_':
      // 缩小视频（但不低于原始大小）
      handleZoomOut()
      event.preventDefault()
      break
    case 'delete':
      // 恢复原始缩放
      if (videoZoom.value > MIN_ZOOM) {
        resetZoom()
        event.preventDefault()
      }
      break
  }
}

/**
 * 处理弹丸购买
 */
function handleAmmoPurchase(amount: number): void {
  // 从可兑换弹量中扣除
  const actualAmount = Math.min(amount, exchangeableAmmo.value)
  exchangeableAmmo.value -= actualAmount
  // 增加到当前弹量
  remainingAmmo.value += actualAmount
  console.log(`[Dashboard] 购买弹丸: ${actualAmount} 发，剩余可兑换: ${exchangeableAmmo.value}`)
}

/**
 * 处理远程弹丸购买
 */
function handleRemoteAmmoPurchase(amount: number): void {
  // TODO: 发送远程弹丸购买请求到服务器
  console.log(`[Dashboard] 远程购买弹丸请求: ${amount} 发`)
}

// ==================== 视频缩放功能 ====================
/**
 * 放大视频
 */
function handleZoomIn(): void {
  if (videoZoom.value < MAX_ZOOM) {
    videoZoom.value = Math.min(MAX_ZOOM, videoZoom.value + ZOOM_STEP)
    console.log(`[Dashboard] 视频放大: ${videoZoom.value.toFixed(2)}x`)
  }
}

/**
 * 缩小视频（不允许低于原始大小）
 */
function handleZoomOut(): void {
  if (videoZoom.value > MIN_ZOOM) {
    videoZoom.value = Math.max(MIN_ZOOM, videoZoom.value - ZOOM_STEP)
    console.log(`[Dashboard] 视频缩小: ${videoZoom.value.toFixed(2)}x`)
  }
}

/**
 * 重置缩放为原始大小
 */
function resetZoom(): void {
  videoZoom.value = MIN_ZOOM
  console.log('[Dashboard] 视频缩放已重置')
}

/**
 * 是否处于放大状态
 */
const isZoomed = computed(() => videoZoom.value > MIN_ZOOM)

/**
 * 处理机器人操控组件鼠标移动
 */
function handleRoboControlMouseMove(data: { deltaX: number; deltaY: number }): void {
  // TODO: 发送到 RemoteControl 或相应的控制模块
  // console.log('[Dashboard] 鼠标移动:', data)
  void data // 占位，避免未使用警告
}

/**
 * 处理机器人操控组件鼠标点击
 */
function handleRoboControlMouseClick(button: 'left' | 'right'): void {
  // TODO: 发送到 RemoteControl 或相应的控制模块
  console.log('[Dashboard] 鼠标点击:', button)
}

/**
 * 处理鼠标捕获状态变化
 */
function handleCaptureChange(captured: boolean): void {
  isMouseCaptured.value = captured
  console.log('[Dashboard] 鼠标捕获状态:', captured ? '已捕获' : '已释放')
}

/**
 * 处理机器人特殊操作 (K 键)
 */
function handleRobotAction(action: string, params?: Record<string, unknown>): void {
  console.log('[Dashboard] 机器人操作:', action, params)

  switch (action) {
    case 'hero-deploy':
      // 英雄部署模式切换
      // TODO: 发送部署命令
      break
    case 'engineer-assembly-menu':
      // 工程装配菜单
      // TODO: 处理装配菜单逻辑
      break
    case 'engineer-start-assembly':
      // 工程开始装配
      // TODO: 发送装配命令
      break
    case 'engineer-cancel-assembly':
      // 工程取消装配
      // TODO: 发送取消命令
      break
    case 'infantry-power-rune':
      // 步兵激活能量机关
      // TODO: 发送激活命令
      break
    case 'drone-air-support':
      // 无人机空中支援
      // TODO: 发送空中支援命令
      break
    case 'drone-dart-fire':
      // 无人机发射飞镖
      // TODO: 发送飞镖命令
      break
    default:
      console.warn('[Dashboard] 未知机器人操作:', action)
  }
}

// ==================== Dashboard 界面配置管理 ====================

/**
 * 获取当前 Dashboard 界面配置
 * 优先从 panelRegistry 获取实时位置，若无则使用模板默认值
 */
function getCurrentDashboardConfig(): DashboardLayoutConfig {
  const panelsConfig: DashboardLayoutConfig['panels'] = []

  // 遍历所有 HUD 面板模板
  Object.entries(hudTemplatesStore.templates).forEach(([id, template]) => {
    // 获取当前可见性状态
    const isVisible = panelVisibility[template.title] !== false

    // 尝试从 panelRegistry 获取实时位置
    const panelInfo = panelRegistry.get(template.title)
    let currentPosition = {
      top: template.position.top,
      left: template.position.left,
      right: template.position.right,
      bottom: template.position.bottom
    }
    let currentSize = {
      width: template.size.width,
      height: template.size.height
    }

    if (panelInfo) {
      // 使用面板的实际位置
      const actualPosition = panelInfo.getPosition()
      currentPosition = {
        top: actualPosition.top,
        left: actualPosition.left,
        right: actualPosition.right,
        bottom: actualPosition.bottom
      }
      currentSize = {
        width: actualPosition.width,
        height: actualPosition.height
      }
    }

    panelsConfig.push({
      id,
      title: template.title,
      visible: isVisible,
      position: currentPosition,
      size: currentSize,
      options: {
        hideTitleBar: template.options.hideTitleBar,
        transparent: template.options.transparent,
        opacity: template.options.opacity
      }
    })
  })

  return {
    name: '',
    version: '1.0',
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
    panels: panelsConfig
  }
}

/**
 * 处理 Dashboard 配置加载
 * 同时更新模板数据和实际面板位置
 */
function handleDashboardConfigLoaded(config: DashboardLayoutConfig): void {
  console.log('[Dashboard] 加载界面配置:', config.name)

  // 应用面板配置
  for (const panelConfig of config.panels) {
    // 更新可见性
    panelVisibility[panelConfig.title] = panelConfig.visible

    // 查找对应的模板
    const template = hudTemplatesStore.templates[panelConfig.id]
    if (template) {
      // 更新模板数据（用于新创建的面板）
      template.position = panelConfig.position
      template.size = panelConfig.size
      template.options.hideTitleBar = panelConfig.options.hideTitleBar
      template.options.transparent = panelConfig.options.transparent
      template.options.opacity = panelConfig.options.opacity
    }

    // 同时更新已渲染的面板实际位置
    const panelInfo = panelRegistry.get(panelConfig.title)
    if (panelInfo) {
      panelInfo.setPosition({
        top: panelConfig.position.top,
        left: panelConfig.position.left,
        right: panelConfig.position.right,
        bottom: panelConfig.position.bottom,
        width: panelConfig.size.width,
        height: panelConfig.size.height
      })
    }
  }

  console.log('[Dashboard] 配置应用完成，已更新', config.panels.length, '个面板')
}

/**
 * 处理 Dashboard 配置变更
 */
function handleDashboardConfigChanged(filename: string): void {
  console.log('[Dashboard] 配置已切换:', filename || '默认配置')
}

/**
 * 重新加载应用
 */
function handleReload(): void {
  // if (window.api?.reload) {
  //   console.log('[Dashboard] 重新加载应用...')
  //   window.api.reload()
  // }
  console.log('[Dashboard] 重新加载功能暂未实现')
}

// ==================== 生命周期 ====================
// ==================== 下拉框选项 ====================
// cameraOptions 已迁移到 VideoSourceManager 组件，父组件无需单独维护。

const robotOptions = computed<SelectOption[]>(() => {
  return robotTypes.value.map((robot) => ({
    label: robot,
    value: robot
  }))
})

// ==================== 生命周期钩子 ====================
// UDP 错误监听清理函数
let udpErrorCleanup: (() => void) | null = null
let mqttStatusCleanup: (() => void) | null = null
let mqttMessageCleanup: (() => void) | null = null
let mqttBrokerStatusCleanup: (() => void) | null = null

onMounted(async () => {
  console.log('[Dashboard] 组件已挂载')

  // GPU 编码支持检查由 PerformanceOptimizer 组件自动处理
  // 子组件会在 onMounted 中直接同步状态到 Pinia store

  // 加载 HUD 模板并初始化组件配置
  await hudTemplatesStore.loadTemplates()

  // 等待 DOM 更新后加载各个面板的组件配置
  await nextTick()
  loadPanelWidgets()

  // 同步服务器状态
  try {
    // 检查 FastAPI 服务器状态
    const detectionStatus = await window.api.detection.getStatus()
    if (detectionStatus.running) {
      detectionServerStatus.value = 'running'
      console.log('[Dashboard] FastAPI 服务器运行中')
    }

    // 检查 Pipe 服务器状态
    if (window.api.pipeServer) {
      const pipeStatus = await window.api.pipeServer.getStatus()
      if (pipeStatus.running) {
        pipeServerStatus.value = pipeStatus.status || 'running'
        console.log('[Dashboard] Pipe 服务器运行中')
      }
    }

    // 检查 UDP 流状态
    if (window.api?.udpStream) {
      const udpStatus = await window.api.udpStream.getStatus()
      if (udpStatus.running) {
        udpStreamStatus.value = 'connected'
        console.log('[Dashboard] UDP 流服务运行中')
      }
    }
  } catch (error) {
    console.warn('[Dashboard] 获取服务器状态失败:', error)
  }

  // 监听 UDP 错误
  if (window.api?.udpStream?.onError) {
    udpErrorCleanup = window.api.udpStream.onError((error: string) => {
      console.error('[UDP] 错误:', error)
      udpStreamStatus.value = 'error'
      videoStatus.value = `UDP 错误: ${error}`
    })
  }

  // 监听 MQTT 状态变化
  if (window.api?.mqtt?.onStatus) {
    mqttStatusCleanup = window.api.mqtt.onStatus((data: { status: string; connected: boolean }) => {
      console.log('[MQTT] 状态变化:', data.status)
      mqttStatus.value = data.status as 'disconnected' | 'connecting' | 'connected' | 'error'
      // 同步到 MQTT Data Store
      mqttDataStore.setConnectionStatus(data.connected)
    })
  }

  // 监听 MQTT 消息
  if (window.api?.mqtt?.onMessage) {
    mqttMessageCleanup = window.api.mqtt.onMessage(
      (data: {
        topic: string
        messageType: string
        data: object | string
        raw: string
        timestamp: number
      }) => {
        console.log('[MQTT] 收到消息:', data.topic, data.data)
        mqttStats.value.messagesReceived++
        mqttStats.value.lastMessageTime = Date.now()

        // 同步到 MQTT Data Store
        mqttDataStore.handleMessage(data.topic, data.messageType as any, data.data)

        // 存储消息（限制数量）
        mqttMessages.value.unshift({
          topic: data.topic,
          messageType: data.messageType,
          data: data.data,
          timestamp: data.timestamp
        })
        if (mqttMessages.value.length > maxMqttMessages) {
          mqttMessages.value.pop()
        }
      }
    )
  }

  // 获取 MQTT 初始状态
  if (window.api?.mqtt?.getStatus) {
    try {
      const status = await window.api.mqtt.getStatus()
      mqttStatus.value = status.status as 'disconnected' | 'connecting' | 'connected' | 'error'
      mqttDataStore.setConnectionStatus(status.connected)
    } catch (error) {
      console.warn('[Dashboard] 获取 MQTT 状态失败:', error)
    }
  }

  // 监听本地 Broker 状态变化
  if (window.api?.mqtt?.onLocalBrokerStatus) {
    mqttBrokerStatusCleanup = window.api.mqtt.onLocalBrokerStatus(
      (data: { status: string; port: number }) => {
        console.log('[Local Broker] 状态变化:', data)
        localBrokerStatus.value = data.status as 'stopped' | 'starting' | 'running' | 'error'
        localBrokerPort.value = data.port
      }
    )
  }

  // 获取本地 Broker 初始状态
  if (window.api?.mqtt?.getLocalBrokerStatus) {
    try {
      const brokerState = await window.api.mqtt.getLocalBrokerStatus()
      localBrokerStatus.value = brokerState.status as 'stopped' | 'starting' | 'running' | 'error'
      localBrokerPort.value = brokerState.port
    } catch (error) {
      console.warn('[Dashboard] 获取本地 Broker 状态失败:', error)
    }
  }

  // 注册全局快捷键
  window.addEventListener('keydown', handleKeyDown)

  // 加载摄像头设备列表
  await loadCameraDevices()

  // 加载机器人配置文件
  try {
    if (window.api?.getRobotConfig) {
      robotConfig.value = await window.api.getRobotConfig()
      console.log('[Dashboard] 机器人配置加载成功:', robotConfig.value)
    }
  } catch (error) {
    console.warn('[Dashboard] 无法加载机器人配置:', error)
  }

  // 加载机器人类型列表
  try {
    if (window.api?.getRobotTypes) {
      robotTypes.value = await window.api.getRobotTypes()
      if (robotTypes.value.length > 0) {
        selectedRobot.value = robotTypes.value[0]
        console.log('[Dashboard] 默认选择机器人:', selectedRobot.value)
        // 配置加载由 RobotStateManager 组件通过 watch robotName prop 自动处理
      }
    }
  } catch (error) {
    console.warn('[Dashboard] 无法加载机器人类型:', error)
  }

  // 加载 HUD 模板
  await hudTemplatesStore.loadTemplates()
})

onUnmounted(() => {
  console.log('[Dashboard] 组件卸载中...')

  // 清理 UDP 错误监听
  if (udpErrorCleanup) {
    udpErrorCleanup()
    udpErrorCleanup = null
  }

  // 清理 MQTT 监听
  if (mqttStatusCleanup) {
    mqttStatusCleanup()
    mqttStatusCleanup = null
  }
  if (mqttMessageCleanup) {
    mqttMessageCleanup()
    mqttMessageCleanup = null
  }
  if (mqttBrokerStatusCleanup) {
    mqttBrokerStatusCleanup()
    mqttBrokerStatusCleanup = null
  }

  // 移除事件监听
  window.removeEventListener('keydown', handleKeyDown)

  // 清理资源
  cleanup()
  stopHeatSimulation()
  stopDetection()
})

onActivated(() => {
  console.log('[Dashboard] 组件激活')

  // 重新添加键盘事件监听（确保先移除再添加，避免重复）
  window.removeEventListener('keydown', handleKeyDown)
  window.addEventListener('keydown', handleKeyDown)

  // 自动重连（如果之前已连接）
  if (wasConnected.value) {
    console.log('[Dashboard] 自动重连视频源...')
    connect()
  }

  // 性能优化：不自动启动模拟，由用户或视频连接触发
})

onDeactivated(() => {
  console.log('[Dashboard] 组件失活')

  // 移除键盘事件监听，避免在其他页面触发（如 3D 地图页面）
  window.removeEventListener('keydown', handleKeyDown)

  // 清理资源（保留 wasConnected 状态）
  cleanup()
})

// ==================== HUD 上下文菜单逻辑 ====================
const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  type: 'create',
  target: ''
})

const handleHudContextMenu = (event: MouseEvent): void => {
  if (!isHudInteractive.value) return

  // 阻止默认菜单
  event.preventDefault()

  // 显示自定义菜单
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    type: 'create',
    target: ''
  }
}

const handlePanelContextMenu = (payload: { event: MouseEvent; title: string }): void => {
  if (!isHudInteractive.value) return

  const { event, title } = payload

  // 显示自定义菜单 (编辑)
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    type: 'panel',
    target: title
  }
}

const closeContextMenu = (): void => {
  contextMenu.value.visible = false
}

// ==================== HUD 状态管理 ====================
const hudTemplatesStore = useHudTemplatesStore()

// 组件映射表
const componentMap = {
  VehicleAttitude,
  ModuleStatus,
  RobotStateManager,
  PanelWidgetContainer,
  MiniMap,
  ViewportFrame,
  MessageList,
  PitchIndicator,
  WeaponStatus
}

const panelVisibility = reactive<Record<string, boolean>>({})

// 监听模板加载，自动更新 panelVisibility
hudTemplatesStore.$subscribe((_mutation, state) => {
  Object.values(state.templates).forEach((template) => {
    if (panelVisibility[template.title] === undefined) {
      // 使用 defaultVisible 配置，如果未定义则默认显示
      panelVisibility[template.title] = template.options.defaultVisible !== false
    }
  })
})

// ==================== 菜单动作处理 ====================

// 重命名模态框状态
const renameModal = reactive({
  visible: false,
  targetId: '',
  currentTitle: '',
  newTitle: ''
})

const handleRenamePanel = (title: string): void => {
  // Find template by title
  const entry = Object.entries(hudTemplatesStore.templates).find(([_, t]) => t.title === title)
  if (!entry) {
    console.error('Template not found for title:', title)
    return
  }
  const [id] = entry

  renameModal.targetId = id
  renameModal.currentTitle = title
  renameModal.newTitle = title
  renameModal.visible = true
}

const confirmRename = async (): Promise<void> => {
  if (renameModal.newTitle && renameModal.newTitle !== renameModal.currentTitle) {
    if (typeof hudTemplatesStore.renameTemplate !== 'function') {
      console.error('renameTemplate method is missing on store!', hudTemplatesStore)
      alert('功能未就绪，请刷新页面重试')
      return
    }
    await hudTemplatesStore.renameTemplate(renameModal.targetId, renameModal.newTitle)

    // Update panelVisibility key to prevent ghost entries
    const oldTitle = renameModal.currentTitle
    const newTitle = renameModal.newTitle
    if (panelVisibility[oldTitle] !== undefined) {
      const isVisible = panelVisibility[oldTitle]
      delete panelVisibility[oldTitle]
      panelVisibility[newTitle] = isVisible
    }
  }
  renameModal.visible = false
}

const handleCreateWidget = (payload: { panelName: string; styleId: string } | string): void => {
  // 兼容旧版接口（只有styleId）和新版接口（包含panelName和styleId）
  if (typeof payload === 'string') {
    console.log('创建新组件 (旧版):', payload)
    return
  }

  console.log('创建组件:', payload)

  const containerRef = panelContainerRefs[payload.panelName]
  if (!containerRef) {
    console.error(`未找到面板 "${payload.panelName}" 的容器`)
    console.log('可用的面板:', Object.keys(panelContainerRefs))
    return
  }

  containerRef.addWidget(payload.styleId)
  console.log(`已在 "${payload.panelName}" 中添加组件 "${payload.styleId}"`)
}

const handleEditPanel = (target: string): void => {
  console.log('编辑组件:', target)
  // TODO: 打开属性编辑面板
}

const handleDeletePanel = async (target: string): Promise<void> => {
  console.log('删除组件:', target)

  // 1. 检查是否为系统内置面板（vehicle-attitude, module-status, robot-status）
  const entry = Object.entries(hudTemplatesStore.templates).find(([_, t]) => t.title === target)
  if (entry) {
    const [id] = entry
    const isBuiltInPanel = ['vehicle-attitude', 'module-status', 'robot-status'].includes(id)

    if (isBuiltInPanel) {
      alert('系统内置窗口无法删除，只能隐藏')
      return
    }

    // 2. 检查该窗口是否被其他配置使用
    if (window.api?.dashboardConfig) {
      const usageResult = await window.api.dashboardConfig.checkPanelUsage(id)
      if (usageResult.success && usageResult.usedBy.length > 0) {
        // 获取当前配置文件名
        const currentConfig = dashboardConfigRef.value?.currentConfigFilename || ''
        // 过滤掉当前配置，检查是否有其他配置使用该窗口
        const otherConfigsUsingPanel = usageResult.usedBy.filter(
          (c) => c.filename !== currentConfig
        )

        if (otherConfigsUsingPanel.length > 0) {
          const configNames = otherConfigsUsingPanel.map((c) => c.name).join('、')
          alert(
            `无法删除窗口 "${target}"，该窗口正被以下配置使用：\n${configNames}\n\n如需删除，请先从这些配置中移除该窗口。`
          )
          return
        }
      }
    }

    // 3. 确认对话框（仅用于自定义面板）
    if (!confirm(`确定要删除窗口 "${target}" 吗？此操作不可恢复。`)) {
      return
    }

    // Call store to delete file
    if (typeof hudTemplatesStore.deleteTemplate === 'function') {
      await hudTemplatesStore.deleteTemplate(id)
    }
    // Remove from visibility map
    if (panelVisibility[target] !== undefined) {
      delete panelVisibility[target]
    }
  } else {
    // Not found in templates, just hide
    if (panelVisibility[target] !== undefined) {
      panelVisibility[target] = false
    }
  }
}

const handleToggleDrawingMode = (): void => {
  store.setDrawingMode(!isDrawingMode.value)
  console.log('切换绘图模式:', !isDrawingMode.value)
}

// DrawingLayer 的 ref
const drawingLayerRef = ref<InstanceType<typeof DrawingLayer> | null>(null)

// 窗口内组件容器的 ref存储（使用reactive以便动态添加key）
const panelContainerRefs = reactive<
  Record<string, InstanceType<typeof PanelWidgetContainer> | null>
>({})

const handleTogglePanel = (target: string): void => {
  console.log('切换组件可见性:', target)
  if (panelVisibility[target] !== undefined) {
    panelVisibility[target] = !panelVisibility[target]
  }
}

const handleAddCustomPanel = async (): Promise<void> => {
  console.log('增加自定义模块')
  if (typeof hudTemplatesStore.createCustomTemplate !== 'function') {
    console.error('createCustomTemplate method is missing on store!', hudTemplatesStore)
    alert('功能未就绪，请刷新页面重试')
    return
  }
  await hudTemplatesStore.createCustomTemplate()
}

const handleManageComponents = (target: string): void => {
  console.log('管理组件排布:', target)
  // TODO: 进入组件编辑模式
}

// 加载面板组件配置
const loadPanelWidgets = (): void => {
  Object.entries(hudTemplatesStore.templates).forEach(([_id, template]) => {
    if (template.widgets && template.widgets.length > 0) {
      const containerRef = panelContainerRefs[template.title]
      if (containerRef) {
        containerRef.setWidgets(template.widgets)
        console.log(`[Dashboard] 加载面板 "${template.title}" 的组件配置:`, template.widgets.length)
      }
    }
  })
}

// 处理组件更新事件（自动保存）
const handleWidgetsUpdated = async (panelTitle: string): Promise<void> => {
  const containerRef = panelContainerRefs[panelTitle]
  if (containerRef) {
    const widgets = containerRef.getWidgets()
    // 查找对应的模板 ID
    const template = Object.entries(hudTemplatesStore.templates).find(
      ([_, t]) => t.title === panelTitle
    )
    if (template) {
      await hudTemplatesStore.saveWidgetsToTemplate(template[0], widgets)
      console.log(`[Dashboard] 自动保存面板 "${panelTitle}" 的组件配置`)
    }
  }
}

// 保存面板组件配置
const savePanelWidgets = async (): Promise<void> => {
  for (const [title, containerRef] of Object.entries(panelContainerRefs)) {
    if (containerRef) {
      const widgets = containerRef.getWidgets()
      // 查找对应的模板 ID
      const template = Object.entries(hudTemplatesStore.templates).find(
        ([_, t]) => t.title === title
      )
      if (template && widgets.length > 0) {
        await hudTemplatesStore.saveWidgetsToTemplate(template[0], widgets)
        console.log(`[Dashboard] 保存面板 "${title}" 的组件配置:`, widgets.length)
      }
    }
  }
}

// 监听编辑模式变化，退出时自动保存
watch(isHudInteractive, async (newValue, oldValue) => {
  if (oldValue === true && newValue === false) {
    // 从编辑模式退出，保存所有面板的组件配置
    console.log('[Dashboard] 退出编辑模式，保存组件配置...')
    await savePanelWidgets()
  }
})

const handleCreateGraphic = (payload: unknown): void => {
  console.log('创建图形:', payload)
  // TODO: 创建全局图形
}

const handlePlaceGraphicTemplate = (payload: {
  category: string
  template: { filename: string; content: string }
}): void => {
  console.log('放置组件模板:', payload)

  if (!drawingLayerRef.value) {
    console.error('绘图层未初始化')
    return
  }

  // 如果未处于绘图模式，先切换到绘图模式
  if (!isDrawingMode.value) {
    store.setDrawingMode(true)
    // 等待下一帧再加载模板，确保 DrawingLayer 已渲染
    nextTick(() => {
      if (drawingLayerRef.value?.loadTemplateFromXML) {
        drawingLayerRef.value.loadTemplateFromXML(payload.template.content)
        console.log(`已加载模板: ${payload.template.filename}`)
      }
    })
  } else {
    // 已在绘图模式，直接加载
    if (drawingLayerRef.value.loadTemplateFromXML) {
      drawingLayerRef.value.loadTemplateFromXML(payload.template.content)
      console.log(`已加载模板: ${payload.template.filename}`)
    }
  }
}
</script>

<template>
  <div class="dashboard-root">
    <!-- 检测服务组件（内部管理检测通信，状态直接同步到 Pinia store） -->
    <DetectionService
      ref="detectionServiceRef"
      :video-source="videoSource"
      :video-element="videoEl"
      :detection-config="detectionConfig"
      :encode-config="encodeConfig"
      :communication-mode="commMode"
      :enabled="detectionEnabled"
      style="display: none"
      @communication-status-change="handleCommunicationStatusChange"
    />

    <!-- 性能优化组件（GPU编码、基准测试，状态直接同步到 Pinia store） -->
    <PerformanceOptimizer
      ref="performanceOptimizerRef"
      :video-element="videoEl"
      style="display: none"
    />

    <main class="video-stream-area">
      <video
        ref="videoEl"
        class="video-stream"
        :style="{ transform: `scale(${videoZoom})` }"
        autoplay
        playsinline
        muted
      ></video>

      <!-- UDP 图传帧渲染 Canvas（不可见，用于 captureStream） -->
      <canvas ref="udpCanvasEl" class="udp-canvas-hidden" aria-hidden="true"></canvas>

      <!-- 缩放指示器 -->
      <Transition name="fade">
        <div v-if="isZoomed" class="zoom-indicator">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            <line x1="11" y1="8" x2="11" y2="14"></line>
            <line x1="8" y1="11" x2="14" y2="11"></line>
          </svg>
          <span class="zoom-value">{{ videoZoom.toFixed(2) }}x</span>
          <span class="zoom-hint">按 <kbd>Del</kbd> 恢复</span>
        </div>
      </Transition>

      <!-- 低血量屏幕红色渐晕效果 -->
      <Transition name="fade">
        <div
          v-if="lowHealthVignetteOpacity > 0"
          class="low-health-vignette"
          :class="{ critical: isLowHealthCritical }"
          :style="{
            '--vignette-opacity': lowHealthVignetteOpacity
          }"
          aria-label="低血量警告"
        ></div>
      </Transition>

      <!-- 目标检测覆盖层 -->
      <DetectionOverlay />

      <!-- 全局绘图层 -->
      <DrawingLayer
        ref="drawingLayerRef"
        :visible="isDrawingMode"
        :video-size="videoSize"
        @close="store.setDrawingMode(false)"
      />

      <div v-if="videoStatus" class="video-status-overlay">{{ videoStatus }}</div>

      <!-- 动态准星（带环形热量进度） -->
      <div
        class="crosshair"
        :style="{
          '--crosshair-color': crosshairConfig.color,
          '--crosshair-outline': crosshairConfig.outlineColor,
          '--crosshair-size': crosshairConfig.size + 'px',
          '--crosshair-thickness': crosshairConfig.thickness + 'px',
          '--crosshair-gap': crosshairConfig.gap + 'px',
          '--crosshair-outline-thickness': crosshairConfig.outlineThickness + 'px',
          '--crosshair-opacity': crosshairConfig.opacity,
          '--center-dot-size': crosshairConfig.centerDotSize + 'px'
        }"
        :data-style="crosshairConfig.style"
      >
        <!-- 热量环 -->
        <svg class="crosshair-ring" viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
          <circle
            class="ring-bg"
            cx="40"
            cy="40"
            r="36"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            stroke-width="4"
          />
          <circle
            class="ring"
            cx="40"
            cy="40"
            r="36"
            fill="none"
            :stroke="ringColor"
            stroke-width="4"
            stroke-linecap="round"
            :style="{
              strokeDasharray: ringCircumference,
              strokeDashoffset: ringCircumference * (1 - heatPercent)
            }"
          />
        </svg>

        <!-- 准星图形 -->
        <div class="crosshair-shape">
          <template v-if="crosshairConfig.style === 'cross'">
            <div class="line line-top"></div>
            <div class="line line-bottom"></div>
            <div class="line line-left"></div>
            <div class="line line-right"></div>
          </template>
          <template v-else-if="crosshairConfig.style === 't-shape'">
            <div class="line line-top"></div>
            <div class="line line-left"></div>
            <div class="line line-right"></div>
          </template>
          <template v-else-if="crosshairConfig.style === 'circle'">
            <div class="shape-circle"></div>
          </template>
          <template v-else-if="crosshairConfig.style === 'square'">
            <div class="shape-square"></div>
          </template>
          <template v-else-if="crosshairConfig.style === 'dot'">
            <div class="center-dot" style="--center-dot-size: 6px"></div>
          </template>
          <div
            v-if="crosshairConfig.centerDot && crosshairConfig.style !== 'dot'"
            class="center-dot"
          ></div>
        </div>
      </div>

      <div class="hint">
        按 <kbd>P</kbd> 打开设置 | 按 <kbd>D</kbd> 切换检测 | 按 <kbd>E</kbd> 准星设置 | 按
        <kbd>B</kbd> 弹丸购买 | 按 <kbd>H</kbd> 远程补弹
      </div>
    </main>

    <!-- HUD 层：默认不可交互（控制模式），在设置菜单中开启编辑模式 -->
    <div
      class="hud-layer"
      :class="{ interactive: isHudInteractive }"
      v-show="!isDrawingMode"
      @contextmenu="handleHudContextMenu"
    >
      <!-- HUD 编辑模式指示器 -->
      <Transition name="fade">
        <div v-if="isHudInteractive" class="hud-edit-indicator">
          <div class="hud-edit-badge">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="3" y="3" width="7" height="7"></rect>
              <rect x="14" y="3" width="7" height="7"></rect>
              <rect x="14" y="14" width="7" height="7"></rect>
              <rect x="3" y="14" width="7" height="7"></rect>
            </svg>
            <span>HUD 编辑模式</span>
            <span class="hint">按 <kbd>ESC</kbd> 退出</span>
          </div>
        </div>
      </Transition>

      <!-- 动态加载的自定义面板 -->
      <template v-for="(template, id) in hudTemplatesStore.templates" :key="id">
        <HudPanel
          v-if="panelVisibility[template.title]"
          :title="template.title"
          :team="selectedTeam || 'red'"
          :initial-style="{
            bottom: template.position.bottom,
            left: template.position.left,
            right: template.position.right,
            top: template.position.top,
            width: template.size.width,
            height: template.size.height
          }"
          :resizable="template.options.resizable"
          :hide-title-bar="template.options.hideTitleBar"
          :transparent="template.options.transparent"
          @panel-context-menu="handlePanelContextMenu"
        >
          <!-- 判断是否为默认面板，默认面板使用原组件，自定义面板使用 PanelWidgetContainer -->
          <template v-if="template.content?.component && componentMap[template.content.component]">
            <!-- 默认面板：使用原组件渲染 -->
            <!-- VehicleAttitude 特殊处理 -->
            <VehicleAttitude
              v-if="template.content.component === 'VehicleAttitude'"
              :chassis-yaw="chassisYaw"
              :gimbal-yaw="gimbalYaw"
              :team="selectedTeam || 'red'"
              v-bind="template.content.props"
            />
            <!-- PitchIndicator 特殊处理 - 绑定云台俯仰角 -->
            <PitchIndicator
              v-else-if="template.content.component === 'PitchIndicator'"
              :pitch="gimbalPitch"
              v-bind="template.content.props"
            />
            <!-- WeaponStatus 特殊处理 - 枪口热量和弹药显示 -->
            <WeaponStatus
              v-else-if="template.content.component === 'WeaponStatus'"
              v-bind="template.content.props"
            />
            <!-- RobotStateManager 特殊处理 -->
            <RobotStateManager
              v-else-if="template.content.component === 'RobotStateManager'"
              ref="robotStateRef"
              :robot-name="selectedRobot"
              :team="selectedTeam || 'red'"
              :enable-simulation="enableSimulation"
              v-bind="template.content.props"
              @config-loaded="handleRobotConfigLoaded"
            />
            <!-- ModuleStatus 和其他通用组件 -->
            <component
              v-else
              :is="componentMap[template.content.component]"
              v-bind="template.content.props"
              :team="selectedTeam || 'red'"
            />
          </template>
          <template v-else>
            <!-- 自定义面板：使用 PanelWidgetContainer 管理窗口内组件 -->
            <PanelWidgetContainer
              :ref="
                (el) => {
                  if (el && typeof el !== 'string') {
                    panelContainerRefs[template.title] = el as InstanceType<
                      typeof PanelWidgetContainer
                    >
                  }
                }
              "
              :panel-id="id"
              :editable="isHudInteractive"
              @widgets-updated="handleWidgetsUpdated(template.title)"
            />
          </template>
        </HudPanel>
      </template>

      <!-- HUD 上下文菜单 -->
      <HudContextMenu
        :visible="contextMenu.visible"
        :x="contextMenu.x"
        :y="contextMenu.y"
        :type="contextMenu.type"
        :target="contextMenu.target"
        :panels="panelVisibility"
        @close="closeContextMenu"
        @create-widget="handleCreateWidget"
        @edit-panel="handleEditPanel"
        @toggle-panel="handleTogglePanel"
        @delete-panel="handleDeletePanel"
        @add-custom-panel="handleAddCustomPanel"
        @manage-components="handleManageComponents"
        @create-graphic="handleCreateGraphic"
        @rename-panel="handleRenamePanel"
        @toggle-drawing-mode="handleToggleDrawingMode"
        @place-graphic-template="handlePlaceGraphicTemplate"
      />

      <!-- 消息通知窗口 -->
      <MessageWindow />
    </div>
    <!-- 结束 hud-layer -->

    <!-- 重命名模态框 -->
    <Transition name="modal-fade">
      <div v-if="renameModal.visible" class="modal-backdrop" @click="renameModal.visible = false">
        <div class="modal-content rename-modal" @click.stop>
          <div class="settings-header">
            <h3>重命名窗口</h3>
          </div>
          <div class="rename-body">
            <input
              v-model="renameModal.newTitle"
              type="text"
              class="rename-input"
              placeholder="输入新名称"
              @keyup.enter="confirmRename"
              @keydown.esc="renameModal.visible = false"
            />
            <div class="rename-actions">
              <button class="btn-secondary" @click="renameModal.visible = false">取消</button>
              <button class="btn-primary" @click="confirmRename">确定</button>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="modal-fade">
      <div v-if="isSettingsVisible" class="modal-backdrop" @click="isSettingsVisible = false">
        <div class="modal-content settings-modal" @click.stop>
          <button class="modal-close-btn" title="Close" @click="isSettingsVisible = false">
            ×
          </button>

          <div class="settings-header">
            <h3>图传设置</h3>
            <p class="settings-subtitle">配置视频源、网络参数和机器人类型</p>
          </div>

          <!-- 标签页导航 -->
          <div class="tabs-nav">
            <button
              class="tab-item"
              :class="{ active: activeTab === 'video' }"
              @click="activeTab = 'video'"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
                <path d="M16 3l-4 4-4-4"></path>
              </svg>
              <span>视频源</span>
            </button>
            <button
              class="tab-item"
              :class="{ active: activeTab === 'network' }"
              @click="activeTab = 'network'"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path
                  d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
                ></path>
              </svg>
              <span>网络</span>
            </button>
            <button
              class="tab-item"
              :class="{ active: activeTab === 'robot' }"
              @click="activeTab = 'robot'"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
              <span>机器人</span>
            </button>
            <button
              class="tab-item"
              :class="{ active: activeTab === 'display' }"
              @click="activeTab = 'display'"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="3"></circle>
                <path
                  d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24"
                ></path>
              </svg>
              <span>显示</span>
            </button>
          </div>

          <!-- 标签页内容 -->
          <div ref="tabsContentEl" class="tabs-content">
            <!-- 视频源标签页 -->
            <div v-show="activeTab === 'video'" class="tab-panel">
              <VideoSourceManager
                v-model:video-source="videoSource"
                v-model:selected-camera-id="selectedCameraId"
                v-model:video-file-path="videoFilePath"
                v-model:udp-config="udpConfig"
                :connected="wasConnected"
                @video-connected="handleVideoConnected"
              />

              <!-- 界面配置管理 -->
              <div class="config-divider"></div>
              <DashboardConfigManager
                ref="dashboardConfigRef"
                :get-current-config="getCurrentDashboardConfig"
                @config-loaded="handleDashboardConfigLoaded"
                @config-changed="handleDashboardConfigChanged"
              />
            </div>

            <!-- 网络标签页 -->
            <div v-show="activeTab === 'network'" class="tab-panel">
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="2" y1="12" x2="22" y2="12"></line>
                    <path
                      d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
                    ></path>
                  </svg>
                  机器人连接
                </h4>
                <div class="form-item">
                  <label for="ip">IP 地址</label>
                  <input id="ip" v-model="ipAddress" type="text" placeholder="例: 192.168.12.1" />
                </div>
                <div class="hint-text">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                  统一的机器人 IP 地址，UDP 和 MQTT 将使用此地址连接
                </div>
              </div>

              <!-- UDP 图传设置 -->
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M5 12.55a11 11 0 0 1 14.08 0"></path>
                    <path d="M1.42 9a16 16 0 0 1 21.16 0"></path>
                    <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
                    <circle cx="12" cy="20" r="1"></circle>
                  </svg>
                  UDP 图传设置
                </h4>
                <div class="form-item">
                  <label for="udp-port">监听端口</label>
                  <input
                    id="udp-port"
                    v-model.number="udpConfig.port"
                    type="number"
                    min="1024"
                    max="65535"
                    placeholder="3334"
                  />
                </div>

                <!-- 编码类型和缓冲区大小 - 放在一排 -->
                <div class="form-row-group">
                  <div class="form-item flex-1">
                    <label for="udp-codec">编码类型</label>
                    <select id="udp-codec" v-model="udpConfig.codec" class="codec-select">
                      <option v-for="opt in codecOptions" :key="opt.value" :value="opt.value">
                        {{ opt.label }}
                      </option>
                    </select>
                  </div>
                  <div class="form-item flex-1">
                    <label for="udp-buffer">缓冲区大小</label>
                    <select
                      id="udp-buffer"
                      v-model.number="udpConfig.bufferSize"
                      class="buffer-select"
                    >
                      <option :value="16384">16 KB</option>
                      <option :value="32768">32 KB</option>
                      <option :value="65536">64 KB</option>
                      <option :value="131072">128 KB</option>
                      <option :value="262144">256 KB</option>
                    </select>
                  </div>
                </div>

                <div class="codec-hint">
                  <template v-if="udpConfig.codec === 'auto'"> 自动检测帧格式（推荐） </template>
                  <template v-else-if="udpConfig.codec === 'mjpeg'">
                    MJPEG: 低延迟，兼容性好
                  </template>
                  <template v-else-if="udpConfig.codec === 'h264'">
                    H.264: 高压缩率，需 WebCodecs 支持
                  </template>
                  <template v-else-if="udpConfig.codec === 'h265'">
                    H.265: 更高压缩率，部分浏览器可能不支持
                  </template>
                </div>

                <!-- UDP 连接状态 -->
                <div class="udp-status-section">
                  <div class="status-row-inline">
                    <span class="status-label">连接状态:</span>
                    <span
                      class="status-badge udp-status"
                      :class="{
                        connected: udpStreamStatus === 'connected',
                        connecting: udpStreamStatus === 'connecting',
                        disconnected: udpStreamStatus === 'disconnected',
                        error: udpStreamStatus === 'error'
                      }"
                    >
                      {{
                        udpStreamStatus === 'connected'
                          ? '已连接'
                          : udpStreamStatus === 'connecting'
                            ? '连接中...'
                            : udpStreamStatus === 'error'
                              ? '连接错误'
                              : '未连接'
                      }}
                    </span>
                  </div>
                  <template v-if="udpStreamStatus === 'connected'">
                    <div class="udp-stats">
                      <div class="stat-item">
                        <span class="stat-label">帧率:</span>
                        <span class="stat-value">{{ udpStats.fps }} FPS</span>
                      </div>
                      <div class="stat-item">
                        <span class="stat-label">码率:</span>
                        <span class="stat-value"
                          >{{ (udpStats.bitrate / 1024 / 1024).toFixed(2) }} Mbps</span
                        >
                      </div>
                      <div class="stat-item">
                        <span class="stat-label">已接收:</span>
                        <span class="stat-value">{{ udpStats.receivedFrames }} 帧</span>
                      </div>
                    </div>
                  </template>
                </div>

                <div class="hint-text">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                  UDP 图传接收 H.265 格式的视频帧，需要在发送端配置相同的端口
                </div>
              </div>

              <!-- MQTT 设置区域 -->
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M4 11a9 9 0 0 1 9 9"></path>
                    <path d="M4 4a16 16 0 0 1 16 16"></path>
                    <circle cx="5" cy="19" r="1"></circle>
                  </svg>
                  MQTT 通信
                </h4>

                <div class="form-item">
                  <label for="mqtt-broker">Broker 地址</label>
                  <div class="input-with-button">
                    <input
                      id="mqtt-broker"
                      v-model="mqttConfig.brokerUrl"
                      type="text"
                      placeholder="mqtt://127.0.0.1:1883"
                    />
                    <button
                      v-if="mqttStatus === 'disconnected' || mqttStatus === 'error'"
                      class="inline-action-btn"
                      @click="connectMqtt"
                    >
                      连接
                    </button>
                    <button v-else class="inline-action-btn disconnect" @click="disconnectMqtt">
                      断开
                    </button>
                  </div>
                  <span class="input-hint"
                    >格式: mqtt://host:port 或 ws://host:port (WebSocket)</span
                  >
                </div>

                <div class="form-item">
                  <label for="mqtt-port">MQTT 端口</label>
                  <input
                    id="mqtt-port"
                    v-model.number="mqttConfig.port"
                    type="number"
                    min="1024"
                    max="65535"
                    placeholder="1883"
                  />
                </div>

                <div class="form-grid-2col">
                  <div class="form-item">
                    <label for="mqtt-clientid">Client ID</label>
                    <input
                      id="mqtt-clientid"
                      v-model="mqttConfig.clientId"
                      type="text"
                      placeholder="自动生成"
                    />
                  </div>
                  <div class="form-item">
                    <label for="mqtt-username">用户名 (可选)</label>
                    <input
                      id="mqtt-username"
                      v-model="mqttConfig.username"
                      type="text"
                      placeholder="无需认证留空"
                    />
                  </div>
                </div>

                <!-- MQTT 连接状态 -->
                <div class="mqtt-status-section">
                  <div class="status-row-inline">
                    <span class="status-label">连接状态:</span>
                    <span
                      class="status-badge mqtt-status"
                      :class="{
                        connected: mqttStatus === 'connected',
                        connecting: mqttStatus === 'connecting',
                        disconnected: mqttStatus === 'disconnected',
                        error: mqttStatus === 'error'
                      }"
                    >
                      {{
                        mqttStatus === 'connected'
                          ? '已连接'
                          : mqttStatus === 'connecting'
                            ? '连接中...'
                            : mqttStatus === 'error'
                              ? '连接错误'
                              : '未连接'
                      }}
                    </span>
                  </div>
                  <template v-if="mqttStatus === 'connected'">
                    <div class="mqtt-stats">
                      <div class="stat-item">
                        <span class="stat-label">已发送:</span>
                        <span class="stat-value">{{ mqttStats.messagesSent }} 条</span>
                      </div>
                      <div class="stat-item">
                        <span class="stat-label">已接收:</span>
                        <span class="stat-value">{{ mqttStats.messagesReceived }} 条</span>
                      </div>
                      <div class="stat-item" v-if="mqttStats.lastMessageTime > 0">
                        <span class="stat-label">最后消息:</span>
                        <span class="stat-value">{{
                          new Date(mqttStats.lastMessageTime).toLocaleTimeString()
                        }}</span>
                      </div>
                    </div>
                  </template>
                </div>

                <div class="hint-text">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                  MQTT 使用 Protobuf 编码消息，用于机器人状态、比赛信息等实时通信
                </div>

                <!-- MQTT 指令发送面板 -->
                <MqttCommandPanel :connected="mqttStatus === 'connected'" />
              </div>
            </div>

            <!-- 机器人标签页 -->
            <div v-show="activeTab === 'robot'" class="tab-panel">
              <!-- 机器人模式设置组件 -->
              <RoboModeSettings
                v-model="selectedRobot"
                :robot-options="robotOptions"
                @robot-change="handleRobotChange"
              />

              <div class="hint-text" style="margin-top: 12px">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="16" x2="12" y2="12"></line>
                  <line x1="12" y1="8" x2="12.01" y2="8"></line>
                </svg>
                选择的机器人类型将影响UI配色方案，性能模式仅英雄/步兵可用
              </div>
            </div>

            <!-- 显示标签页 -->
            <div v-show="activeTab === 'display'" class="tab-panel">
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="12" cy="12" r="3"></circle>
                    <path
                      d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24"
                    ></path>
                  </svg>
                  准星与界面
                </h4>
                <button class="action-card" @click="isCrosshairSettingsVisible = true">
                  <div class="action-icon">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <circle cx="12" cy="12" r="10"></circle>
                      <circle cx="12" cy="12" r="3"></circle>
                      <line x1="12" y1="2" x2="12" y2="5"></line>
                      <line x1="12" y1="19" x2="12" y2="22"></line>
                      <line x1="2" y1="12" x2="5" y2="12"></line>
                      <line x1="19" y1="12" x2="22" y2="12"></line>
                    </svg>
                  </div>
                  <div class="action-content">
                    <div class="action-title">自定义准星</div>
                    <div class="action-desc">调整准星样式、颜色和大小</div>
                  </div>
                  <svg
                    class="action-arrow"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
                <button class="action-card" @click="handleReload">
                  <div class="action-icon">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <polyline points="23 4 23 10 17 10"></polyline>
                      <polyline points="1 20 1 14 7 14"></polyline>
                      <path
                        d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"
                      ></path>
                    </svg>
                  </div>
                  <div class="action-content">
                    <div class="action-title">刷新界面</div>
                    <div class="action-desc">重新加载所有UI组件</div>
                  </div>
                  <svg
                    class="action-arrow"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
                <button class="action-card" @click="runEncodingBenchmark">
                  <div class="action-icon">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                    </svg>
                  </div>
                  <div class="action-content">
                    <div class="action-title">编码性能测试</div>
                    <div class="action-desc">比较GPU与CPU JPEG编码性能</div>
                  </div>
                  <svg
                    class="action-arrow"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
              </div>

              <!-- WebRTC 网络分发 -->
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                  WebRTC 网络分发
                </h4>

                <div class="toggle-option">
                  <label class="toggle-label">
                    <input
                      type="checkbox"
                      v-model="webrtcDistributeEnabled"
                      class="toggle-input"
                      @change="toggleWebRTCDistribution"
                    />
                    <span class="toggle-switch"></span>
                    <span class="toggle-text">启用 WebRTC 分发</span>
                  </label>
                  <div class="slider-hint">允许其他设备通过网络观看视频流</div>
                </div>

                <!-- WebRTC 分发状态 (仅在启用时显示) -->
                <div v-if="webrtcDistributeEnabled" class="webrtc-distribute-status">
                  <div class="server-status-row">
                    <span class="status-label">信令服务器:</span>
                    <span
                      class="status-badge"
                      :class="{
                        running: webrtcSignalingStatus === 'running',
                        starting: webrtcSignalingStatus === 'starting',
                        stopped: webrtcSignalingStatus === 'stopped',
                        error: webrtcSignalingStatus === 'error'
                      }"
                    >
                      {{
                        webrtcSignalingStatus === 'running'
                          ? '运行中'
                          : webrtcSignalingStatus === 'starting'
                            ? '启动中...'
                            : webrtcSignalingStatus === 'error'
                              ? '错误'
                              : '已停止'
                      }}
                    </span>
                  </div>

                  <!-- 信令地址显示 -->
                  <div v-if="webrtcSignalingAddress" class="signaling-address">
                    <span class="address-label">连接地址:</span>
                    <code class="address-value">{{ webrtcSignalingAddress }}</code>
                    <button class="copy-btn" title="复制地址" @click="copySignalingAddress">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      >
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                      </svg>
                    </button>
                  </div>

                  <!-- 已连接客户端数 -->
                  <div class="connected-clients">
                    <span class="clients-label">已连接客户端:</span>
                    <span class="clients-count">{{ webrtcConnectedClients }}</span>
                  </div>
                </div>

                <div class="slider-hint">
                  WebRTC 分发可让其他设备（手机、平板等）通过浏览器观看实时视频流
                </div>
              </div>

              <!-- 性能优化：HUD 模拟开关 -->
              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
                  </svg>
                  性能优化
                </h4>

                <div class="toggle-option">
                  <label class="toggle-label">
                    <input
                      type="checkbox"
                      v-model="enableSimulation"
                      class="toggle-input"
                      @change="
                        () => {
                          if (enableSimulation) {
                            startHeatSimulation()
                            // 状态模拟由 RobotStateManager 组件根据 enableSimulation prop 自动控制
                          } else {
                            stopHeatSimulation()
                          }
                        }
                      "
                    />
                    <span class="toggle-switch"></span>
                    <span class="toggle-text">启用 HUD 动态模拟</span>
                  </label>
                  <div class="slider-hint">
                    包括热量动画和状态模拟，关闭可大幅减少空闲时 CPU 占用
                  </div>
                </div>
              </div>

              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                  </svg>
                  性能预设
                </h4>

                <div class="preset-buttons">
                  <button
                    v-for="(config, key) in PERFORMANCE_PRESETS"
                    :key="key"
                    class="preset-btn"
                    :class="{ active: performancePreset === key }"
                    @click="applyPreset(key as PerformancePreset)"
                  >
                    <span class="preset-name">{{
                      key === 'quality'
                        ? '高质量'
                        : key === 'balanced'
                          ? '平衡'
                          : key === 'performance'
                            ? '高性能'
                            : '极速'
                    }}</span>
                    <span class="preset-fps">{{ config.desc.match(/\(.*\)/)?.[0] || '' }}</span>
                  </button>
                </div>
                <div class="slider-hint" style="margin-top: 8px">
                  极速模式使用480p+低质量压缩，可达100+ FPS（需TensorRT）
                </div>
              </div>

              <div class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M12 2L2 7l10 5 10-5-10-5z"></path>
                    <path d="M2 17l10 5 10-5M2 12l10 5 10-5"></path>
                  </svg>
                  AI检测参数
                </h4>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">装甲板置信度</span>
                    <span class="label-value">{{ detectionConfig.armorConf.toFixed(2) }}</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="detectionConfig.armorConf"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    class="slider"
                  />
                  <div class="slider-hint">值越低检测越灵敏，但可能增加误报</div>
                </div>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">车辆置信度</span>
                    <span class="label-value">{{ detectionConfig.carConf.toFixed(2) }}</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="detectionConfig.carConf"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    class="slider"
                  />
                  <div class="slider-hint">车辆检测的置信度阈值</div>
                </div>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">NMS IoU阈值</span>
                    <span class="label-value">{{ detectionConfig.iouThreshold.toFixed(2) }}</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="detectionConfig.iouThreshold"
                    min="0.3"
                    max="0.7"
                    step="0.05"
                    class="slider"
                  />
                  <div class="slider-hint">非极大值抑制阈值，控制重叠框过滤</div>
                </div>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">最大分辨率</span>
                    <span class="label-value">{{ detectionConfig.maxSize }}px</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="detectionConfig.maxSize"
                    min="640"
                    max="1920"
                    step="160"
                    class="slider"
                  />
                  <div class="slider-hint">服务器端降采样，降低可提升性能</div>
                </div>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">ROI 扩展比例</span>
                    <span class="label-value"
                      >{{ (detectionConfig.roiExpand * 100).toFixed(0) }}%</span
                    >
                  </label>
                  <input
                    type="range"
                    v-model.number="detectionConfig.roiExpand"
                    min="0.0"
                    max="0.5"
                    step="0.05"
                    class="slider"
                  />
                  <div class="slider-hint">车辆边界框扩展范围，用于装甲板检测</div>
                </div>
              </div>

              <!-- 配置面板组件：通信模式 + 图像编码配置（状态直接同步到 Pinia store） -->
              <ConfigPanels
                ref="configPanelsRef"
                :default-comm-mode="commMode"
                :default-encode-config="encodeConfig"
                :pipe-server-status="pipeServerStatus"
                :comm-connected="commConnected"
                :encoding-method="encodingMethod"
                @start-pipe-server="startPipeServer"
                @stop-pipe-server="stopPipeServer"
              />
            </div>
          </div>

          <!-- 底部操作栏 -->
          <div class="settings-footer">
            <div class="footer-info">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
              <span>按 <kbd>P</kbd> 关闭菜单</span>
            </div>
            <div class="footer-actions">
              <!-- HUD 编辑模式切换 -->
              <button
                class="modal-button-secondary hud-edit-btn"
                :class="{ active: isHudInteractive }"
                @click="isHudInteractive = !isHudInteractive"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <rect x="3" y="3" width="7" height="7"></rect>
                  <rect x="14" y="3" width="7" height="7"></rect>
                  <rect x="14" y="14" width="7" height="7"></rect>
                  <rect x="3" y="14" width="7" height="7"></rect>
                </svg>
                {{ isHudInteractive ? 'HUD 编辑中' : '编辑 HUD' }}
              </button>
              <button class="modal-button-secondary" @click="isSettingsVisible = false">
                关闭
              </button>
              <button class="modal-button-primary" @click="handleConnectAndClose">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <polyline points="16 3 21 3 21 8"></polyline>
                  <line x1="4" y1="20" x2="21" y2="3"></line>
                  <polyline points="21 16 21 21 16 21"></polyline>
                  <line x1="15" y1="15" x2="21" y2="21"></line>
                  <line x1="4" y1="4" x2="9" y2="9"></line>
                </svg>
                应用并连接
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 准星设置弹窗 -->
    <Transition name="modal-fade">
      <div
        v-if="isCrosshairSettingsVisible"
        class="modal-backdrop"
        @click="isCrosshairSettingsVisible = false"
      >
        <div class="modal-content modal-wide" @click.stop>
          <button class="modal-close-btn" title="Close" @click="isCrosshairSettingsVisible = false">
            ×
          </button>
          <h3>准星配置</h3>
          <CrosshairSettings v-model="crosshairConfig" />
          <div class="modal-actions" style="margin-top: 20px">
            <button class="modal-button-primary" @click="isCrosshairSettingsVisible = false">
              确定
            </button>
          </div>
          <div class="key-hint-footer">
            <span>按 <kbd>E</kbd> 关闭设置</span>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 弹丸购买菜单 -->
    <AmmoPurchaseMenu
      v-if="isAmmoPurchaseVisible"
      :current-ammo="remainingAmmo"
      :exchangeable-ammo="exchangeableAmmo"
      @purchase="handleAmmoPurchase"
      @close="isAmmoPurchaseVisible = false"
    />

    <!-- 远程弹丸购买菜单 -->
    <RemoteAmmoPurchaseMenu
      v-if="isRemoteAmmoPurchaseVisible"
      @purchase="handleRemoteAmmoPurchase"
      @close="isRemoteAmmoPurchaseVisible = false"
    />

    <!-- 机器人操控组件 -->
    <RoboControl
      :enabled="!isAnyMenuOpen"
      :hud-edit-mode="isHudInteractive"
      @mouse-move="handleRoboControlMouseMove"
      @mouse-click="handleRoboControlMouseClick"
      @capture-change="handleCaptureChange"
    />

    <!-- K 键机器人特殊操作提示 -->
    <RobotActionHint ref="robotActionHintRef" @action="handleRobotAction" />
  </div>
</template>

<style scoped>
.dashboard-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #000;
  /* GPU 加速和性能优化 */
  transform: translateZ(0);
  contain: layout style paint;
}

/* HUD 交互层 */
.hud-layer {
  position: absolute;
  inset: 0;
  z-index: 50;
  pointer-events: none; /* 默认不响应鼠标事件 */
}

.hud-layer.interactive {
  pointer-events: auto; /* 交互模式下响应鼠标事件 */
}

/* HUD 内的面板需要能接收事件 */
.hud-layer.interactive :deep(.hud) {
  pointer-events: auto;
}

/* 车辆姿态容器样式 */
.vehicle-attitude-container {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
}

/* HUD 编辑模式指示器 - 与操控模式指示器风格统一 */
.hud-edit-indicator {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 1000;
  pointer-events: none;
}

.hud-edit-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(59, 130, 246, 0.9);
  color: white;
  font-size: 13px;
  font-weight: 500;
  border-radius: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  white-space: nowrap;
  animation: pulse-glow-blue 2s ease-in-out infinite;
}

.hud-edit-badge svg {
  opacity: 0.9;
  flex-shrink: 0;
}

.hud-edit-badge .hint {
  opacity: 0.7;
  font-size: 11px;
  margin-left: 6px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.3);
}

.hud-edit-badge kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin: 0 2px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 3px;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
}

@keyframes pulse-glow-blue {
  0%,
  100% {
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
  }
  50% {
    box-shadow: 0 4px 20px rgba(59, 130, 246, 0.7);
  }
}

.video-stream-area {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1;
  background: #000;
  /* GPU 加速优化 */
  transform: translateZ(0);
  will-change: contents;
  contain: strict;
}

.video-stream {
  width: 100%;
  height: 100%;
  object-fit: cover;
  /* GPU 加速渲染 */
  transform-origin: center center;
  will-change: transform;
  backface-visibility: hidden;
  transition: transform 0.15s ease-out;
}

/* ==================== 视频缩放指示器 ==================== */
.zoom-indicator {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  font-size: 13px;
  font-weight: 500;
  border-radius: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 10;
  pointer-events: none;
  backdrop-filter: blur(10px);
}

.zoom-indicator svg {
  opacity: 0.9;
  color: #60a5fa;
}

.zoom-value {
  font-family: 'Consolas', 'Monaco', monospace;
  color: #60a5fa;
  font-weight: 600;
}

.zoom-hint {
  opacity: 0.7;
  font-size: 11px;
  margin-left: 6px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.3);
}

.zoom-indicator kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin: 0 2px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 3px;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
}

/* ==================== 低血量屏幕渐晕效果 ==================== */
.low-health-vignette {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  /* 径向渐变：从透明中心到红色边缘 */
  background: radial-gradient(
    ellipse at center,
    transparent 20%,
    rgba(139, 0, 0, calc(var(--vignette-opacity) * 0.4)) 50%,
    rgba(139, 0, 0, calc(var(--vignette-opacity) * 0.8)) 80%,
    rgba(139, 0, 0, var(--vignette-opacity)) 100%
  );
  /* 平滑过渡 */
  transition: opacity 0.5s ease-in-out;
  /* GPU 加速 */
  transform: translateZ(0);
  will-change: opacity;
}

/* 低血量临界状态 (< 25%)：添加脉搏动画 */
.low-health-vignette.critical {
  animation: health-pulse 1.5s ease-in-out infinite;
}

@keyframes health-pulse {
  0%,
  100% {
    opacity: 0.9;
  }
  50% {
    opacity: 1;
  }
}

/* 淡入淡出过渡 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* UDP Canvas 隐藏样式（用于 captureStream 生成 MediaStream） */
.udp-canvas-hidden {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
  /* 不影响布局 */
  visibility: hidden;
}

.video-status-overlay {
  position: absolute;
  color: #888;
  font-size: 1.5rem;
  user-select: none;
  background: rgba(0, 0, 0, 0.2);
  padding: 8px 16px;
  border-radius: 8px;
}

.hint {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.28);
  font-size: 12px;
  z-index: 50;
}

.hint kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin: 0 2px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 3px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.5);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

/* 准星样式 */
.crosshair {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 100px;
  height: 100px;
  z-index: 10;
  pointer-events: none;
}

.crosshair-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
}

.crosshair .ring {
  transform: rotate(90deg) scaleX(-1);
  transform-origin: 40px 40px;
  transition:
    stroke-dashoffset 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    stroke 0.2s;
}

.crosshair-shape {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* 准星线条 */
.crosshair .line {
  position: absolute;
  background: var(--crosshair-color);
  opacity: var(--crosshair-opacity);
  box-shadow:
    0 0 calc(var(--crosshair-outline-thickness) * 2px) var(--crosshair-outline),
    inset 0 0 calc(var(--crosshair-outline-thickness) * 2px) var(--crosshair-outline);
}

.crosshair .line-top {
  top: calc(50% - var(--crosshair-gap) - var(--crosshair-size));
  left: 50%;
  width: var(--crosshair-thickness);
  height: var(--crosshair-size);
  transform: translateX(-50%);
}

.crosshair .line-bottom {
  top: calc(50% + var(--crosshair-gap));
  left: 50%;
  width: var(--crosshair-thickness);
  height: var(--crosshair-size);
  transform: translateX(-50%);
}

.crosshair .line-left {
  top: 50%;
  left: calc(50% - var(--crosshair-gap) - var(--crosshair-size));
  width: var(--crosshair-size);
  height: var(--crosshair-thickness);
  transform: translateY(-50%);
}

.crosshair .line-right {
  top: 50%;
  left: calc(50% + var(--crosshair-gap));
  width: var(--crosshair-size);
  height: var(--crosshair-thickness);
  transform: translateY(-50%);
}

/* 中心点 */
.crosshair .center-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--center-dot-size);
  height: var(--center-dot-size);
  background: var(--crosshair-color);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  opacity: var(--crosshair-opacity);
  box-shadow: 0 0 calc(var(--crosshair-outline-thickness) * 2px) var(--crosshair-outline);
}

/* 圆形和方形样式 */
.crosshair .shape-circle,
.crosshair .shape-square {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(var(--crosshair-size) * 2);
  height: calc(var(--crosshair-size) * 2);
  transform: translate(-50%, -50%);
  border: var(--crosshair-thickness) solid var(--crosshair-color);
  opacity: var(--crosshair-opacity);
  box-sizing: border-box;
  box-shadow:
    0 0 calc(var(--crosshair-outline-thickness) * 2px) var(--crosshair-outline),
    inset 0 0 calc(var(--crosshair-outline-thickness) * 2px) var(--crosshair-outline);
}

.crosshair .shape-circle {
  border-radius: 50%;
}

/* HUD 内部内容样式 */
.small-body {
  font-size: 14px;
  font-weight: 600;
  font-family: var(--font-tech-cn);
  letter-spacing: 0.5px;
}
.status-row {
  display: flex;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.03);
}
.status-row:last-child {
  border-bottom: none;
}

.status-row.status-detail {
  padding: 4px 0;
  font-size: 12px;
  opacity: 0.85;
}

.status-row.status-detail span:first-child {
  color: rgba(255, 255, 255, 0.5);
  font-family: var(--font-tech-mono);
}

.status-row.status-detail .value {
  font-size: 11px;
  opacity: 0.9;
}

.status-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.1);
  margin: 8px 0;
}

/* 性能统计文本颜色 */
.text-success {
  color: #4ade80;
  font-weight: 600;
}

.text-info {
  color: #60a5fa;
  font-weight: 600;
}

.text-warning {
  color: #fbbf24;
  font-weight: 600;
}

.text-danger {
  color: #f87171;
  font-weight: 600;
}

/* 注意: 本车状态面板样式已移动到 RobotStateManager.vue 组件中 */

/* Settings Grid specific styles */
.settings-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 8px;
}
.settings-column {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 新设置模态框样式 - 磨砂玻璃效果 */
.settings-modal {
  width: 720px !important;
  max-width: 95vw;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  /* 磨砂玻璃效果 - 与 StatusBar/HudPanel 统一 */
  background-color: rgba(25, 28, 38, 0.65);
  backdrop-filter: blur(30px) saturate(1.2);
  -webkit-backdrop-filter: blur(30px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 25px 50px -12px rgba(0, 0, 0, 0.5);
  /* GPU 加速优化 */
  transform: translateZ(0);
  contain: layout style;
}

.settings-header {
  padding: 24px 28px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.settings-header h3 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #fff;
  letter-spacing: -0.02em;
}

.settings-subtitle {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
}

/* 标签页导航 */
.tabs-nav {
  display: flex;
  gap: 4px;
  padding: 0 24px;
  background: rgba(0, 0, 0, 0.15);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.tab-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.5);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    color 0.2s,
    background 0.2s;
  position: relative;
  border-radius: 8px 8px 0 0;
}

.tab-item svg {
  transition: transform 0.2s;
}

.tab-item:hover {
  color: rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.03);
}

.tab-item.active {
  color: #fff;
  background: linear-gradient(180deg, rgba(59, 130, 246, 0.15) 0%, rgba(59, 130, 246, 0.05) 100%);
}

.tab-item.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, #3b82f6, transparent);
}

.tab-item.active svg {
  transform: scale(1.1);
}

/* 标签页内容 */
.tabs-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px 28px;
  min-height: 320px;
  /* 滚动性能优化 */
  overscroll-behavior-y: auto;
  -webkit-overflow-scrolling: touch;
  will-change: scroll-position;
  contain: layout paint;
  /* 滚动行为 */
  scroll-behavior: smooth;
  /* 隐藏滚动条但保持功能 */
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
}

/* 滚动条样式优化 */
.tabs-content::-webkit-scrollbar {
  width: 6px;
}

.tabs-content::-webkit-scrollbar-track {
  background: transparent;
}

.tabs-content::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 3px;
}

.tabs-content::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.25);
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 24px;
  /* 渲染优化 */
  contain: content;
}

/* 配置管理分隔线 */
.config-divider {
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.1) 20%,
    rgba(255, 255, 255, 0.1) 80%,
    transparent
  );
  margin: 8px 0;
}

.panel-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.85);
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.section-title svg {
  opacity: 0.7;
}

/* 视频源卡片选择器: moved to VideoSourceManager component */

/* .source-card style moved to VideoSourceManager component */

/* 操作卡片 */
.action-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 18px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
  cursor: pointer;
  transition:
    background 0.25s,
    border-color 0.25s,
    transform 0.25s;
  will-change: transform;
  width: 100%;
  text-align: left;
  color: inherit;
}

.action-card:hover {
  background: rgba(59, 130, 246, 0.08);
  border-color: rgba(59, 130, 246, 0.3);
  transform: translateX(4px);
}

.action-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 10px;
  transition: background 0.25s;
}

.action-card:hover .action-icon {
  background: rgba(59, 130, 246, 0.15);
}

.action-icon svg {
  opacity: 0.6;
  transition:
    opacity 0.25s,
    stroke 0.25s;
}

.action-card:hover .action-icon svg {
  opacity: 1;
  stroke: #3b82f6;
}

.action-content {
  flex: 1;
}

.action-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 4px;
}

.action-desc {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
}

.action-arrow {
  flex-shrink: 0;
  opacity: 0.3;
  transition:
    opacity 0.25s,
    transform 0.25s;
  will-change: transform;
}

.action-card:hover .action-arrow {
  opacity: 0.8;
  transform: translateX(4px);
}

/* 提示文本 */
.hint-text {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: rgba(59, 130, 246, 0.08);
  border: 1px solid rgba(59, 130, 246, 0.15);
  border-radius: 8px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
  line-height: 1.5;
}

.hint-text svg {
  flex-shrink: 0;
  opacity: 0.6;
  stroke: #3b82f6;
}

/* 底部栏 */
.settings-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 28px;
  background: rgba(0, 0, 0, 0.3);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.footer-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
}

.footer-info svg {
  opacity: 0.5;
}

.footer-info kbd {
  display: inline-block;
  padding: 2px 6px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 12px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.8);
}

.footer-actions {
  display: flex;
  gap: 10px;
}

/* modal-button classes are defined in assets/modals.css */

/* HUD 编辑模式按钮 */
.hud-edit-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.2s;
}

.hud-edit-btn svg {
  width: 14px;
  height: 14px;
  opacity: 0.7;
}

.hud-edit-btn.active {
  background: rgba(59, 130, 246, 0.3);
  border-color: rgba(59, 130, 246, 0.5);
  color: #60a5fa;
}

.hud-edit-btn.active svg {
  opacity: 1;
}

/* 路径输入组 */
/* path-input styles are defined in assets/main.css */

.modal-wide {
  width: 900px !important;
  max-width: 95vw;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-row-group {
  display: flex;
  gap: 12px;
  width: 100%;
}

.form-item.flex-1 {
  flex: 1;
  min-width: 0;
}

.form-item label {
  color: rgba(255, 255, 255, 0.7);
  font-size: 13px;
  font-weight: 500;
}

.form-item input {
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #fff;
  border-radius: 8px;
  font-size: 13px;
  transition:
    border-color 0.2s,
    background 0.2s;
}

.form-item input:focus {
  outline: none;
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(0, 0, 0, 0.35);
}

/* MQTT 地址输入框和按钮组合 */
.input-with-button {
  display: flex;
  gap: 8px;
  align-items: center;
}

.input-with-button input {
  flex: 1;
}

.inline-action-btn {
  padding: 10px 20px;
  background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
  border: none;
  color: #fff;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
}

.inline-action-btn:hover {
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
  transform: translateY(-1px);
}

.inline-action-btn:active {
  transform: translateY(0);
}

.inline-action-btn.disconnect {
  background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
  box-shadow: 0 2px 8px rgba(220, 38, 38, 0.3);
}

.inline-action-btn.disconnect:hover {
  background: linear-gradient(135deg, #b91c1c 0%, #991b1b 100%);
  box-shadow: 0 4px 12px rgba(220, 38, 38, 0.4);
}

.input-hint {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
  font-style: italic;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 10px;
  user-select: none;
}

.checkbox-item label {
  color: var(--ev-c-text-2);
  cursor: pointer;
}

.checkbox-item input {
  cursor: pointer;
}

.radio-group {
  display: flex;
  gap: 16px;
  margin-top: 4px;
}

.radio-item {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: var(--ev-c-text-2);
}

.radio-item input[type='radio'] {
  cursor: pointer;
}

.radio-item span {
  font-size: 13px;
}

/* path-input-group, path-input and browse-btn styles are defined in assets/main.css */

/* 滑块组样式 */
.slider-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.slider-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: var(--ev-c-text-2);
  font-weight: 500;
}

.label-text {
  color: #e5e7eb;
}

.label-value {
  font-family: 'Courier New', monospace;
  color: #60a5fa;
  font-weight: 600;
  font-size: 14px;
}

.slider {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.08);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
  transition: background 0.2s;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}

.slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
  box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.2);
}

.slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  cursor: pointer;
  border: none;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}

.slider::-moz-range-thumb:hover {
  transform: scale(1.2);
  box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.2);
}

.slider:hover {
  background: rgba(255, 255, 255, 0.12);
}

.slider-hint {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
  font-style: italic;
}

/* 编码类型选择样式 -> 现在使用 main.css 中的 .codec-select */

/* codec-select option moved to assets/main.css */

.codec-hint {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  margin-top: 6px;
  line-height: 1.4;
}

/* Toggle 开关样式 */
.toggle-option {
  margin-bottom: 12px;
}

.toggle-label {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.toggle-input {
  display: none;
}

.toggle-switch {
  position: relative;
  width: 44px;
  height: 22px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 11px;
  transition: background 0.2s;
}

.toggle-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  background: rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  transition: transform 0.2s;
}

.toggle-input:checked + .toggle-switch {
  background: rgba(102, 187, 106, 0.6);
}

.toggle-input:checked + .toggle-switch::after {
  transform: translateX(22px);
  background: #66bb6a;
}

.toggle-text {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
}

/* 编码状态显示 */
.encode-status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
}

.encode-status .status-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.encode-status .status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 4px;
}

.encode-status .status-badge.gpu {
  background: rgba(102, 187, 106, 0.2);
  color: #66bb6a;
}

.encode-status .status-badge.cpu {
  background: rgba(255, 193, 7, 0.2);
  color: #ffc107;
}

.encode-status .status-badge.pipe {
  background: rgba(33, 150, 243, 0.2);
  color: #2196f3;
}

/* 性能预设按钮 */
.preset-buttons {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.preset-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 8px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  cursor: pointer;
  transition:
    background 0.2s,
    border-color 0.2s;
}

.preset-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.25);
}

.preset-btn.active {
  background: rgba(102, 187, 106, 0.15);
  border-color: rgba(102, 187, 106, 0.5);
}

.preset-name {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
}

.preset-btn.active .preset-name {
  color: #66bb6a;
}

.preset-fps {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  margin-top: 2px;
}

.preset-btn.active .preset-fps {
  color: rgba(102, 187, 106, 0.8);
}

/* browse-btn:active moved to assets/main.css */

/* 通信模式和编码配置样式已迁移到 ConfigPanels.vue */

/* WebRTC 分发状态样式 */
.webrtc-distribute-status {
  margin-top: 12px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
}

.signaling-address {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
  padding: 8px 12px;
  background: rgba(96, 165, 250, 0.1);
  border-radius: 6px;
}

.address-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.address-value {
  flex: 1;
  font-size: 13px;
  font-family: 'SF Mono', 'Monaco', 'Consolas', monospace;
  color: #60a5fa;
  background: transparent;
  border: none;
  word-break: break-all;
}

.copy-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.7);
  cursor: pointer;
  transition:
    background 0.2s,
    color 0.2s;
}

.copy-btn:hover {
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
}

.connected-clients {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.clients-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.clients-count {
  font-size: 14px;
  font-weight: 600;
  color: #34d399;
  padding: 2px 10px;
  background: rgba(52, 211, 153, 0.15);
  border-radius: 12px;
}

/* UDP 图传设置样式 */
.form-grid-2col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 16px;
}

.udp-status-section {
  margin-top: 16px;
  padding: 12px 16px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
}

.status-row-inline {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-row-inline .status-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.6);
}

.udp-status {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 12px;
  border-radius: 6px;
}

.udp-status.connected {
  background: rgba(34, 197, 94, 0.2);
  color: #4ade80;
}

.udp-status.connecting {
  background: rgba(251, 191, 36, 0.2);
  color: #fbbf24;
  animation: pulse 1.5s infinite;
}

.udp-status.disconnected {
  background: rgba(156, 163, 175, 0.2);
  color: #9ca3af;
}

.udp-status.error {
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
}

.udp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed rgba(255, 255, 255, 0.08);
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
}

.stat-value {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  font-family: 'Consolas', 'Monaco', monospace;
}

.udp-control-buttons {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}

.udp-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s,
    border-color 0.2s,
    transform 0.2s;
  will-change: transform;
}

.udp-btn.start {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.2), rgba(22, 163, 74, 0.3));
  color: #4ade80;
  border: 1px solid rgba(34, 197, 94, 0.3);
}

.udp-btn.start:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.3), rgba(22, 163, 74, 0.4));
  border-color: rgba(34, 197, 94, 0.5);
  transform: translateY(-1px);
}

.udp-btn.stop {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.3));
  color: #f87171;
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.udp-btn.stop:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.3), rgba(220, 38, 38, 0.4));
  border-color: rgba(239, 68, 68, 0.5);
  transform: translateY(-1px);
}

.udp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  transform: none !important;
}

/* MQTT 样式 */
.mqtt-status-section {
  margin-top: 16px;
  padding: 12px 16px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
}

.mqtt-status {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 12px;
  border-radius: 6px;
}

.mqtt-status.connected {
  background: rgba(34, 197, 94, 0.2);
  color: #4ade80;
}

.mqtt-status.connecting {
  background: rgba(251, 191, 36, 0.2);
  color: #fbbf24;
  animation: pulse 1.5s infinite;
}

.mqtt-status.disconnected {
  background: rgba(156, 163, 175, 0.2);
  color: #9ca3af;
}

.mqtt-status.error {
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
}

.mqtt-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed rgba(255, 255, 255, 0.08);
}

.mqtt-control-buttons {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}

.mqtt-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s,
    border-color 0.2s,
    transform 0.2s;
  will-change: transform;
}

.mqtt-btn.start {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(37, 99, 235, 0.3));
  color: #60a5fa;
  border: 1px solid rgba(59, 130, 246, 0.3);
}

.mqtt-btn.start:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.3), rgba(37, 99, 235, 0.4));
  border-color: rgba(59, 130, 246, 0.5);
  transform: translateY(-1px);
}

.mqtt-btn.stop {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.3));
  color: #f87171;
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.mqtt-btn.stop:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.3), rgba(220, 38, 38, 0.4));
  border-color: rgba(239, 68, 68, 0.5);
  transform: translateY(-1px);
}

.mqtt-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  transform: none !important;
}

.readonly-input {
  background: rgba(0, 0, 0, 0.3) !important;
  color: rgba(255, 255, 255, 0.5) !important;
  cursor: default !important;
}

.checkbox-item {
  margin-top: 8px;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
}

.checkbox-label input[type='checkbox'] {
  width: 16px;
  height: 16px;
  accent-color: #3b82f6;
  cursor: pointer;
}

/* 本地 Broker 样式 */
.local-broker-section {
  margin-bottom: 16px;
  padding: 12px;
  background: rgba(59, 130, 246, 0.08);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 8px;
}

.local-broker-config {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed rgba(255, 255, 255, 0.1);
}

.inline-form {
  display: flex;
  align-items: center;
  gap: 10px;
}

.inline-form label {
  white-space: nowrap;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
}

.port-input {
  width: 100px !important;
  text-align: center;
}

.broker-status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 4px;
  white-space: nowrap;
}

.broker-status-badge.running {
  background: rgba(34, 197, 94, 0.2);
  color: #4ade80;
}

.broker-status-badge.starting {
  background: rgba(251, 191, 36, 0.2);
  color: #fbbf24;
  animation: pulse 1.5s infinite;
}

.broker-status-badge.stopped {
  background: rgba(156, 163, 175, 0.2);
  color: #9ca3af;
}

.broker-status-badge.error {
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
}

.local-broker-hint {
  margin-top: 8px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  line-height: 1.4;
}

/* 重命名模态框样式 */
.rename-modal {
  width: 360px !important;
  max-width: 90vw;
  padding: 20px !important;
}

.rename-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 10px;
}

.rename-input {
  width: 100%;
  padding: 10px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  color: #fff;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;
}

.rename-input:focus {
  border-color: #3b82f6;
}

.rename-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.btn-secondary {
  padding: 8px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 4px;
  color: #fff;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.2);
}

.btn-primary {
  padding: 8px 16px;
  background: #3b82f6;
  border: none;
  border-radius: 4px;
  color: #fff;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-primary:hover {
  background: #2563eb;
}

/* 底部按键提示 */
.key-hint-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12px;
  color: #64748b;
}

.key-hint-footer kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}
</style>
