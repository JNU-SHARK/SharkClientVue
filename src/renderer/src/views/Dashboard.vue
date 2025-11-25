<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, onActivated, onDeactivated, inject } from 'vue'
import type Peer from 'simple-peer'
import SimplePeer from 'simple-peer'
import HudPanel from '../components/HudPanel.vue'
import DetectionOverlay, { type Detection } from '../components/DetectionOverlay.vue'
import CrosshairSettings, { type CrosshairConfig } from '../components/CrosshairSettings.vue'
import CustomSelect, { type SelectOption } from '../components/CustomSelect.vue'
import {
  smartEncodeCanvasToJpeg,
  isWebCodecsSupported,
  benchmarkEncoding
} from '../store/gpu-encoder'

// ==================== 常量定义 ====================
const DETECTION_WS_URL = 'ws://127.0.0.1:8000/ws/detect'
const VIDEO_CONSTRAINTS = {
  width: { ideal: 1280 },
  height: { ideal: 720 }
} as const
const MAX_MUZZLE_HEAT = 100
const RING_RADIUS = 36
const HEAT_SIMULATION_INTERVAL = 100 // ms

// 类型定义
type VideoSource = 'camera' | 'file'
type TabType = 'video' | 'network' | 'robot' | 'display'
type DetectionServerStatus = 'stopped' | 'starting' | 'running' | 'error'
type TeamType = 'red' | 'blue' | null
type CommMode = 'websocket' | 'pipe' // 通信模式

// ==================== 状态管理 ====================
// UI 状态
const isSettingsVisible = ref(false)
const isCrosshairSettingsVisible = ref(false)
const activeTab = ref<TabType>('video')

// Inject status bar methods from parent
const statusBarMethods = inject('statusBarMethods', {
  updateScore: (_team: 'red' | 'blue', _increment: number) => {},
  resetScore: () => {}
})

// 网络配置
const ipAddress = ref('192.168.1.10')
const serialPort = ref('COM3')

// 机器人配置
const robotTypes = ref<string[]>([])
const selectedRobot = ref('')

// 准星配置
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

// 性能预设模式
type PerformancePreset = 'quality' | 'balanced' | 'performance' | 'ultra'
const performancePreset = ref<PerformancePreset>('balanced')

// 预设配置映射
const PRESETS = {
  quality: {
    encode: { quality: 0.8, maxSize: 1280, enableDownsample: true },
    detect: { armorConf: 0.2, carConf: 0.2, maxSize: 1280 },
    desc: '高质量 (~20 FPS)'
  },
  balanced: {
    encode: { quality: 0.6, maxSize: 960, enableDownsample: true },
    detect: { armorConf: 0.25, carConf: 0.25, maxSize: 960 },
    desc: '平衡模式 (~30 FPS)'
  },
  performance: {
    encode: { quality: 0.5, maxSize: 640, enableDownsample: true },
    detect: { armorConf: 0.3, carConf: 0.3, maxSize: 640 },
    desc: '高性能 (~60 FPS)'
  },
  ultra: {
    encode: { quality: 0.4, maxSize: 480, enableDownsample: true },
    detect: { armorConf: 0.35, carConf: 0.35, maxSize: 480 },
    desc: '极速模式 (~100+ FPS)'
  }
} as const

// 检测参数配置
const detectionConfig = ref({
  armorConf: 0.25, // 装甲板置信度阈值
  carConf: 0.25, // 车辆置信度阈值
  iouThreshold: 0.45, // NMS IoU阈值
  maxSize: 960, // 服务器端降采样
  roiExpand: 0.15 // ROI扩展比例 (15%)
})

// 客户端编码配置
const encodeConfig = ref({
  quality: 0.6, // JPEG质量 (降低以提升性能)
  maxSize: 960, // 编码前下采样尺寸
  enableDownsample: true // 启用下采样
})

// 编码方式状态
const encodingMethod = ref<'gpu' | 'cpu'>('cpu')
const gpuSupported = ref(false)

// 通信模式状态
const commMode = ref<CommMode>('websocket') // 默认使用 WebSocket
const pipeConnected = ref(false) // Named Pipe 连接状态

// Pipe 服务器状态
type PipeServerStatus = 'stopped' | 'starting' | 'running' | 'error'
const pipeServerStatus = ref<PipeServerStatus>('stopped')

// 监听 Pipe 服务器状态变化
if (window.api?.pipeServer?.onStatusChanged) {
  window.api.pipeServer.onStatusChanged((status: string) => {
    console.log('[Dashboard] Pipe 服务器状态变化:', status)
    pipeServerStatus.value = status as PipeServerStatus
    if (status === 'stopped' || status === 'error') {
      pipeConnected.value = false
    }
  })
}

// 视频状态
const videoEl = ref<HTMLVideoElement | null>(null)
const videoStatus = ref('按 P 键打开菜单，选择视频源后连接')
const cameraStatus = ref('未连接')
const videoSource = ref<VideoSource>('camera')
const videoFilePath = ref('e:\\download\\QQ20251121-132437.mp4')
const cameraDevices = ref<MediaDeviceInfo[]>([])
const selectedCameraId = ref('')
const isConnecting = ref(false)
const wasConnected = ref(false)

// WebRTC 连接
let localStream: MediaStream | null = null
let peer1: Peer.Instance | null = null
let peer2: Peer.Instance | null = null
const ICE_CONFIG: RTCConfiguration = { iceServers: [] }

/**
 * 浏览并选择视频文件
 */
const handleBrowseVideoFile = async (): Promise<void> => {
  try {
    const path = await window.api.selectFile()
    if (path) {
      videoFilePath.value = path
      console.log('[Dashboard] 选择视频文件:', path)
    }
  } catch (error) {
    console.error('[Dashboard] 选择文件失败:', error)
  }
}

/**
 * 运行编码性能测试
 */
const runEncodingBenchmark = async (): Promise<void> => {
  if (!videoEl.value) {
    console.warn('[性能测试] 没有可用的视频元素')
    return
  }

  try {
    // 创建测试Canvas
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      console.error('[性能测试] 无法创建Canvas上下文')
      return
    }

    // 设置Canvas尺寸
    canvas.width = videoEl.value.videoWidth || 1280
    canvas.height = videoEl.value.videoHeight || 720

    // 绘制当前视频帧
    ctx.drawImage(videoEl.value, 0, 0, canvas.width, canvas.height)

    // 运行性能测试
    console.log('[性能测试] 开始编码性能基准测试...')
    const results = await benchmarkEncoding(canvas, 10) // 10次迭代

    // 显示结果
    if (results.gpuTime > 0) {
      console.log(`[性能测试] 测试完成:
        GPU编码: ${results.gpuTime.toFixed(2)}ms
        CPU编码: ${results.cpuTime.toFixed(2)}ms
        加速比: ${results.speedup.toFixed(2)}x`)
    } else {
      console.log(`[性能测试] 测试完成:
        CPU编码: ${results.cpuTime.toFixed(2)}ms
        GPU编码: 不支持`)
    }

    alert(
      `性能测试完成！\n\n${
        results.gpuTime > 0
          ? `GPU编码: ${results.gpuTime.toFixed(2)}ms\nCPU编码: ${results.cpuTime.toFixed(2)}ms\n加速比: ${results.speedup.toFixed(2)}x`
          : `CPU编码: ${results.cpuTime.toFixed(2)}ms\nGPU编码: 不支持`
      }`
    )
  } catch (error) {
    console.error('[性能测试] 测试失败:', error)
    alert('性能测试失败，请查看控制台日志')
  }
}

// ==================== 目标检测相关 ====================
const detectionEnabled = ref(false)
const detections = ref<Detection[]>([])
const videoSize = ref({ width: 0, height: 0 })
const detectionFrameSize = ref({ width: 0, height: 0 }) // 新增: 检测帧尺寸
const detectionServerStatus = ref<DetectionServerStatus>('stopped')
let detectionFrameId: number | null = null
let detectionWebSocket: WebSocket | null = null
let wsReconnectTimer: number | null = null
let isProcessingFrame = false // 流控标志：防止消息堆积

// 复用对象 - 减少GC压力和内存分配
let captureCanvas: HTMLCanvasElement | null = null
let captureCtx: CanvasRenderingContext2D | null = null
let lastCaptureWidth = 0
let lastCaptureHeight = 0
let configCache: { str: string; bytes: Uint8Array } | null = null // 配置缓存

// 性能统计
const detectionStats = ref({
  processingTime: 0, // 单次处理时间 (ms)
  inferenceTime: 0, // 服务器推理时间 (ms)
  currentFPS: 0, // 当前实际 FPS
  totalLatency: 0, // 总延迟 (ms)
  captureTime: 0, // 帧捕获时间 (ms)
  encodeTime: 0, // JPEG编码时间 (ms)
  networkTime: 0, // 网络往返时间 (ms)
  renderTime: 0, // 渲染延迟 (ms)
  lastUpdateTime: 0 // 上次更新时间戳
})
let frameCount = 0
let fpsStartTime = performance.now()

// 监听主进程服务器状态变化
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    console.log('[Dashboard] 服务器状态变化:', status)
    if (status === 'running') {
      detectionServerStatus.value = 'running'
    } else if (status === 'stopped') {
      detectionServerStatus.value = 'stopped'
      detectionEnabled.value = false
      disconnectDetectionWebSocket()
      if (detectionFrameId) {
        cancelAnimationFrame(detectionFrameId)
        detectionFrameId = null
      }
      detections.value = []
    }
  })
}

/**
 * 连接WebSocket检测服务
 */
const connectDetectionWebSocket = (): void => {
  if (detectionWebSocket?.readyState === WebSocket.OPEN) {
    console.log('[WebSocket] 已连接，无需重新连接')
    return
  }

  console.log('[WebSocket] 开始连接检测服务...')

  try {
    detectionWebSocket = new WebSocket(DETECTION_WS_URL)
    detectionWebSocket.binaryType = 'arraybuffer'

    detectionWebSocket.onopen = () => {
      console.log('[WebSocket] 连接成功')
      if (wsReconnectTimer) {
        clearTimeout(wsReconnectTimer)
        wsReconnectTimer = null
      }
      // 连接成功后启动检测循环
      startDetectionLoop()
    }

    detectionWebSocket.onmessage = (event) => {
      try {
        const result = JSON.parse(event.data)
        const fetchEndTime = performance.now()

        // 释放流控锁
        isProcessingFrame = false

        if (result.success && Array.isArray(result.detections)) {
          const renderStart = performance.now()

          // 更新检测帧尺寸
          if (result.image_size) {
            detectionFrameSize.value = {
              width: result.image_size.width,
              height: result.image_size.height
            }
          } else {
            // 回退到视频尺寸
            detectionFrameSize.value = {
              width: videoSize.value.width,
              height: videoSize.value.height
            }
          }

          detections.value = result.detections
          const renderEnd = performance.now()

          // 更新性能统计
          const endTime = performance.now()
          detectionStats.value.inferenceTime = Math.round((result.inference_time || 0) * 1000)
          detectionStats.value.networkTime = Math.round(
            fetchEndTime - (detectionStats.value.lastUpdateTime || fetchEndTime)
          )
          detectionStats.value.renderTime = Math.round(renderEnd - renderStart)
          detectionStats.value.totalLatency = Math.round(
            endTime - (detectionStats.value.lastUpdateTime || endTime)
          )
          detectionStats.value.processingTime = detectionStats.value.totalLatency

          // FPS计算
          frameCount++
          const now = performance.now()
          if (now - fpsStartTime >= 1000) {
            detectionStats.value.currentFPS = Math.round((frameCount * 1000) / (now - fpsStartTime))
            frameCount = 0
            fpsStartTime = now
          }
        } else if (!result.success) {
          console.error('[WebSocket] 检测失败:', result.error)
        }
      } catch (error) {
        console.error('[WebSocket] 解析结果失败:', error)
        isProcessingFrame = false // 出错也要释放锁
      }
    }

    detectionWebSocket.onerror = (error) => {
      console.error('[WebSocket] 连接错误:', error)
    }

    detectionWebSocket.onclose = () => {
      console.log('[WebSocket] 连接关闭')
      detectionWebSocket = null

      // 如果检测仍然启用，尝试3秒后重连
      if (detectionEnabled.value) {
        console.log('[WebSocket] 3秒后尝试重连...')
        wsReconnectTimer = window.setTimeout(() => {
          connectDetectionWebSocket()
        }, 3000)
      }
    }
  } catch (error) {
    console.error('[WebSocket] 创建连接失败:', error)
  }
}

/**
 * 断开WebSocket连接
 */
const disconnectDetectionWebSocket = (): void => {
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer)
    wsReconnectTimer = null
  }

  if (detectionWebSocket) {
    console.log('[WebSocket] 断开连接')
    detectionWebSocket.close()
    detectionWebSocket = null
  }
}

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
    // 先断开 Pipe 连接
    await disconnectPipe()

    await window.api.pipeServer.stop()
    pipeServerStatus.value = 'stopped'
    console.log('[Pipe Server] 已停止')
  } catch (error) {
    console.error('[Pipe Server] 停止失败:', error)
  }
}

// ==================== Named Pipe 通信相关 ====================
/**
 * 连接到 Named Pipe 服务器
 */
const connectPipe = async (): Promise<boolean> => {
  if (!window.api?.shm) {
    console.error('[Pipe] shm API 不可用')
    return false
  }

  try {
    console.log('[Pipe] 正在连接...')
    const result = await window.api.shm.connect()
    if (result.success) {
      pipeConnected.value = true
      console.log('[Pipe] 连接成功:', result.message)
      return true
    } else {
      console.error('[Pipe] 连接失败:', result.error)
      return false
    }
  } catch (error) {
    console.error('[Pipe] 连接异常:', error)
    return false
  }
}

/**
 * 断开 Named Pipe 连接
 */
const disconnectPipe = async (): Promise<void> => {
  if (!window.api?.shm) return

  try {
    await window.api.shm.disconnect()
    pipeConnected.value = false
    console.log('[Pipe] 已断开连接')
  } catch (error) {
    console.error('[Pipe] 断开连接失败:', error)
  }
}

/**
 * 通过 Named Pipe 发送帧进行检测 (JPEG 模式 + GPU编码)
 */
async function captureAndDetectViaPipe(): Promise<void> {
  const video = videoEl.value
  if (!video || video.paused || video.ended) return

  // 检查 Pipe 连接状态
  if (!pipeConnected.value) return

  // 流控：如果上一帧还在处理，跳过本帧
  if (isProcessingFrame) return

  try {
    isProcessingFrame = true

    const targetWidth = video.videoWidth || VIDEO_CONSTRAINTS.width.ideal
    const targetHeight = video.videoHeight || VIDEO_CONSTRAINTS.height.ideal

    // 复用 Canvas
    if (!captureCanvas || lastCaptureWidth !== targetWidth || lastCaptureHeight !== targetHeight) {
      captureCanvas = document.createElement('canvas')
      captureCanvas.width = targetWidth
      captureCanvas.height = targetHeight
      captureCtx = captureCanvas.getContext('2d', {
        alpha: false
      })
      lastCaptureWidth = targetWidth
      lastCaptureHeight = targetHeight
    }

    if (!captureCtx) {
      isProcessingFrame = false
      return
    }

    videoSize.value = { width: targetWidth, height: targetHeight }

    const captureStart = performance.now()
    captureCtx.drawImage(video, 0, 0, targetWidth, targetHeight)
    const captureEnd = performance.now()

    // 使用 GPU 加速编码 + 下采样优化 (与 WebSocket 模式相同)
    const { quality, maxSize, enableDownsample } = encodeConfig.value
    const encodeStart = performance.now()
    const blob = await smartEncodeCanvasToJpeg(
      captureCanvas,
      quality,
      maxSize,
      enableDownsample
    )
    encodingMethod.value = gpuSupported.value ? 'gpu' : 'cpu'
    const encodeEnd = performance.now()

    const jpegData = new Uint8Array(await blob.arrayBuffer())

    // 通过 IPC 发送到主进程的 Named Pipe 客户端
    detectionStats.value.lastUpdateTime = performance.now()

    const result = await window.api.shm.detect({
      jpegData,
      config: {
        armorConf: detectionConfig.value.armorConf,
        carConf: detectionConfig.value.carConf,
        iouThreshold: detectionConfig.value.iouThreshold,
        maxSize: detectionConfig.value.maxSize
      }
    })

    const fetchEndTime = performance.now()
    isProcessingFrame = false

    if (result.success && result.detections) {
      const renderStart = performance.now()

      // 更新检测帧尺寸
      if (result.image_size) {
        detectionFrameSize.value = {
          width: result.image_size.width,
          height: result.image_size.height
        }
      } else {
        // 回退到视频尺寸
        detectionFrameSize.value = {
          width: videoSize.value.width,
          height: videoSize.value.height
        }
      }

      detections.value = result.detections

      const renderEnd = performance.now()

      // 更新性能统计
      detectionStats.value.inferenceTime = Math.round((result.inference_time || 0) * 1000)
      detectionStats.value.captureTime = Math.round(captureEnd - captureStart)
      detectionStats.value.encodeTime = Math.round(encodeEnd - encodeStart)
      detectionStats.value.networkTime = Math.round(
        (result.clientTotalTime || 0) - (result.inference_time || 0) * 1000
      )
      detectionStats.value.renderTime = Math.round(renderEnd - renderStart)
      detectionStats.value.totalLatency = Math.round(fetchEndTime - captureStart)
      detectionStats.value.processingTime = detectionStats.value.totalLatency

      // FPS 计算
      frameCount++
      const now = performance.now()
      if (now - fpsStartTime >= 1000) {
        detectionStats.value.currentFPS = Math.round((frameCount * 1000) / (now - fpsStartTime))
        frameCount = 0
        fpsStartTime = now
      }
    } else if (!result.success) {
      console.error('[Pipe] 检测失败:', result.error)
    }
  } catch (error) {
    isProcessingFrame = false
    console.warn('[Pipe] 检测请求失败:', error)
  } finally {
    // 无论成功或失败，只要检测开关仍然打开，就继续下一次请求
    if (detectionEnabled.value && commMode.value === 'pipe') {
      // 使用 requestAnimationFrame 调度下一次调用，以避免堆栈溢出
      // 同时也让浏览器有机会渲染 UI
      requestAnimationFrame(captureAndDetectViaPipe)
    }
  }
}

/**
 * 应用性能预设
 */
function applyPreset(preset: PerformancePreset): void {
  const config = PRESETS[preset]
  performancePreset.value = preset

  // 应用编码配置
  encodeConfig.value.quality = config.encode.quality
  encodeConfig.value.maxSize = config.encode.maxSize
  encodeConfig.value.enableDownsample = config.encode.enableDownsample

  // 应用检测配置
  detectionConfig.value.armorConf = config.detect.armorConf
  detectionConfig.value.carConf = config.detect.carConf
  detectionConfig.value.maxSize = config.detect.maxSize

  // 清除配置缓存以应用新配置
  configCache = null

  console.log(`[Dashboard] 切换到预设: ${preset} - ${config.desc}`)
}

/**
 * 切换目标检测功能
 */
async function toggleDetection(): Promise<void> {
  if (detectionEnabled.value) {
    stopDetection()
  } else {
    await startDetection()
  }
}

/**
 * 停止检测
 */
function stopDetection(): void {
  detectionEnabled.value = false

  // 根据通信模式断开连接
  if (commMode.value === 'websocket') {
    disconnectDetectionWebSocket()
  } else {
    disconnectPipe()
  }

  if (detectionFrameId) {
    cancelAnimationFrame(detectionFrameId)
    detectionFrameId = null
  }
  detections.value = []

  // 重置性能统计
  detectionStats.value = {
    processingTime: 0,
    inferenceTime: 0,
    currentFPS: 0,
    totalLatency: 0,
    captureTime: 0,
    encodeTime: 0,
    networkTime: 0,
    renderTime: 0,
    lastUpdateTime: 0
  }
  frameCount = 0
  fpsStartTime = performance.now()

  console.log('[Dashboard] 检测已停止')
}

/**
 * 启动检测服务器和检测循环
 */
async function startDetection(): Promise<void> {
  try {
    detectionServerStatus.value = 'starting'
    const result = await window.api.detection.startServer()

    if (result.success) {
      detectionServerStatus.value = 'running'
      detectionEnabled.value = true

      // 根据通信模式连接并启动循环
      if (commMode.value === 'websocket') {
        // WebSocket 模式: 连接成功后，onopen 回调会启动循环
        connectDetectionWebSocket()
      } else {
        // Named Pipe 模式: 连接成功后，直接启动循环
        const pipeOk = await connectPipe()
        if (pipeOk) {
          startDetectionLoop()
        } else {
          console.warn('[Dashboard] Pipe 连接失败，回退到 WebSocket')
          commMode.value = 'websocket'
          connectDetectionWebSocket()
        }
      }
      
      console.log('[Dashboard] 检测服务启动成功，通信模式:', commMode.value)
    } else {
      detectionServerStatus.value = 'error'
      videoStatus.value = '检测服务启动失败'
      console.error('[Dashboard] 检测服务启动失败:', result)
    }
  } catch (error) {
    console.error('[Dashboard] 启动检测服务失败:', error)
    detectionServerStatus.value = 'error'
    videoStatus.value = `检测服务错误: ${error instanceof Error ? error.message : '未知错误'}`
  }
}

/**
 * 启动检测循环
 */
function startDetectionLoop(): void {
  if (detectionFrameId) {
    cancelAnimationFrame(detectionFrameId)
    detectionFrameId = null
  }

  const loop = (): void => {
    // 根据通信模式选择检测方法
    if (commMode.value === 'pipe' && pipeConnected.value) {
      // Pipe 模式使用 "请求-响应" 循环，由 captureAndDetectViaPipe 自身驱动
      captureAndDetectViaPipe()
    } else {
      // WebSocket 模式仍然可以使用 requestAnimationFrame
      captureAndDetect()
      if (detectionEnabled.value) {
        detectionFrameId = requestAnimationFrame(loop)
      }
    }
  }

  // 启动第一次循环
  loop()
  console.log('[Dashboard] 检测循环已启动，模式:', commMode.value)
}

/**
 * 捕获当前帧并发送到检测服务器
 */
async function captureAndDetect(): Promise<void> {
  const video = videoEl.value
  if (!video || video.paused || video.ended) return

  // 检查WebSocket连接状态
  if (!detectionWebSocket || detectionWebSocket.readyState !== WebSocket.OPEN) {
    return
  }

  // 流控：如果上一帧还在处理，跳过本帧
  if (isProcessingFrame) {
    return
  }

  try {
    // 标记开始处理
    isProcessingFrame = true

    const targetWidth = video.videoWidth || VIDEO_CONSTRAINTS.width.ideal
    const targetHeight = video.videoHeight || VIDEO_CONSTRAINTS.height.ideal

    // 复用 Canvas（避免每帧创建新对象）
    if (!captureCanvas || lastCaptureWidth !== targetWidth || lastCaptureHeight !== targetHeight) {
      captureCanvas = document.createElement('canvas')
      captureCanvas.width = targetWidth
      captureCanvas.height = targetHeight
      captureCtx = captureCanvas.getContext('2d', {
        willReadFrequently: false,
        alpha: false // 不需要透明通道
      })
      lastCaptureWidth = targetWidth
      lastCaptureHeight = targetHeight
    }

    if (!captureCtx) {
      console.warn('[Dashboard] 无法获取 Canvas 2D 上下文')
      isProcessingFrame = false
      return
    }

    // 更新视频尺寸（用于绘制）
    videoSize.value = { width: targetWidth, height: targetHeight }

    const captureStart = performance.now()
    captureCtx.drawImage(video, 0, 0, targetWidth, targetHeight)
    const captureEnd = performance.now()

    // 从配置中获取编码参数
    const { quality, maxSize, enableDownsample } = encodeConfig.value

    // 转换为 JPEG Blob - 使用GPU加速编码 + 下采样优化
    const encodeStart = performance.now()
    const blob = await smartEncodeCanvasToJpeg(
      captureCanvas,
      quality,
      maxSize,
      enableDownsample
    )
    encodingMethod.value = gpuSupported.value ? 'gpu' : 'cpu'
    const encodeEnd = performance.now()

    // 准备配置JSON（缓存避免重复序列化）
    const configObj = {
      armor_conf: detectionConfig.value.armorConf,
      car_conf: detectionConfig.value.carConf,
      iou_threshold: detectionConfig.value.iouThreshold,
      max_size: detectionConfig.value.maxSize,
      roi_expand: detectionConfig.value.roiExpand
    }
    const configStr = JSON.stringify(configObj)

    // 只在配置变化时重新编码
    if (!configCache || configCache.str !== configStr) {
      configCache = {
        str: configStr,
        bytes: new TextEncoder().encode(configStr)
      }
    }

    // 读取JPEG二进制数据
    const jpegArrayBuffer = await blob.arrayBuffer()
    const jpegBytes = new Uint8Array(jpegArrayBuffer)

    // 构建消息：[4字节配置长度][配置JSON][JPEG数据]
    const messageSize = 4 + configCache.bytes.length + jpegBytes.length
    const message = new Uint8Array(messageSize)
    const view = new DataView(message.buffer)

    // 写入配置长度（小端序）
    view.setUint32(0, configCache.bytes.length, true)

    // 写入配置JSON
    message.set(configCache.bytes, 4)

    // 写入JPEG数据
    message.set(jpegBytes, 4 + configCache.bytes.length)

    // 发送二进制消息
    detectionStats.value.lastUpdateTime = performance.now()
    detectionWebSocket.send(message.buffer)

    // 更新统计（捕获和编码）
    detectionStats.value.captureTime = Math.round(captureEnd - captureStart)
    detectionStats.value.encodeTime = Math.round(encodeEnd - encodeStart)
  } catch (error) {
    // 释放流控锁
    isProcessingFrame = false

    // 静默失败，避免日志刷屏
    if (error instanceof Error && !error.message.includes('Failed to fetch')) {
      console.warn('[Dashboard] 检测请求失败:', error)
    }
  }
}
// ==================== 结束 ====================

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
  if (heatTimer) return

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

// ==================== 计算属性 ====================
/**
 * 根据机器人名称判断所属队伍
 */
const selectedTeam = computed<TeamType>(() => {
  const name = selectedRobot.value
  if (name.includes('红')) return 'red'
  if (name.includes('蓝')) return 'blue'
  return null
})

const cameraStatusClass = computed(() => {
  const status = cameraStatus.value
  if (status.includes('WebRTC') || status.includes('播放中')) return 'status-active'
  if (status.includes('未连接')) return 'status-idle'
  if (status.includes('错误') || status.includes('失败')) return 'status-error'
  return 'status-warning'
})

const detectionStatusText = computed(() => {
  // 根据通信模式选择正确的服务器状态
  const serverStatus = commMode.value === 'pipe' ? pipeServerStatus.value : detectionServerStatus.value
  
  if (serverStatus === 'stopped') return '服务未启动'
  if (serverStatus === 'starting') return '服务启动中...'
  if (serverStatus === 'error') return '服务异常'
  if (detectionEnabled.value) return `运行中 (检测${detections.value.length}个)`
  return '服务已启动'
})

const detectionStatusClass = computed(() => {
  // 根据通信模式选择正确的服务器状态
  const serverStatus = commMode.value === 'pipe' ? pipeServerStatus.value : detectionServerStatus.value
  
  if (serverStatus === 'stopped') return 'status-idle'
  if (serverStatus === 'starting') return 'status-loading'
  if (serverStatus === 'error') return 'status-error'
  if (detectionEnabled.value) return 'status-active'
  return 'status-warning'
})

// 延迟颜色类
const latencyClass = computed(() => {
  const latency = detectionStats.value.totalLatency
  if (latency < 100) return 'text-success' // 绿色：优秀
  if (latency < 200) return 'text-info' // 蓝色：良好
  if (latency < 300) return 'text-warning' // 黄色：一般
  return 'text-danger' // 红色：较差
})

// 通信连接状态（用于 UI 显示）
const commConnected = computed(() => {
  if (commMode.value === 'pipe') {
    return pipeConnected.value
  }
  return detectionWebSocket !== null && detectionWebSocket.readyState === WebSocket.OPEN
})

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
 * 清理 WebRTC 资源和视频流
 */
function cleanup(): void {
  // 销毁 Peer 连接
  if (peer1) {
    peer1.destroy()
    peer1 = null
  }
  if (peer2) {
    peer2.destroy()
    peer2 = null
  }

  // 停止所有媒体轨道
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      track.stop()
      console.log(`[Dashboard] 停止媒体轨道: ${track.kind}`)
    })
    localStream = null
  }

  // 清空视频元素
  if (videoEl.value) {
    const video = videoEl.value
    video.srcObject = null
    video.src = ''
  }

  console.log('[Dashboard] WebRTC 资源已清理')
}

/**
 * 启动视频文件播放
 */
async function startVideoFile(): Promise<void> {
  if (!videoEl.value) {
    throw new Error('Video 元素未找到')
  }

  // 清理旧的 WebRTC 连接
  if (peer1) peer1.destroy()
  if (peer2) peer2.destroy()
  peer1 = null
  peer2 = null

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
 * 连接视频源（摄像头或文件）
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
}

/**
 * 连接摄像头（WebRTC 模式）
 */
async function connectCamera(): Promise<void> {
  cleanup()
  videoStatus.value = '请授权摄像头访问...'

  // 等待下一帧渲染，确保 UI 更新
  await new Promise((resolve) => requestAnimationFrame(resolve))

  console.log('[Dashboard] 请求摄像头权限...')
  localStream = await getMediaStream()
  console.log('[Dashboard] 摄像头流获取成功, tracks:', localStream.getTracks().length)

  videoStatus.value = '建立 WebRTC 连接...'

  // 创建本地 Peer 连接（回环模式）
  peer1 = new SimplePeer({
    initiator: true,
    stream: localStream,
    config: ICE_CONFIG,
    trickle: false
  })

  peer2 = new SimplePeer({
    config: ICE_CONFIG,
    trickle: false
  })

  // 信号交换
  peer1.on('signal', (data: SimplePeer.SignalData) => {
    console.log('[Dashboard] Peer1 -> Peer2 信号')
    peer2!.signal(data)
  })

  peer2.on('signal', (data: SimplePeer.SignalData) => {
    console.log('[Dashboard] Peer2 -> Peer1 信号')
    peer1!.signal(data)
  })

  // 接收远程流
  peer2.on('stream', (remoteStream: MediaStream) => {
    console.log('[Dashboard] Peer2 接收到流, tracks:', remoteStream.getTracks().length)
    if (videoEl.value) {
      videoEl.value.srcObject = remoteStream
      videoStatus.value = ''
      cameraStatus.value = '摄像头 WebRTC'
      wasConnected.value = true
    }
  })

  // 错误处理
  peer1.on('error', (err: Error) => {
    console.error('[Dashboard] Peer1 错误:', err)
    videoStatus.value = `Peer1 错误: ${err.message}`
  })

  peer2.on('error', (err: Error) => {
    console.error('[Dashboard] Peer2 错误:', err)
    videoStatus.value = `Peer2 错误: ${err.message}`
  })
}

// ==================== 键盘事件 ====================
/**
 * 处理全局快捷键
 */
function handleKeyDown(event: KeyboardEvent): void {
  const key = event.key.toLowerCase()

  switch (key) {
    case 'p':
      isSettingsVisible.value = !isSettingsVisible.value
      break
    case 'd':
      toggleDetection()
      break
    case 'c':
      connect()
      break
    case 'e':
      isCrosshairSettingsVisible.value = !isCrosshairSettingsVisible.value
      break
    case '1':
      window.api?.setMatchStatus?.('waiting')
      break
    case '2':
      window.api?.setMatchStatus?.('technical_pause')
      break
    case '3':
      window.api?.setMatchStatus?.('paused')
      break
    case '4':
      window.api?.setMatchStatus?.('running')
      break
    case 'q':
    case 'Q':
      // 红队得分 +1
      statusBarMethods.updateScore('red', 1)
      break
    case 'a':
    case 'A':
      // 红队得分 -1
      statusBarMethods.updateScore('red', -1)
      break
    case 'w':
    case 'W':
      // 蓝队得分 +1
      statusBarMethods.updateScore('blue', 1)
      break
    case 's':
    case 'S':
      // 蓝队得分 -1
      statusBarMethods.updateScore('blue', -1)
      break
    case 'r':
    case 'R':
      // 重置比分
      statusBarMethods.resetScore()
      break
  }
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
const cameraOptions = computed<SelectOption[]>(() => {
  return cameraDevices.value.map((device) => ({
    label: device.label || `摄像头 ${device.deviceId.slice(0, 8)}`,
    value: device.deviceId
  }))
})

const robotOptions = computed<SelectOption[]>(() => {
  return robotTypes.value.map((robot) => ({
    label: robot,
    value: robot
  }))
})

// ==================== 生命周期钩子 ====================
onMounted(async () => {
  console.log('[Dashboard] 组件已挂载')

  // 检查GPU编码支持
  gpuSupported.value = isWebCodecsSupported()
  console.log('[Dashboard] GPU编码支持:', gpuSupported.value)

  // 根据GPU支持情况设置默认编码方式
  encodingMethod.value = gpuSupported.value ? 'gpu' : 'cpu'
  console.log('[Dashboard] 默认编码方式:', encodingMethod.value)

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
  } catch (error) {
    console.warn('[Dashboard] 获取服务器状态失败:', error)
  }

  // 注册全局快捷键
  window.addEventListener('keydown', handleKeyDown)

  // 加载摄像头设备列表
  await loadCameraDevices()

  // 加载机器人类型配置
  try {
    if (window.api?.getRobotTypes) {
      robotTypes.value = await window.api.getRobotTypes()
      if (robotTypes.value.length > 0) {
        selectedRobot.value = robotTypes.value[0]
        console.log('[Dashboard] 默认选择机器人:', selectedRobot.value)
      }
    }
  } catch (error) {
    console.warn('[Dashboard] 无法加载机器人类型:', error)
  }
})

onUnmounted(() => {
  console.log('[Dashboard] 组件卸载中...')

  // 移除事件监听
  window.removeEventListener('keydown', handleKeyDown)

  // 清理资源
  cleanup()
  stopHeatSimulation()
  stopDetection()
})

onActivated(() => {
  console.log('[Dashboard] 组件激活')

  // 启动热量模拟
  startHeatSimulation()

  // 自动重连（如果之前已连接）
  if (wasConnected.value) {
    console.log('[Dashboard] 自动重连视频源...')
    connect()
  }
})

onDeactivated(() => {
  console.log('[Dashboard] 组件失活')

  // 清理资源（保留 wasConnected 状态）
  cleanup()
  stopHeatSimulation()
})
</script>

<template>
  <div class="dashboard-root">
    <main class="video-stream-area">
      <video ref="videoEl" class="video-stream" autoplay playsinline muted></video>

      <!-- 目标检测覆盖层 -->
      <DetectionOverlay
        :detections="detections"
        :video-width="detectionFrameSize.width || videoSize.width"
        :video-height="detectionFrameSize.height || videoSize.height"
        :enabled="detectionEnabled"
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
        按 P 键打开设置 | 按 C 键连接 | 按 D 键切换检测 | 按 W 键蓝队+1 | 按 Q 键红队+1 | 按 A
        键红队-1 | 按 S 键蓝队-1 | 按 R 键重置比分 | 按 1-4 切换比赛状态
      </div>
    </main>

    <HudPanel
      title="模块状态"
      :team="selectedTeam"
      :initial-style="{ bottom: '26px', left: '28px', width: '320px' }"
    >
      <div class="small-body">
        <div class="status-row">
          <span>相机:</span>
          <span class="value status-badge" :class="cameraStatusClass">{{ cameraStatus }}</span>
        </div>
        <div class="status-row">
          <span>检测:</span>
          <span class="value status-badge status-badge-with-dot" :class="detectionStatusClass">
            {{ detectionStatusText }}
          </span>
        </div>
        <div class="status-row">
          <span>通信:</span> <span class="value status-badge status-active">良好</span>
        </div>
        <div class="status-row"><span>电源:</span> <span class="value">84%</span></div>

        <!-- 性能统计（仅在检测运行时显示） -->
        <template v-if="detectionEnabled && detectionStats.currentFPS > 0">
          <div class="status-divider"></div>
          <div class="status-row">
            <span>处理FPS:</span>
            <span class="value text-success">{{ detectionStats.currentFPS }}</span>
          </div>
          <div class="status-row">
            <span>总延迟:</span>
            <span class="value" :class="latencyClass">{{ detectionStats.totalLatency }}ms</span>
          </div>
          <div class="status-divider"></div>
          <div class="status-row status-detail">
            <span>├ 帧捕获:</span>
            <span class="value">{{ detectionStats.captureTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span>├ JPEG编码:</span>
            <span class="value">{{ detectionStats.encodeTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span>├ 编码方式:</span>
            <span
              class="value"
              :class="encodingMethod === 'gpu' ? 'text-success' : 'text-warning'"
            >
              {{
                encodingMethod === 'gpu'
                  ? 'GPU加速'
                  : 'CPU编码'
              }}
              {{ commMode === 'pipe' ? ' (Pipe)' : '' }}
            </span>
          </div>
          <div class="status-row status-detail">
            <span>├ 通信模式:</span>
            <span class="value" :class="commMode === 'pipe' ? 'text-success' : 'text-info'">
              {{ commMode === 'pipe' ? 'Named Pipe' : 'WebSocket' }}
            </span>
          </div>
          <div class="status-row status-detail">
            <span>├ 网络传输:</span>
            <span class="value">{{ detectionStats.networkTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span>├ AI推理:</span>
            <span class="value text-info">{{ detectionStats.inferenceTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span>└ 结果渲染:</span>
            <span class="value">{{ detectionStats.renderTime }}ms</span>
          </div>
        </template>
      </div>
    </HudPanel>

    <HudPanel
      title="队伍血量"
      :team="selectedTeam"
      :initial-style="{ bottom: '26px', right: '28px', width: '320px' }"
    >
      <div class="small-body">
        <div class="hp-row">
          <span class="hp-label">红队A:</span><span class="hp-value">88%</span>
        </div>
        <div class="hp-row">
          <span class="hp-label">红队B:</span><span class="hp-value">76%</span>
        </div>
      </div>
    </HudPanel>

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
          <div class="tabs-content">
            <!-- 视频源标签页 -->
            <div v-show="activeTab === 'video'" class="tab-panel">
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
                    <polygon points="23 7 16 12 23 17 23 7"></polygon>
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
                  </svg>
                  输入源选择
                </h4>
                <div class="video-source-selector">
                  <label class="source-card" :class="{ selected: videoSource === 'camera' }">
                    <input type="radio" v-model="videoSource" value="camera" />
                    <div class="card-icon">
                      <svg
                        width="32"
                        height="32"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      >
                        <path
                          d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
                        ></path>
                        <circle cx="12" cy="13" r="4"></circle>
                      </svg>
                    </div>
                    <div class="card-content">
                      <div class="card-title">本地摄像头</div>
                      <div class="card-desc">使用USB摄像头或内置摄像头</div>
                    </div>
                  </label>
                  <label class="source-card" :class="{ selected: videoSource === 'file' }">
                    <input type="radio" v-model="videoSource" value="file" />
                    <div class="card-icon">
                      <svg
                        width="32"
                        height="32"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      >
                        <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
                        <polyline points="13 2 13 9 20 9"></polyline>
                        <polygon points="10 12 16 12 13 17 10 12"></polygon>
                      </svg>
                    </div>
                    <div class="card-content">
                      <div class="card-title">视频文件</div>
                      <div class="card-desc">从本地文件播放视频</div>
                    </div>
                  </label>
                </div>
              </div>

              <!-- 摄像头设备选择 -->
              <div v-if="videoSource === 'camera'" class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
                    <polyline points="16 3 12 7 8 3"></polyline>
                  </svg>
                  摄像头设备
                </h4>
                <CustomSelect
                  v-model="selectedCameraId"
                  :options="cameraOptions"
                  placeholder="选择摄像头设备..."
                />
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
                  已检测到 {{ cameraDevices.length }} 个摄像头设备
                </div>
              </div>

              <!-- 视频文件路径 -->
              <div v-if="videoSource === 'file'" class="panel-section">
                <h4 class="section-title">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path
                      d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"
                    ></path>
                  </svg>
                  文件路径
                </h4>
                <div class="path-input-group">
                  <input
                    v-model="videoFilePath"
                    type="text"
                    placeholder="例: e:\\video.mp4"
                    class="path-input"
                  />
                  <button class="browse-btn" @click="handleBrowseVideoFile">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"
                      ></path>
                    </svg>
                    浏览
                  </button>
                </div>
              </div>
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
                  网络连接
                </h4>
                <div class="form-item">
                  <label for="ip">IP 地址</label>
                  <input id="ip" v-model="ipAddress" type="text" placeholder="例: 192.168.1.10" />
                </div>
                <div class="form-item">
                  <label for="serial">图传串口</label>
                  <input id="serial" v-model="serialPort" type="text" placeholder="例: COM3" />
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
                  确保设备在同一局域网内
                </div>
              </div>
            </div>

            <!-- 机器人标签页 -->
            <div v-show="activeTab === 'robot'" class="tab-panel">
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
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  机器人型号
                </h4>
                <CustomSelect
                  v-model="selectedRobot"
                  :options="robotOptions"
                  placeholder="选择机器人类型..."
                />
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
                  选择的机器人类型将影响UI配色方案
                </div>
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
                  通信模式
                </h4>

                <div class="comm-mode-selector">
                  <label class="comm-mode-card" :class="{ selected: commMode === 'websocket' }">
                    <input type="radio" v-model="commMode" value="websocket" />
                    <div class="mode-icon">
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      >
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="2" y1="12" x2="22" y2="12"></line>
                        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10"></path>
                      </svg>
                    </div>
                    <div class="mode-content">
                      <div class="mode-title">WebSocket</div>
                      <div class="mode-desc">标准网络通信，兼容性好</div>
                    </div>
                  </label>
                  <label class="comm-mode-card" :class="{ selected: commMode === 'pipe' }">
                    <input type="radio" v-model="commMode" value="pipe" />
                    <div class="mode-icon">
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
                    <div class="mode-content">
                      <div class="mode-title">Named Pipe</div>
                      <div class="mode-desc">低延迟本地通信，需启动 pipe_server.py</div>
                    </div>
                  </label>
                </div>
                <div class="comm-status">
                  <span class="status-label">当前状态:</span>
                  <span class="status-badge" :class="commConnected ? 'connected' : 'disconnected'">
                    {{ commConnected ? '已连接' : '未连接' }}
                  </span>
                </div>

                <!-- Pipe 服务器控制 (仅在选择 Pipe 模式时显示) -->
                <div v-if="commMode === 'pipe'" class="pipe-server-control">
                  <div class="server-status-row">
                    <span class="status-label">Pipe 服务器:</span>
                    <span
                      class="status-badge"
                      :class="{
                        running: pipeServerStatus === 'running',
                        starting: pipeServerStatus === 'starting',
                        stopped: pipeServerStatus === 'stopped',
                        error: pipeServerStatus === 'error'
                      }"
                    >
                      {{
                        pipeServerStatus === 'running'
                          ? '运行中'
                          : pipeServerStatus === 'starting'
                            ? '启动中...'
                            : pipeServerStatus === 'error'
                              ? '错误'
                              : '已停止'
                      }}
                    </span>
                  </div>
                  <div class="server-control-buttons">
                    <button
                      class="server-btn start"
                      :disabled="pipeServerStatus === 'running' || pipeServerStatus === 'starting'"
                      @click="startPipeServer"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        stroke="none"
                      >
                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                      </svg>
                      启动服务器
                    </button>
                    <button
                      class="server-btn stop"
                      :disabled="pipeServerStatus !== 'running'"
                      @click="stopPipeServer"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        stroke="none"
                      >
                        <rect x="6" y="6" width="12" height="12"></rect>
                      </svg>
                      停止服务器
                    </button>
                  </div>
                </div>

                <div class="slider-hint">
                  Named Pipe 模式需要先启动 Python 服务器: python shared_memory/pipe_server.py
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
                    v-for="(config, key) in PRESETS"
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
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                    <circle cx="8.5" cy="8.5" r="1.5"></circle>
                    <polyline points="21 15 16 10 5 21"></polyline>
                  </svg>
                  图像编码配置
                </h4>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">JPEG质量</span>
                    <span class="label-value">{{ (encodeConfig.quality * 100).toFixed(0) }}%</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="encodeConfig.quality"
                    min="0.3"
                    max="0.9"
                    step="0.1"
                    class="slider"
                  />
                  <div class="slider-hint">降低质量可减少编码时间和网络传输</div>
                </div>

                <div class="slider-group">
                  <label class="slider-label">
                    <span class="label-text">编码分辨率</span>
                    <span class="label-value">{{ encodeConfig.maxSize }}px</span>
                  </label>
                  <input
                    type="range"
                    v-model.number="encodeConfig.maxSize"
                    min="480"
                    max="1280"
                    step="160"
                    class="slider"
                  />
                  <div class="slider-hint">编码前下采样尺寸，降低可大幅提升性能</div>
                </div>

                <div class="toggle-option">
                  <label class="toggle-label">
                    <input
                      type="checkbox"
                      v-model="encodeConfig.enableDownsample"
                      class="toggle-input"
                    />
                    <span class="toggle-switch"></span>
                    <span class="toggle-text">启用下采样</span>
                  </label>
                  <div class="slider-hint">关闭后使用原始分辨率编码</div>
                </div>

                <div class="encode-status">
                  <span class="status-label">编码方式:</span>
                  <span
                    class="status-badge"
                    :class="encodingMethod"
                  >
                    {{
                      encodingMethod === 'gpu'
                        ? 'GPU加速'
                        : 'CPU'
                    }}
                    {{ commMode === 'pipe' ? ' (Pipe)' : '' }}
                  </span>
                </div>
              </div>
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
              <button class="modal-button-secondary" @click="isSettingsVisible = false">
                取消
              </button>
              <button
                class="modal-button-primary"
                @click="
                  connect();
                  isSettingsVisible = false
                "
              >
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
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.dashboard-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #000;
}
.video-stream-area {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1;
  background: #000;
}

.video-stream {
  width: 100%;
  height: 100%;
  object-fit: cover;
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
  font-size: 13px;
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
  font-family: 'Consolas', 'Monaco', monospace;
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

.hp-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
}
.hp-label {
  color: rgba(255, 255, 255, 0.7);
}
.hp-value {
  color: #ff6b81;
  font-weight: 700;
}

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
  transition: all 0.2s;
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
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 24px;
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

/* 视频源卡片选择器 */
.video-source-selector {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.source-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.source-card input[type='radio'] {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.source-card:hover {
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(59, 130, 246, 0.1);
  transform: translateY(-2px);
}

.source-card.selected {
  border-color: rgba(59, 130, 246, 0.6);
  background: rgba(59, 130, 246, 0.15);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.1),
    0 0 20px rgba(59, 130, 246, 0.15);
}

.source-card.selected::before {
  content: '✓';
  position: absolute;
  top: 10px;
  right: 10px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #3b82f6;
  color: white;
  border-radius: 50%;
  font-size: 13px;
  font-weight: bold;
}

.card-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 12px;
  transition: all 0.25s;
}

.source-card:hover .card-icon {
  background: rgba(59, 130, 246, 0.15);
}

.source-card.selected .card-icon {
  background: rgba(59, 130, 246, 0.25);
}

.card-icon svg {
  opacity: 0.6;
  transition: all 0.25s;
}

.source-card:hover .card-icon svg,
.source-card.selected .card-icon svg {
  opacity: 1;
  stroke: #3b82f6;
}

.card-content {
  text-align: center;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 4px;
}

.card-desc {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
  line-height: 1.4;
}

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
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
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
  transition: all 0.25s;
}

.action-card:hover .action-icon {
  background: rgba(59, 130, 246, 0.15);
}

.action-icon svg {
  opacity: 0.6;
  transition: all 0.25s;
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
  transition: all 0.25s;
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

.modal-button-primary,
.modal-button-secondary {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-button-primary svg {
  width: 16px;
  height: 16px;
}

/* 路径输入组 */
.path-input {
  flex: 1;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #fff;
  border-radius: 8px;
  font-size: 13px;
  transition: all 0.2s;
}

.path-input:focus {
  outline: none;
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(0, 0, 0, 0.35);
}

.path-input-group .browse-btn {
  display: flex;
  align-items: center;
  gap: 6px;
}

.modal-wide {
  width: 900px !important;
  max-width: 95vw;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  transition: all 0.2s;
}

.form-item input:focus {
  outline: none;
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(0, 0, 0, 0.35);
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

/* 路径输入框组样式 */
.path-input-group {
  display: flex;
  gap: 8px;
  align-items: stretch;
}

.path-input-group input {
  flex: 1;
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.04);
  color: #fff;
  border-radius: 6px;
}

.browse-btn {
  padding: 8px 16px;
  border-radius: 6px;
  border: none;
  background-color: #3b82f6;
  color: white;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.browse-btn:hover {
  background-color: #2563eb;
}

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
  transition: all 0.2s;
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
  transition: all 0.2s;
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
  transition: all 0.2s;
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

.browse-btn:active {
  transform: scale(0.98);
}

/* 通信模式选择器 */
.comm-mode-selector {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.comm-mode-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.comm-mode-card input[type='radio'] {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.comm-mode-card:hover {
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(59, 130, 246, 0.08);
}

.comm-mode-card.selected {
  border-color: rgba(102, 187, 106, 0.6);
  background: rgba(102, 187, 106, 0.12);
  box-shadow: 0 0 16px rgba(102, 187, 106, 0.15);
}

.comm-mode-card.selected::before {
  content: '✓';
  position: absolute;
  top: 8px;
  right: 8px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #66bb6a;
  color: white;
  border-radius: 50%;
  font-size: 11px;
  font-weight: bold;
}

.mode-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 8px;
  transition: all 0.25s;
}

.comm-mode-card:hover .mode-icon {
  background: rgba(59, 130, 246, 0.15);
}

.comm-mode-card.selected .mode-icon {
  background: rgba(102, 187, 106, 0.2);
}

.mode-icon svg {
  opacity: 0.6;
  transition: all 0.25s;
}

.comm-mode-card:hover .mode-icon svg {
  opacity: 1;
  stroke: #3b82f6;
}

.comm-mode-card.selected .mode-icon svg {
  opacity: 1;
  stroke: #66bb6a;
}

.mode-content {
  flex: 1;
  min-width: 0;
}

.mode-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 2px;
}

.comm-mode-card.selected .mode-title {
  color: #66bb6a;
}

.mode-desc {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  line-height: 1.3;
}

/* 通信状态显示 */
.comm-status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 6px;
}

.comm-status .status-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
}

.comm-status .status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 4px;
}

.comm-status .status-badge.connected {
  background: rgba(102, 187, 106, 0.2);
  color: #66bb6a;
}

.comm-status .status-badge.disconnected {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

/* Pipe 服务器控制 */
.pipe-server-control {
  margin-top: 12px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
}

.server-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.server-status-row .status-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.server-status-row .status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 4px;
}

.server-status-row .status-badge.running {
  background: rgba(102, 187, 106, 0.2);
  color: #66bb6a;
}

.server-status-row .status-badge.starting {
  background: rgba(251, 191, 36, 0.2);
  color: #fbbf24;
  animation: pulse 1.5s infinite;
}

.server-status-row .status-badge.stopped {
  background: rgba(156, 163, 175, 0.2);
  color: #9ca3af;
}

.server-status-row .status-badge.error {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
  }
}

.server-control-buttons {
  display: flex;
  gap: 8px;
}

.server-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.server-btn.start {
  background: rgba(102, 187, 106, 0.15);
  color: #66bb6a;
  border: 1px solid rgba(102, 187, 106, 0.3);
}

.server-btn.start:hover:not(:disabled) {
  background: rgba(102, 187, 106, 0.25);
  border-color: rgba(102, 187, 106, 0.5);
}

.server-btn.stop {
  background: rgba(239, 68, 68, 0.15);
  color: #ef4444;
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.server-btn.stop:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.25);
  border-color: rgba(239, 68, 68, 0.5);
}

.server-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
