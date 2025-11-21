<!-- eslint-disable @typescript-eslint/explicit-function-return-type -->
<!-- eslint-disable @typescript-eslint/no-explicit-any -->
<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed, onActivated, onDeactivated } from 'vue'
import Peer from 'simple-peer'
import HudPanel from '../components/HudPanel.vue'
import DetectionOverlay, { type Detection } from '../components/DetectionOverlay.vue'
import CrosshairSettings, { type CrosshairConfig } from '../components/CrosshairSettings.vue'
import CustomSelect, { type SelectOption } from '../components/CustomSelect.vue'

// ==================== 状态管理 ====================
const isSettingsVisible = ref(false)
const isCrosshairSettingsVisible = ref(false)
const ipAddress = ref('192.168.1.10')
const serialPort = ref('COM3')
const robotTypes = ref<string[]>([])
const selectedRobot = ref('')

type LoginState = 'idle' | 'pending' | 'success'
const loginStatus = ref<LoginState>('idle')
const joystickDeadzone = ref(36)
const speakerVolume = ref(50)
const backgroundVolume = ref(50)
const uiPreset = ref<'simple' | 'clean'>('simple')
const hudVisibility = ref<'show' | 'hide'>('show')
const controlModePreset = ref<'遥控器+自瞄' | '传统模式'>('遥控器+自瞄')
const controlsLocked = ref(true)

const loginStatusText = computed(() => {
  if (loginStatus.value === 'success') return '已登录'
  if (loginStatus.value === 'pending') return '登陆中...'
  return '未登录'
})

// 统一使用全局状态徽章样式（status-badge + status-*）
const loginStatusClass = computed(() => {
  if (loginStatus.value === 'success') return 'status-badge status-active'
  if (loginStatus.value === 'pending') return 'status-badge status-loading'
  return 'status-badge status-idle'
})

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
const videoEl = ref<HTMLVideoElement | null>(null)
const videoStatus = ref('按 P 键打开菜单，选择视频源后连接')
const cameraStatus = ref('未连接')
const videoSource = ref<'camera' | 'file'>('camera')
const videoFilePath = ref('e:\\download\\QQ20251121-132437.mp4')
const cameraDevices = ref<MediaDeviceInfo[]>([])
const selectedCameraId = ref<string>('')

// 浏览视频文件
const handleBrowseVideoFile = async (): Promise<void> => {
  const path = await window.api.selectFile()
  if (path) videoFilePath.value = path
}

let localStream: MediaStream | null = null
let peer1: Peer.Instance | null = null
let peer2: Peer.Instance | null = null
const isConnecting = ref(false)
const wasConnected = ref(false) // 追踪是否曾经连接过

watch(wasConnected, (connected) => {
  if (connected) {
    loginStatus.value = 'success'
  }
})

// 简化 ICE 配置，移除显式类型避免缺失 DOM lib 报错
const ICE_CONFIG = { iceServers: [] }

// ==================== 目标检测相关 ====================
const detectionEnabled = ref(false)
const detections = ref<Detection[]>([])
const videoSize = ref({ width: 1280, height: 720 })
const detectionServerStatus = ref<'stopped' | 'starting' | 'running' | 'error'>('stopped')
let detectionInterval: number | null = null

// 新增：性能监控
const detectionStats = ref({
  fps: 0,
  latency: 0,
  totalDetections: 0,
  lastUpdateTime: 0
})
let detectionCount = 0
const lastDetectionSourceSize = ref({ width: 0, height: 0 })

// 新增：抽帧配置
const frameSkipConfig = ref({
  targetFps: 30, // 目标检测帧率 (1-30)
  quality: 0.8, // JPEG 压缩质量 (0.1-1.0)
  autoAdjust: true, // 自动根据延迟调整帧率
  maxLatency: 200 // 最大可接受延迟（ms），超过则降低帧率
})
let lastDetectionTime = 0 // 上一次检测的时间戳
let consecutiveSlowFrames = 0 // 连续慢帧计数（用于自动调整）
let detectionInFlight = false // 避免并发检测导致结果延迟

// 监听主进程服务器状态变化
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    console.log('[Dashboard] 服务器状态变化:', status)
    if (status === 'running') {
      detectionServerStatus.value = 'running'
    } else if (status === 'stopped') {
      detectionServerStatus.value = 'stopped'
      detectionEnabled.value = false
      stopDetectionLoop()
      detections.value = []
    }
  })
}

async function toggleDetection() {
  if (detectionEnabled.value) {
    // 停止检测
    detectionEnabled.value = false
    stopDetectionLoop()
    detections.value = []
  } else {
    // 启动检测服务器
    try {
      detectionServerStatus.value = 'starting'
      const result = await window.api.detection.startServer()
      if (result.success) {
        detectionServerStatus.value = 'running'
        detectionEnabled.value = true
        startDetectionLoop()
      } else {
        detectionServerStatus.value = 'error'
        videoStatus.value = '检测服务启动失败'
      }
    } catch (error: any) {
      console.error('[Dashboard] 启动检测服务失败:', error)
      detectionServerStatus.value = 'error'
      videoStatus.value = `检测服务错误: ${error.message}`
    }
  }
}

function startDetectionLoop() {
  // 使用 requestAnimationFrame 实现精确的抽帧控制
  const detectFrame = () => {
    const now = performance.now()
    const targetInterval = 1000 / frameSkipConfig.value.targetFps

    // 只在达到目标帧间隔时才执行检测
    if (now - lastDetectionTime >= targetInterval) {
      captureAndDetect()
      lastDetectionTime = now
    }

    // 继续下一帧
    if (detectionEnabled.value) {
      detectionInterval = requestAnimationFrame(detectFrame)
    }
  }

  lastDetectionTime = performance.now()
  detectionInterval = requestAnimationFrame(detectFrame)

  console.log(`[抽帧] 目标检测帧率: ${frameSkipConfig.value.targetFps} FPS`)
}

function stopDetectionLoop() {
  if (detectionInterval) {
    cancelAnimationFrame(detectionInterval)
    detectionInterval = null
  }
}

async function captureAndDetect() {
  const video = videoEl.value
  if (!detectionEnabled.value) return
  if (detectionInFlight) return
  detectionInFlight = true

  const startTime = performance.now()

  try {
    let imageData: string | null = null
    let detectionSourceSizeLocal = { ...videoSize.value }

    if (!video || video.paused || video.ended) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    videoSize.value = { width: canvas.width, height: canvas.height }
    detectionSourceSizeLocal = { ...videoSize.value }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    imageData = canvas.toDataURL('image/jpeg', frameSkipConfig.value.quality)

    if (!imageData) return

    // 发送到 Python 服务器（使用新的 API 格式）
    const response = await fetch('http://127.0.0.1:8000/detect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: imageData,
        armor_conf: 0.25, // 装甲板置信度阈值
        car_conf: 0.25, // 车辆置信度阈值
        iou_threshold: 0.45 // NMS IoU 阈值（0.3-0.7，推荐 0.45，降低可去除更多重复框）
      })
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const result = await response.json()

    // 计算总延迟（包括网络 + 推理）
    const totalLatency = performance.now() - startTime

    if (result.success && result.detections) {
      const processingSize = result.image_size || detectionSourceSizeLocal
      lastDetectionSourceSize.value = processingSize

      // 服务器返回的 bbox 可能是 number[]，规范为长度为4的元组
      const serverDetections: Detection[] = result.detections.map((d: any) => {
        const bboxArr = d.bbox || [0, 0, 0, 0]
        const bbox: [number, number, number, number] = [
          bboxArr[0] ?? 0,
          bboxArr[1] ?? 0,
          bboxArr[2] ?? 0,
          bboxArr[3] ?? 0
        ]
        return {
          bbox,
          class_id: d.class_id,
          class_name: d.class_name,
          confidence: d.confidence,
          team: d.team
        }
      })

      detections.value = scaleDetections(serverDetections, processingSize)

      // 更新性能统计
      detectionCount++
      detectionStats.value.latency = Math.round(totalLatency)

      // 只统计 car 检测数量（车辆数量）
      const carCount = result.detections.filter(
        (d: any) => d.class_name.toLowerCase() === 'car'
      ).length
      detectionStats.value.totalDetections = carCount

      // 自动调整帧率（根据延迟）
      if (frameSkipConfig.value.autoAdjust) {
        if (totalLatency > frameSkipConfig.value.maxLatency) {
          consecutiveSlowFrames++
          // 连续3帧慢则降低帧率
          if (consecutiveSlowFrames >= 3 && frameSkipConfig.value.targetFps > 1) {
            frameSkipConfig.value.targetFps = Math.max(1, frameSkipConfig.value.targetFps - 1)
            console.log(
              `[自动调整] 延迟过高 (${totalLatency.toFixed(0)}ms)，降低帧率至 ${frameSkipConfig.value.targetFps} FPS`
            )
            consecutiveSlowFrames = 0
          }
        } else {
          consecutiveSlowFrames = 0
          // 延迟正常且帧率低于目标，尝试提升
          if (
            totalLatency < frameSkipConfig.value.maxLatency * 0.5 &&
            frameSkipConfig.value.targetFps < 30
          ) {
            frameSkipConfig.value.targetFps = Math.min(30, frameSkipConfig.value.targetFps + 1)
            console.log(
              `[自动调整] 延迟良好 (${totalLatency.toFixed(0)}ms)，提升帧率至 ${frameSkipConfig.value.targetFps} FPS`
            )
          }
        }
      }

      // 每秒更新一次 FPS
      const now = Date.now()
      if (now - detectionStats.value.lastUpdateTime >= 1000) {
        detectionStats.value.fps = detectionCount
        detectionCount = 0
        detectionStats.value.lastUpdateTime = now
      }

      // 详细日志（仅在有检测结果时输出）
      if (result.total_count > 0) {
        console.log(
          `[检测] ${result.armor_count} 装甲 + ${result.car_count} 车 | ` +
            `延迟: ${totalLatency.toFixed(0)}ms | ` +
            `推理: ${(result.inference_time * 1000).toFixed(0)}ms | ` +
            `FPS: ${detectionStats.value.fps}`
        )
      }
    } else if (!result.success) {
      console.error('[Dashboard] 检测失败:', result.error || '未知错误')
    }
  } catch (error) {
    // 静默失败，避免刷屏（每10次失败才打印一次）
    if (detectionCount % 10 === 0) {
      console.warn('[Dashboard] 检测请求失败:', error)
    }
  } finally {
    detectionInFlight = false
  }
}

function scaleDetections(
  raw: Detection[],
  sourceSize: { width: number; height: number }
): Detection[] {
  if (!raw || raw.length === 0) return raw
  const target = videoSize.value
  if (!sourceSize?.width || !sourceSize?.height || !target.width || !target.height) return raw
  const scaleX = target.width / sourceSize.width
  const scaleY = target.height / sourceSize.height
  if (Math.abs(scaleX - 1) < 0.001 && Math.abs(scaleY - 1) < 0.001) return raw
  return raw.map((det) => {
    const scaled: [number, number, number, number] = [
      Math.round(det.bbox[0] * scaleX),
      Math.round(det.bbox[1] * scaleY),
      Math.round(det.bbox[2] * scaleX),
      Math.round(det.bbox[3] * scaleY)
    ]
    return { ...det, bbox: scaled }
  })
}

function updateVideoSizeFromElement() {
  const video = videoEl.value
  if (video && video.videoWidth && video.videoHeight) {
    videoSize.value = { width: video.videoWidth, height: video.videoHeight }
  }
}
// ==================== 结束 ====================

// ==================== 摄像头设备管理 ====================
async function loadCameraDevices() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    cameraDevices.value = devices.filter((d) => d.kind === 'videoinput')

    // 自动选择第一个物理摄像头
    if (cameraDevices.value.length > 0 && !selectedCameraId.value) {
      const physicalCamera = cameraDevices.value.find(
        (d) =>
          !d.label.toLowerCase().includes('virtual') &&
          !d.label.toLowerCase().includes('obs') &&
          !d.label.toLowerCase().includes('eshare')
      )
      selectedCameraId.value = physicalCamera?.deviceId || cameraDevices.value[0].deviceId
    }

    console.log(
      '[Dashboard] 加载摄像头设备:',
      cameraDevices.value.map((d) => ({
        id: d.deviceId,
        label: d.label
      }))
    )
  } catch (error) {
    console.error('[Dashboard] 加载摄像头设备失败:', error)
  }
}

// ==================== 枪口热量模拟 ====================
const muzzleHeat = ref(0)
const MAX_MUZZLE_HEAT = 100
let heatTimer: number | null = null

const heatPercent = computed(() => Math.max(0, Math.min(1, muzzleHeat.value / MAX_MUZZLE_HEAT)))

const ringColor = computed(() => {
  const t = heatPercent.value
  const r = Math.round(34 + (239 - 34) * t)
  const g = Math.round(197 + (68 - 197) * t)
  const b = Math.round(94 + (68 - 94) * t)
  return `rgb(${r}, ${g}, ${b})`
})

const RING_R = 36
const ringCircumference = 2 * Math.PI * RING_R

function startHeatSimulation() {
  if (heatTimer) return
  const start = performance.now()
  heatTimer = window.setInterval(() => {
    const t = (performance.now() - start) / 1000
    muzzleHeat.value = ((Math.sin((t * Math.PI) / 3) + 1) / 2) * MAX_MUZZLE_HEAT
  }, 100)
}

function stopHeatSimulation() {
  if (heatTimer) {
    clearInterval(heatTimer)
    heatTimer = null
  }
}

// ==================== 计算属性 ====================
const selectedTeam = computed<'red' | 'blue' | null>(() => {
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
  if (detectionServerStatus.value === 'stopped') return '服务未启动'
  if (detectionServerStatus.value === 'starting') return '服务启动中...'
  if (detectionServerStatus.value === 'error') return '服务异常'
  if (detectionEnabled.value) return `运行中 (检测${detections.value.length}个)`
  return '服务已启动'
})

const detectionStatusClass = computed(() => {
  if (detectionServerStatus.value === 'stopped') return 'status-idle'
  if (detectionServerStatus.value === 'starting') return 'status-loading'
  if (detectionServerStatus.value === 'error') return 'status-error'
  if (detectionEnabled.value) return 'status-active'
  return 'status-warning'
})

// ==================== WebRTC 控制 ====================
async function getMediaStream(): Promise<MediaStream> {
  if (videoSource.value === 'camera') {
    videoStatus.value = '请求摄像头权限...'

    // 使用用户选中的摄像头设备
    const deviceId = selectedCameraId.value

    const constraints = {
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    }

    console.log('[Dashboard] getUserMedia 约束:', constraints)
    const stream = await navigator.mediaDevices.getUserMedia(constraints)

    // 检查获取到的实际约束
    const videoTrack = stream.getVideoTracks()[0]
    const settings = videoTrack.getSettings()
    console.log('[Dashboard] 实际摄像头设置:', settings)
    console.log('[Dashboard] Track 标签:', videoTrack.label)

    return stream
  } else {
    throw new Error('视频文件模式暂不支持 WebRTC，请使用摄像头模式')
  }
}

function cleanup() {
  if (peer1) {
    peer1.destroy()
    peer1 = null
  }
  if (peer2) {
    peer2.destroy()
    peer2 = null
  }
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop())
    localStream = null
  }
  if (videoEl.value) {
    const video = videoEl.value
    video.srcObject = null
    video.src = ''
    // 移除 pause() 调用，避免与后续 play() 冲突
  }
}

async function startVideoFile() {
  if (!videoEl.value) throw new Error('Video 元素未找到')

  // 清理旧状态
  if (peer1) {
    peer1.destroy()
    peer1 = null
  }
  if (peer2) {
    peer2.destroy()
    peer2 = null
  }
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop())
    localStream = null
  }

  console.log('[Dashboard] 通过 IPC 读取视频文件:', videoFilePath.value)
  videoStatus.value = '加载视频文件...'

  try {
    // 通过 IPC 读取文件
    const arrayBuffer = await window.api.readVideoFile(videoFilePath.value)
    const blob = new Blob([arrayBuffer], { type: 'video/mp4' })
    const blobUrl = URL.createObjectURL(blob)

    console.log('[Dashboard] 创建 Blob URL:', blobUrl)

    const video = videoEl.value
    video.srcObject = null
    video.src = blobUrl
    video.loop = true
    await video.play()
    updateVideoSizeFromElement()

    videoStatus.value = ''
    cameraStatus.value = '视频文件播放中'
    wasConnected.value = true // 标记已成功连接
  } catch (error: any) {
    console.error('[Dashboard] 加载视频失败:', error)
    throw error
  }
}

async function connect() {
  if (isConnecting.value) return
  isConnecting.value = true
  loginStatus.value = 'pending'

  // 使用 queueMicrotask 让操作在微任务队列执行，UI 立即响应
  queueMicrotask(async () => {
    try {
      if (videoSource.value === 'file') {
        // 视频文件直接播放，不使用 WebRTC
        await startVideoFile()
        isConnecting.value = false
        return
      }

      // 摄像头使用 WebRTC
      cleanup()
      videoStatus.value = '请授权摄像头访问...'

      // 强制 UI 更新后再请求权限
      await new Promise((resolve) => requestAnimationFrame(resolve))

      console.log('[Dashboard] 请求摄像头权限...')
      localStream = await getMediaStream()
      console.log('[Dashboard] 摄像头流获取成功, tracks:', localStream.getTracks().length)

      // 使用 WebRTC peer 处理流（异步非阻塞）
      videoStatus.value = '建立 WebRTC 连接...'

      peer1 = new Peer({
        initiator: true,
        stream: localStream,
        config: ICE_CONFIG,
        trickle: false
      })

      peer2 = new Peer({
        config: ICE_CONFIG,
        trickle: false
      })

      peer1.on('signal', (data: any) => {
        console.log('[Dashboard] Peer1 发送信号')
        peer2!.signal(data)
      })

      peer2.on('signal', (data: any) => {
        console.log('[Dashboard] Peer2 发送信号')
        peer1!.signal(data)
      })

      peer2.on('stream', (remoteStream: MediaStream) => {
        console.log('[Dashboard] Peer2 接收到流, tracks:', remoteStream.getTracks().length)
        if (videoEl.value) {
          videoEl.value.srcObject = remoteStream
          videoStatus.value = ''
          cameraStatus.value = '摄像头 WebRTC'
          wasConnected.value = true // 标记已成功连接
        }
      })

      peer1.on('error', (err: Error) => {
        console.error('[Dashboard] Peer1 错误:', err)
        videoStatus.value = '连接失败: ' + err.message
      })

      peer2.on('error', (err: Error) => {
        console.error('[Dashboard] Peer2 错误:', err)
        videoStatus.value = '连接失败: ' + err.message
      })
    } catch (error: any) {
      console.error('[Dashboard] 连接失败:', error)
      videoStatus.value = `错误: ${error.message}`
      cameraStatus.value = '错误'
      cleanup()
      loginStatus.value = 'idle'
    } finally {
      isConnecting.value = false
    }
  })
}

function handleQuickLogin() {
  if (isConnecting.value) return
  connect()
}

// ==================== 键盘事件 ====================
function handleKeyDown(event: KeyboardEvent) {
  const key = event.key.toLowerCase()
  if (key === 'p') isSettingsVisible.value = !isSettingsVisible.value
  if (key === 'd') toggleDetection() // D 键切换检测
  if (key === 'c') connect() // C 键连接
  if (key === 'e') isCrosshairSettingsVisible.value = !isCrosshairSettingsVisible.value // E 键准星设置
}

function handleReload() {
  window.api?.reload()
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

onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown)

  if (videoEl.value) {
    videoEl.value.addEventListener('loadedmetadata', updateVideoSizeFromElement)
    videoEl.value.addEventListener('resize', updateVideoSizeFromElement)
  }

  // 加载摄像头设备列表
  await loadCameraDevices()

  try {
    if (window.api?.getRobotTypes) {
      robotTypes.value = await window.api.getRobotTypes()
      if (robotTypes.value.length) selectedRobot.value = robotTypes.value[0]
    }
  } catch (e) {
    console.warn('无法加载机器人类型', e)
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
  if (videoEl.value) {
    videoEl.value.removeEventListener('loadedmetadata', updateVideoSizeFromElement)
    videoEl.value.removeEventListener('resize', updateVideoSizeFromElement)
  }
  cleanup()
  stopHeatSimulation()
  // 停止检测
  stopDetectionLoop()
})

onActivated(() => {
  startHeatSimulation()
  // 如果之前已连接，自动重连
  if (wasConnected.value) {
    console.log('[Dashboard] 检测到之前已连接，自动重连...')
    connect()
  }
})

onDeactivated(() => {
  cleanup()
  stopHeatSimulation()
  // 保留 wasConnected 状态，用于下次激活时自动重连
})
</script>

<template>
  <div class="dashboard-root">
    <main class="video-stream-area">
      <video ref="videoEl" class="video-stream" autoplay playsinline muted></video>

      <!-- 目标检测覆盖层 -->
      <DetectionOverlay
        :detections="detections"
        :video-width="videoSize.width"
        :video-height="videoSize.height"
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

      <div class="hint">按 P 键打开设置 | 按 C 键连接 | 按 D 键切换检测 | 按 E 键准星设置</div>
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
        <!-- 检测性能统计（仅在检测启用时显示） -->
        <template v-if="detectionEnabled">
          <div class="status-row">
            <span>FPS:</span>
            <span
              class="value"
              :class="{
                'text-success': detectionStats.fps >= 15,
                'text-warning': detectionStats.fps < 15
              }"
            >
              {{ detectionStats.fps }}
            </span>
          </div>
          <div class="status-row">
            <span>延迟:</span>
            <span
              class="value"
              :class="{
                'text-success': detectionStats.latency <= 100,
                'text-warning': detectionStats.latency > 100
              }"
            >
              {{ detectionStats.latency }}ms
            </span>
          </div>
          <div class="status-row">
            <span>目标:</span>
            <span class="value">{{ detectionStats.totalDetections }}</span>
          </div>
          <div class="status-row">
            <span>采样率:</span>
            <span class="value text-info">{{ frameSkipConfig.targetFps }} FPS</span>
          </div>
          <div class="status-row">
            <span>质量:</span>
            <span class="value text-info">{{ Math.round(frameSkipConfig.quality * 100) }}%</span>
          </div>
          <div class="status-row" style="align-items: flex-start">
            <span style="padding-top: 2px">自动调整:</span>
            <label class="value" style="display: flex; align-items: center; cursor: pointer">
              <input
                v-model="frameSkipConfig.autoAdjust"
                type="checkbox"
                style="margin: 0; margin-right: 4px; cursor: pointer"
              />
              <span :class="{ 'text-success': frameSkipConfig.autoAdjust }">
                {{ frameSkipConfig.autoAdjust ? '启用' : '禁用' }}
              </span>
            </label>
          </div>
        </template>
        <div class="status-row">
          <span>通信:</span> <span class="value status-badge status-active">良好</span>
        </div>
        <div class="status-row"><span>电源:</span> <span class="value">84%</span></div>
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
        <div class="modal-content settings-panel" @click.stop>
          <button class="modal-close-btn" title="Close" @click="isSettingsVisible = false">
            ×
          </button>
          <div class="panel-header">
            <div>
              <div class="panel-title">设置面板</div>
              <div class="panel-subtitle">图传 · 控制 · UI</div>
            </div>
            <div class="panel-meta">
              <span>版本 7.0.2.10</span>
              <span class="meta-dot"></span>
              <span>P 键快速关闭</span>
            </div>
          </div>
          <div class="panel-toolbar">
            <button class="modal-button-primary" @click="isCrosshairSettingsVisible = true">
              自定义准星 (E)
            </button>
            <button class="modal-button-primary" @click="handleReload">刷新界面</button>
            <button class="modal-button-primary" @click="toggleDetection">
              {{ detectionEnabled ? '停止检测' : '启动检测' }}
            </button>
          </div>
          <div class="panel-grid">
            <section class="panel-card panel-card--login">
              <header>登录</header>
              <div class="card-body login-form-grid">
                <div class="form-item span-2">
                  <label class="field-label modal-field-label">登录方案</label>
                  <CustomSelect
                    v-model="selectedRobot"
                    :options="robotOptions"
                    placeholder="选择机器人..."
                  />
                </div>
                <div class="form-item video-source-row span-2">
                  <label class="field-label modal-field-label">图传源</label>
                  <div
                    class="segmented-control segmented-control--wide"
                    role="group"
                    aria-label="Video Source"
                  >
                    <button
                      class="segmented-option"
                      :class="{ active: videoSource === 'camera' }"
                      type="button"
                      @click="videoSource = 'camera'"
                    >
                      本地摄像头
                    </button>
                    <button
                      class="segmented-option"
                      :class="{ active: videoSource === 'file' }"
                      type="button"
                      @click="videoSource = 'file'"
                    >
                      视频文件
                    </button>
                  </div>
                </div>
                <div v-if="videoSource === 'camera'" class="form-item">
                  <label class="field-label modal-field-label" for="camera-device">摄像头</label>
                  <CustomSelect
                    v-model="selectedCameraId"
                    :options="cameraOptions"
                    placeholder="选择摄像头..."
                  />
                </div>
                <div v-if="videoSource === 'file'" class="form-item">
                  <label class="field-label modal-field-label" for="video-file">视频文件</label>
                  <div class="modal-input-group">
                    <input
                      id="video-file"
                      v-model="videoFilePath"
                      type="text"
                      class="modal-input"
                      placeholder="例: e:\\video.mp4"
                    />
                    <button class="modal-button-primary" @click="handleBrowseVideoFile">
                      浏览
                    </button>
                  </div>
                </div>
                <div class="form-item">
                  <label class="field-label modal-field-label" for="ip">IP 地址</label>
                  <input id="ip" v-model="ipAddress" type="text" class="modal-input" />
                </div>
                <div class="form-item">
                  <label class="field-label modal-field-label" for="serial">图传串口</label>
                  <input id="serial" v-model="serialPort" type="text" class="modal-input" />
                </div>
                <div class="login-actions span-2">
                  <button class="modal-button-primary" @click="handleQuickLogin">登陆</button>
                  <span :class="loginStatusClass">{{ loginStatusText }}</span>
                </div>
              </div>
            </section>

            <section class="panel-card">
              <header>硬件设置</header>
              <div class="card-body sliders">
                <div class="slider-row">
                  <div>
                    <span>控制死区</span>
                    <span class="slider-value">{{ joystickDeadzone }}</span>
                  </div>
                  <input v-model="joystickDeadzone" type="range" min="0" max="100" />
                </div>
                <div class="slider-row">
                  <div>
                    <span>台音设置</span>
                    <span class="slider-value">{{ speakerVolume }}</span>
                  </div>
                  <input v-model="speakerVolume" type="range" min="0" max="100" />
                </div>
                <div class="slider-row">
                  <div>
                    <span>背景音效</span>
                    <span class="slider-value">{{ backgroundVolume }}</span>
                  </div>
                  <input v-model="backgroundVolume" type="range" min="0" max="100" />
                </div>
              </div>
            </section>

            <section class="panel-card">
              <header>UI 设置</header>
              <div class="card-body ui-body">
                <div class="toggle-row">
                  <span>自定义 UI</span>
                  <div class="segmented-control" role="group" aria-label="UI Preset">
                    <button
                      class="segmented-option"
                      :class="{ active: uiPreset === 'simple' }"
                      @click="uiPreset = 'simple'"
                    >
                      简易
                    </button>
                    <button
                      class="segmented-option"
                      :class="{ active: uiPreset === 'clean' }"
                      @click="uiPreset = 'clean'"
                    >
                      清除
                    </button>
                  </div>
                </div>
                <div class="toggle-row">
                  <span>准心显示</span>
                  <select v-model="hudVisibility">
                    <option value="show">显示</option>
                    <option value="hide">隐藏</option>
                  </select>
                </div>
                <div class="toggle-row">
                  <span>控车方式</span>
                  <select v-model="controlModePreset">
                    <option value="遥控器+自瞄">遥控器 + 自瞄</option>
                    <option value="传统模式">传统模式</option>
                  </select>
                </div>
                <div class="toggle-row">
                  <span>控制锁</span>
                  <div
                    class="segmented-control segmented-control--compact"
                    role="group"
                    aria-label="Control Lock"
                  >
                    <button
                      class="segmented-option"
                      :class="{ active: controlsLocked }"
                      @click="controlsLocked = true"
                    >
                      已锁定
                    </button>
                    <button
                      class="segmented-option"
                      :class="{ active: !controlsLocked }"
                      @click="controlsLocked = false"
                    >
                      已解锁
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
          <div class="panel-footer">
            <span>图传</span>
            <span class="footer-dot"></span>
            <span>{{ cameraStatus }}</span>
            <span class="footer-spacer"></span>
            <span>模式</span>
            <span class="footer-dot"></span>
            <span>{{ videoSource === 'camera' ? '实时' : '回放' }}</span>
            <span class="footer-spacer"></span>
            <span>检测</span>
            <span class="footer-dot"></span>
            <span>{{ detectionEnabled ? '运行中' : '待机' }}</span>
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

/* (old settings grid styles removed) */

.settings-panel .panel-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 28px;
  width: 100%;
}

.settings-panel .panel-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px; /* 按钮之间间距 */
  margin: 12px 0 4px;
}

.settings-panel .panel-card {
  height: 100%;
}

.settings-panel .panel-card.panel-card--login {
  grid-column: 1 / -1;
}

/* 顶部标题与描述样式优化 */
.settings-panel .panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 4px 4px 2px;
  margin-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.settings-panel .panel-title {
  font-size: 22px;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: 0.6px;
  background: linear-gradient(135deg, #ffffff 0%, #c2e2ff 60%, #7fb9ff 100%);
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.35));
}
.settings-panel .panel-subtitle {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.55);
  letter-spacing: 0.4px;
}
.settings-panel .panel-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.4);
  padding-top: 2px;
}
.settings-panel .panel-meta .meta-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.3);
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.05);
}

/* 登录表单内部两列布局 */
.login-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 20px;
}
.login-form-grid .form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.login-form-grid .inline-options {
  flex-wrap: wrap;
}
.login-form-grid .span-2 {
  grid-column: 1 / -1;
}

/* 图传源分段控制统一宽度与排列 */
.login-form-grid .video-source-row .segmented-control.segmented-control--wide {
  width: 100%;
  justify-content: center;
  gap: 4px;
}
.login-form-grid .video-source-row .segmented-control.segmented-control--wide .segmented-option {
  flex: 1 1 0;
  text-align: center;
  padding: 10px 0;
  font-size: 13px;
}

@media (max-width: 860px) {
  .login-form-grid {
    grid-template-columns: 1fr;
  }
}

/* 两列主布局，宽度变小时降为单列 */

@media (max-width: 860px) {
  .settings-panel .panel-grid {
    grid-template-columns: 1fr;
  }
  .settings-panel .panel-card.panel-card--login {
    grid-column: auto;
  }
}

/* 下半部分均匀排列样式 */
.settings-panel .card-body.sliders {
  display: grid;
  grid-auto-rows: 1fr; /* 每个滑块行平分高度 */
  gap: 18px;
}
.settings-panel .card-body.sliders .slider-row {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  padding: 12px 14px;
  min-height: 96px;
}
.settings-panel .card-body.sliders .slider-row input[type='range'] {
  width: 100%;
  appearance: none;
  height: 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.18);
}
.settings-panel .card-body.sliders .slider-row input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.28);
  cursor: pointer;
  border: 2px solid #ffffff40;
}

.settings-panel .card-body.ui-body {
  display: grid;
  grid-auto-rows: 1fr; /* 均匀行高 */
  gap: 18px;
}
.settings-panel .card-body.ui-body .toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  padding: 12px 16px;
  min-height: 86px;
}
.settings-panel .card-body.ui-body select {
  min-width: 160px;
}

@media (max-width: 860px) {
  .settings-panel .card-body.sliders,
  .settings-panel .card-body.ui-body {
    grid-auto-rows: unset; /* 移动端使用自然高度 */
  }
  .settings-panel .card-body.ui-body .toggle-row,
  .settings-panel .card-body.sliders .slider-row {
    min-height: unset;
    padding: 10px 12px;
  }
}

/* 性能统计颜色 */
.text-success {
  color: #22c55e !important;
  font-weight: 600;
}

.text-warning {
  color: #eab308 !important;
  font-weight: 600;
}

.text-danger {
  color: #ef4444 !important;
  font-weight: 600;
}
</style>
