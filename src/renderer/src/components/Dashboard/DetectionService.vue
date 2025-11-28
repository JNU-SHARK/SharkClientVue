<template>
  <div class="detection-service">
    <!-- 检测服务状态显示 -->
    <div class="detection-status-panel">
      <div class="status-header">
        <svg
          class="status-icon"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <circle cx="12" cy="12" r="3"></circle>
          <path
            d="M12 2v4m0 12v4m-8-10H0m24 0h-4m-2.93-6.07 2.83-2.83m-14.14 0 2.83 2.83m0 11.31-2.83 2.83m14.14 0-2.83-2.83"
          ></path>
        </svg>
        <span class="status-title">目标检测服务</span>
      </div>

      <div class="status-content">
        <!-- 服务状态 -->
        <div class="status-row">
          <span class="label">服务状态:</span>
          <span class="value status-badge" :class="serverStatusClass">
            {{ serverStatusText }}
          </span>
        </div>

        <!-- 通信模式 -->
        <div class="status-row">
          <span class="label">通信模式:</span>
          <span class="value" :class="communicationModeClass">
            {{ communicationModeText }}
          </span>
        </div>

        <!-- 通信连接状态 -->
        <div class="status-row">
          <span class="label">通信状态:</span>
          <span
            class="value status-badge"
            :class="isCommunicationConnected ? 'status-active' : 'status-inactive'"
          >
            {{ isCommunicationConnected ? '已连接' : '未连接' }}
          </span>
        </div>

        <!-- 检测结果数量 -->
        <div class="status-row">
          <span class="label">检测目标:</span>
          <span class="value" :class="{ 'text-success': detectionResults.length > 0 }">
            {{ detectionResults.length }} 个
          </span>
        </div>

        <!-- 性能统计（仅在检测运行时显示） -->
        <template v-if="detectionEnabled && detectionStats.currentFPS > 0">
          <div class="status-divider"></div>
          <div class="status-row">
            <span class="label">处理 FPS:</span>
            <span class="value text-success">{{ detectionStats.currentFPS }}</span>
          </div>
          <div class="status-row">
            <span class="label">总延迟:</span>
            <span class="value" :class="latencyClass">{{ detectionStats.totalLatency }}ms</span>
          </div>
          <div class="status-divider"></div>
          <div class="status-row status-detail">
            <span class="label">├ 帧捕获:</span>
            <span class="value">{{ detectionStats.captureTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span class="label">├ JPEG编码:</span>
            <span class="value">{{ detectionStats.encodeTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span class="label">├ 编码方式:</span>
            <span class="value" :class="encodingMethod === 'gpu' ? 'text-success' : 'text-warning'">
              {{ encodingMethod === 'gpu' ? 'GPU加速' : 'CPU编码' }}
            </span>
          </div>
          <div class="status-row status-detail">
            <span class="label">├ 网络传输:</span>
            <span class="value">{{ detectionStats.networkTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span class="label">├ AI推理:</span>
            <span class="value text-info">{{ detectionStats.inferenceTime }}ms</span>
          </div>
          <div class="status-row status-detail">
            <span class="label">└ 结果渲染:</span>
            <span class="value">{{ detectionStats.renderTime }}ms</span>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { smartEncodeCanvasToJpeg, isWebCodecsSupported } from '../../store/gpu-encoder'

// 导入类型和常量
import type {
  VideoSource,
  DetectionServerStatus,
  CommMode,
  PipeServerStatus,
  DetectionStats,
  DetectionConfig,
  EncodeConfig
} from '../../../../components/Dashboard/types'
import type { Detection } from '../DetectionOverlay.vue'
import {
  DETECTION_WS_URL,
  VIDEO_CONSTRAINTS,
  DEFAULT_DETECTION_STATS,
  WEBSOCKET_RECONNECT_DELAY
} from '../../../../components/Dashboard/constants'

// ==================== Props 定义 ====================
interface Props {
  /** 视频源信息 */
  videoSource?: VideoSource
  /** 视频元素引用 */
  videoElement?: HTMLVideoElement | null
  /** 检测配置 */
  detectionConfig: DetectionConfig
  /** 编码配置 */
  encodeConfig: EncodeConfig
  /** 当前通信模式 */
  communicationMode?: CommMode
  /** 是否启用检测 */
  enabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  videoSource: 'camera',
  videoElement: null,
  communicationMode: 'websocket',
  enabled: false
})

// ==================== Emits 定义 ====================
const emit = defineEmits<{
  /** 检测结果更新事件 */
  (
    e: 'detection-update',
    detections: Detection[],
    frameSize: { width: number; height: number }
  ): void
  /** 通信状态变化事件 */
  (e: 'communication-status-change', connected: boolean): void
  /** 服务器状态变化事件 */
  (e: 'server-status-change', status: DetectionServerStatus): void
  /** 检测统计更新事件 */
  (e: 'stats-update', stats: DetectionStats): void
}>()

// ==================== Pinia Store 集成 ====================
import { useDashboardStore } from '../../store/modules/dashboard'
const store = useDashboardStore()

// 同步状态到 store 的辅助函数
function syncToStore(): void {
  store.updateDetections(detectionResults.value, detectionFrameSize.value)
  store.updateDetectionStats(detectionStats.value)
}

// ==================== 内部状态 ====================
// 通信状态
const isCommunicationConnected = ref(false)
const currentCommunicationMode = ref<CommMode>(props.communicationMode)
const pipeConnected = ref(false)
const pipeServerStatus = ref<PipeServerStatus>('stopped')

// 检测状态
const detectionEnabled = ref(props.enabled)
const detectionResults = ref<Detection[]>([])
const detectionServerStatus = ref<DetectionServerStatus>('stopped')

// 视频尺寸
const videoSize = ref({ width: 0, height: 0 })
const detectionFrameSize = ref({ width: 0, height: 0 })

// 性能统计
const detectionStats = ref<DetectionStats>({ ...DEFAULT_DETECTION_STATS })
const encodingMethod = ref<'gpu' | 'cpu'>('cpu')
const gpuSupported = ref(false)

// WebSocket 相关
let detectionWebSocket: WebSocket | null = null
let wsReconnectTimer: number | null = null

// 检测循环控制
let detectionFrameId: number | null = null
let isProcessingFrame = false // 流控标志：防止消息堆积

// 复用对象 - 减少 GC 压力和内存分配
let captureCanvas: HTMLCanvasElement | null = null
let captureCtx: CanvasRenderingContext2D | null = null
let lastCaptureWidth = 0
let lastCaptureHeight = 0
let configCache: { str: string; bytes: Uint8Array } | null = null

// FPS 计算
let frameCount = 0
let fpsStartTime = performance.now()

// ==================== 计算属性 ====================
/** 服务状态样式类 */
const serverStatusClass = computed(() => ({
  'status-active': detectionServerStatus.value === 'running',
  'status-starting': detectionServerStatus.value === 'starting',
  'status-inactive': detectionServerStatus.value === 'stopped',
  'status-error': detectionServerStatus.value === 'error'
}))

/** 服务状态文本 */
const serverStatusText = computed(() => {
  const statusMap: Record<DetectionServerStatus, string> = {
    stopped: '未启动',
    starting: '启动中...',
    running: '运行中',
    error: '错误'
  }
  return statusMap[detectionServerStatus.value]
})

/** 通信模式样式类 */
const communicationModeClass = computed(() => ({
  'text-success': currentCommunicationMode.value === 'pipe',
  'text-info': currentCommunicationMode.value === 'websocket'
}))

/** 通信模式文本 */
const communicationModeText = computed(() =>
  currentCommunicationMode.value === 'pipe' ? 'Named Pipe' : 'WebSocket'
)

/** 延迟样式类 */
const latencyClass = computed(() => {
  const latency = detectionStats.value.totalLatency
  if (latency < 20) return 'text-success'
  if (latency < 50) return 'text-warning'
  return 'text-error'
})

// ==================== 监听器 ====================
// 监听 props.enabled 变化
watch(
  () => props.enabled,
  (newEnabled) => {
    detectionEnabled.value = newEnabled
    if (newEnabled) {
      startDetection()
    } else {
      stopDetection()
    }
  }
)

// 监听 props.communicationMode 变化
watch(
  () => props.communicationMode,
  (newMode) => {
    if (newMode !== currentCommunicationMode.value) {
      // 如果正在运行，需要切换通信方式
      if (detectionEnabled.value) {
        stopDetection()
        currentCommunicationMode.value = newMode
        startDetection()
      } else {
        currentCommunicationMode.value = newMode
      }
    }
  }
)

// ==================== 通信初始化 ====================
/**
 * 初始化通信连接
 */
async function initCommunication(): Promise<boolean> {
  if (currentCommunicationMode.value === 'websocket') {
    return initWebSocketCommunication()
  } else {
    return await initPipeCommunication()
  }
}

/**
 * 初始化 WebSocket 通信
 */
function initWebSocketCommunication(): boolean {
  if (detectionWebSocket?.readyState === WebSocket.OPEN) {
    console.log('[DetectionService] WebSocket 已连接，无需重新连接')
    return true
  }

  console.log('[DetectionService] 开始连接 WebSocket 检测服务...')

  try {
    detectionWebSocket = new WebSocket(DETECTION_WS_URL)
    detectionWebSocket.binaryType = 'arraybuffer'

    detectionWebSocket.onopen = () => {
      console.log('[DetectionService] WebSocket 连接成功')
      isCommunicationConnected.value = true
      emit('communication-status-change', true)

      if (wsReconnectTimer) {
        clearTimeout(wsReconnectTimer)
        wsReconnectTimer = null
      }
      // 连接成功后启动检测循环
      startDetectionLoop()
    }

    detectionWebSocket.onmessage = (event) => {
      handleWebSocketMessage(event)
    }

    detectionWebSocket.onerror = (error) => {
      console.error('[DetectionService] WebSocket 连接错误:', error)
    }

    detectionWebSocket.onclose = () => {
      console.log('[DetectionService] WebSocket 连接关闭')
      detectionWebSocket = null
      isCommunicationConnected.value = false
      emit('communication-status-change', false)

      // 如果检测仍然启用，尝试重连
      if (detectionEnabled.value) {
        console.log(`[DetectionService] ${WEBSOCKET_RECONNECT_DELAY / 1000}秒后尝试重连...`)
        wsReconnectTimer = window.setTimeout(() => {
          initWebSocketCommunication()
        }, WEBSOCKET_RECONNECT_DELAY)
      }
    }

    return true
  } catch (error) {
    console.error('[DetectionService] 创建 WebSocket 连接失败:', error)
    return false
  }
}

/**
 * 初始化 Named Pipe 通信
 */
async function initPipeCommunication(): Promise<boolean> {
  if (!window.api?.shm) {
    console.error('[DetectionService] shm API 不可用')
    return false
  }

  try {
    console.log('[DetectionService] 正在连接 Named Pipe...')
    const result = await window.api.shm.connect()
    if (result.success) {
      pipeConnected.value = true
      isCommunicationConnected.value = true
      emit('communication-status-change', true)
      console.log('[DetectionService] Pipe 连接成功:', result.message)
      return true
    } else {
      console.error('[DetectionService] Pipe 连接失败:', result.error)
      return false
    }
  } catch (error) {
    console.error('[DetectionService] Pipe 连接异常:', error)
    return false
  }
}

/**
 * 断开通信连接
 */
async function disconnectCommunication(): Promise<void> {
  if (currentCommunicationMode.value === 'websocket') {
    disconnectWebSocket()
  } else {
    await disconnectPipe()
  }
  isCommunicationConnected.value = false
  emit('communication-status-change', false)
}

/**
 * 断开 WebSocket 连接
 */
function disconnectWebSocket(): void {
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer)
    wsReconnectTimer = null
  }

  if (detectionWebSocket) {
    console.log('[DetectionService] 断开 WebSocket 连接')
    detectionWebSocket.close()
    detectionWebSocket = null
  }
}

/**
 * 断开 Named Pipe 连接
 */
async function disconnectPipe(): Promise<void> {
  if (!window.api?.shm) return

  try {
    await window.api.shm.disconnect()
    pipeConnected.value = false
    console.log('[DetectionService] Pipe 已断开连接')
  } catch (error) {
    console.error('[DetectionService] 断开 Pipe 连接失败:', error)
  }
}

// ==================== 检测控制 ====================
/**
 * 启动检测服务和检测循环
 */
async function startDetection(): Promise<void> {
  try {
    detectionServerStatus.value = 'starting'
    store.setDetectionServerStatus('starting')
    emit('server-status-change', 'starting')

    const result = await window.api.detection.startServer()

    if (result.success) {
      detectionServerStatus.value = 'running'
      store.setDetectionServerStatus('running')
      emit('server-status-change', 'running')
      detectionEnabled.value = true

      // 根据通信模式连接并启动循环
      if (currentCommunicationMode.value === 'websocket') {
        initWebSocketCommunication()
      } else {
        const pipeOk = await initPipeCommunication()
        if (pipeOk) {
          startDetectionLoop()
        } else {
          console.warn('[DetectionService] Pipe 连接失败，回退到 WebSocket')
          currentCommunicationMode.value = 'websocket'
          initWebSocketCommunication()
        }
      }

      console.log('[DetectionService] 检测服务启动成功，通信模式:', currentCommunicationMode.value)
    } else {
      detectionServerStatus.value = 'error'
      store.setDetectionServerStatus('error')
      emit('server-status-change', 'error')
      console.error('[DetectionService] 检测服务启动失败:', result)
    }
  } catch (error) {
    console.error('[DetectionService] 启动检测服务失败:', error)
    detectionServerStatus.value = 'error'
    store.setDetectionServerStatus('error')
    emit('server-status-change', 'error')
  }
}

/**
 * 停止检测
 */
function stopDetection(): void {
  detectionEnabled.value = false

  // 断开通信连接
  disconnectCommunication()

  if (detectionFrameId) {
    cancelAnimationFrame(detectionFrameId)
    detectionFrameId = null
  }

  detectionResults.value = []

  // 重置性能统计
  detectionStats.value = { ...DEFAULT_DETECTION_STATS }
  frameCount = 0
  fpsStartTime = performance.now()

  console.log('[DetectionService] 检测已停止')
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
    if (currentCommunicationMode.value === 'pipe' && pipeConnected.value) {
      // Pipe 模式使用 "请求-响应" 循环，由 sendFrameViaPipe 自身驱动
      sendFrameViaPipe()
    } else {
      // WebSocket 模式使用 requestAnimationFrame
      sendFrameViaWebSocket()
      if (detectionEnabled.value) {
        detectionFrameId = requestAnimationFrame(loop)
      }
    }
  }

  loop()
  console.log('[DetectionService] 检测循环已启动，模式:', currentCommunicationMode.value)
}

// ==================== 帧发送 ====================
/**
 * 通过 WebSocket 发送帧进行检测
 */
async function sendFrameViaWebSocket(): Promise<void> {
  const video = props.videoElement
  if (!video || video.paused || video.ended) return

  // 检查 WebSocket 连接状态
  if (!detectionWebSocket || detectionWebSocket.readyState !== WebSocket.OPEN) {
    return
  }

  // 流控：如果上一帧还在处理，跳过本帧
  if (isProcessingFrame) {
    return
  }

  try {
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
        alpha: false
      })
      lastCaptureWidth = targetWidth
      lastCaptureHeight = targetHeight
    }

    if (!captureCtx) {
      console.warn('[DetectionService] 无法获取 Canvas 2D 上下文')
      isProcessingFrame = false
      return
    }

    // 更新视频尺寸
    videoSize.value = { width: targetWidth, height: targetHeight }

    const captureStart = performance.now()
    captureCtx.drawImage(video, 0, 0, targetWidth, targetHeight)
    const captureEnd = performance.now()

    // 从配置中获取编码参数
    const { quality, maxSize, enableDownsample } = props.encodeConfig

    // 转换为 JPEG Blob - 使用 GPU 加速编码 + 下采样优化
    const encodeStart = performance.now()
    const blob = await smartEncodeCanvasToJpeg(captureCanvas, quality, maxSize, enableDownsample)
    encodingMethod.value = gpuSupported.value ? 'gpu' : 'cpu'
    const encodeEnd = performance.now()

    // 准备配置 JSON（缓存避免重复序列化）
    const configObj = {
      armor_conf: props.detectionConfig.armorConf,
      car_conf: props.detectionConfig.carConf,
      iou_threshold: props.detectionConfig.iouThreshold,
      max_size: props.detectionConfig.maxSize,
      roi_expand: props.detectionConfig.roiExpand
    }
    const configStr = JSON.stringify(configObj)

    // 只在配置变化时重新编码
    if (!configCache || configCache.str !== configStr) {
      configCache = {
        str: configStr,
        bytes: new TextEncoder().encode(configStr)
      }
    }

    // 读取 JPEG 二进制数据
    const jpegArrayBuffer = await blob.arrayBuffer()
    const jpegBytes = new Uint8Array(jpegArrayBuffer)

    // 构建消息：[4字节配置长度][配置JSON][JPEG数据]
    const messageSize = 4 + configCache.bytes.length + jpegBytes.length
    const message = new Uint8Array(messageSize)
    const view = new DataView(message.buffer)

    // 写入配置长度（小端序）
    view.setUint32(0, configCache.bytes.length, true)

    // 写入配置 JSON
    message.set(configCache.bytes, 4)

    // 写入 JPEG 数据
    message.set(jpegBytes, 4 + configCache.bytes.length)

    // 发送二进制消息
    detectionStats.value.lastUpdateTime = performance.now()
    detectionWebSocket.send(message.buffer)

    // 更新统计（捕获和编码）
    detectionStats.value.captureTime = Math.round(captureEnd - captureStart)
    detectionStats.value.encodeTime = Math.round(encodeEnd - encodeStart)
  } catch (error) {
    isProcessingFrame = false

    // 静默失败，避免日志刷屏
    if (error instanceof Error && !error.message.includes('Failed to fetch')) {
      console.warn('[DetectionService] WebSocket 检测请求失败:', error)
    }
  }
}

/**
 * 通过 Named Pipe 发送帧进行检测
 */
async function sendFrameViaPipe(): Promise<void> {
  const video = props.videoElement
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

    // 使用 GPU 加速编码 + 下采样优化
    const { quality, maxSize, enableDownsample } = props.encodeConfig
    const encodeStart = performance.now()
    const blob = await smartEncodeCanvasToJpeg(captureCanvas, quality, maxSize, enableDownsample)
    encodingMethod.value = gpuSupported.value ? 'gpu' : 'cpu'
    const encodeEnd = performance.now()

    const jpegData = new Uint8Array(await blob.arrayBuffer())

    // 通过 IPC 发送到主进程的 Named Pipe 客户端
    detectionStats.value.lastUpdateTime = performance.now()

    const result = await window.api.shm.detect({
      jpegData,
      config: {
        armorConf: props.detectionConfig.armorConf,
        carConf: props.detectionConfig.carConf,
        iouThreshold: props.detectionConfig.iouThreshold,
        maxSize: props.detectionConfig.maxSize
      }
    })

    const fetchEndTime = performance.now()
    isProcessingFrame = false

    if (result.success && result.detections) {
      handleDetectionResult(result, captureStart, captureEnd, encodeStart, encodeEnd, fetchEndTime)
    } else if (!result.success) {
      console.error('[DetectionService] Pipe 检测失败:', result.error)
    }
  } catch (error) {
    isProcessingFrame = false
    console.warn('[DetectionService] Pipe 检测请求失败:', error)
  } finally {
    // 无论成功或失败，只要检测开关仍然打开，就继续下一次请求
    if (detectionEnabled.value && currentCommunicationMode.value === 'pipe') {
      requestAnimationFrame(sendFrameViaPipe)
    }
  }
}

// ==================== 结果处理 ====================
/**
 * 处理 WebSocket 消息
 */
function handleWebSocketMessage(event: MessageEvent): void {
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
        detectionFrameSize.value = {
          width: videoSize.value.width,
          height: videoSize.value.height
        }
      }

      detectionResults.value = result.detections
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

      // FPS 计算
      updateFPS()

      // 同步到 Pinia store
      syncToStore()

      // 发射事件（保持向后兼容）
      emit('detection-update', detectionResults.value, detectionFrameSize.value)
      emit('stats-update', { ...detectionStats.value })
    } else if (!result.success) {
      console.error('[DetectionService] WebSocket 检测失败:', result.error)
    }
  } catch (error) {
    console.error('[DetectionService] WebSocket 解析结果失败:', error)
    isProcessingFrame = false
  }
}

/**
 * 处理检测结果（Pipe 模式）
 */
function handleDetectionResult(
  result: {
    success: boolean
    detections?: Detection[]
    image_size?: { width: number; height: number }
    inference_time?: number
    clientTotalTime?: number
    error?: string
  },
  captureStart: number,
  captureEnd: number,
  encodeStart: number,
  encodeEnd: number,
  fetchEndTime: number
): void {
  const renderStart = performance.now()

  // 更新检测帧尺寸
  if (result.image_size) {
    detectionFrameSize.value = {
      width: result.image_size.width,
      height: result.image_size.height
    }
  } else {
    detectionFrameSize.value = {
      width: videoSize.value.width,
      height: videoSize.value.height
    }
  }

  detectionResults.value = result.detections || []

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
  updateFPS()

  // 同步到 Pinia store
  syncToStore()

  // 发射事件（保持向后兼容）
  emit('detection-update', detectionResults.value, detectionFrameSize.value)
  emit('stats-update', { ...detectionStats.value })
}

/**
 * 更新 FPS 统计
 */
function updateFPS(): void {
  frameCount++
  const now = performance.now()
  if (now - fpsStartTime >= 1000) {
    detectionStats.value.currentFPS = Math.round((frameCount * 1000) / (now - fpsStartTime))
    frameCount = 0
    fpsStartTime = now
  }
}

// ==================== 生命周期 ====================
onMounted(async () => {
  // 检查 GPU 支持
  gpuSupported.value = await isWebCodecsSupported()
  console.log('[DetectionService] GPU 编码支持:', gpuSupported.value)

  // 监听主进程服务器状态变化
  if (window.api?.onPythonServerStatus) {
    window.api.onPythonServerStatus((status: string) => {
      console.log('[DetectionService] 服务器状态变化:', status)
      if (status === 'running') {
        detectionServerStatus.value = 'running'
        emit('server-status-change', 'running')
      } else if (status === 'stopped') {
        detectionServerStatus.value = 'stopped'
        emit('server-status-change', 'stopped')
        stopDetection()
      }
    })
  }

  // 监听 Pipe 服务器状态变化
  if (window.api?.pipeServer?.onStatusChanged) {
    window.api.pipeServer.onStatusChanged((status: string) => {
      console.log('[DetectionService] Pipe 服务器状态变化:', status)
      pipeServerStatus.value = status as PipeServerStatus
      if (status === 'stopped' || status === 'error') {
        pipeConnected.value = false
      }
    })
  }

  // 如果初始状态为启用，启动检测
  if (props.enabled) {
    await startDetection()
  }
})

onUnmounted(() => {
  stopDetection()
})

// ==================== 暴露方法供父组件调用 ====================
defineExpose({
  /** 初始化通信连接 */
  initCommunication,
  /** 断开通信连接 */
  disconnectCommunication,
  /** 启动检测 */
  startDetection,
  /** 停止检测 */
  stopDetection,
  /** 切换检测 */
  toggleDetection: async () => {
    if (detectionEnabled.value) {
      stopDetection()
    } else {
      await startDetection()
    }
  },
  /** 获取当前检测结果 */
  getDetectionResults: () => detectionResults.value,
  /** 获取当前统计信息 */
  getStats: () => ({ ...detectionStats.value }),
  /** 获取通信连接状态 */
  isConnected: () => isCommunicationConnected.value
})
</script>

<style scoped>
.detection-service {
  font-family: 'Share Tech Mono', 'Consolas', monospace;
}

.detection-status-panel {
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  padding: 12px;
}

.status-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.status-icon {
  color: rgba(255, 255, 255, 0.7);
}

.status-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
}

.status-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.status-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}

.status-row .label {
  color: rgba(255, 255, 255, 0.6);
}

.status-row .value {
  color: rgba(255, 255, 255, 0.9);
  font-weight: 500;
}

.status-row.status-detail {
  font-size: 11px;
  padding-left: 8px;
}

.status-row.status-detail .label {
  color: rgba(255, 255, 255, 0.5);
}

.status-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.1);
  margin: 6px 0;
}

/* 状态徽章 */
.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
}

.status-badge.status-active {
  background: rgba(102, 187, 106, 0.2);
  color: #66bb6a;
}

.status-badge.status-starting {
  background: rgba(255, 193, 7, 0.2);
  color: #ffc107;
}

.status-badge.status-inactive {
  background: rgba(158, 158, 158, 0.2);
  color: #9e9e9e;
}

.status-badge.status-error {
  background: rgba(244, 67, 54, 0.2);
  color: #f44336;
}

/* 文本颜色 */
.text-success {
  color: #66bb6a !important;
}

.text-warning {
  color: #ffc107 !important;
}

.text-error {
  color: #f44336 !important;
}

.text-info {
  color: #42a5f5 !important;
}
</style>
