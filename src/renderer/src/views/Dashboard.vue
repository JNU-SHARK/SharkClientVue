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

const ICE_CONFIG: RTCConfiguration = { iceServers: [] }

// ==================== 目标检测相关 ====================
const detectionEnabled = ref(false)
const detections = ref<Detection[]>([])
const videoSize = ref({ width: 1280, height: 720 })
const detectionServerStatus = ref<'stopped' | 'starting' | 'running' | 'error'>('stopped')
let detectionInterval: number | null = null

// 监听主进程服务器状态变化
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    console.log('[Dashboard] 服务器状态变化:', status)
    if (status === 'running') {
      detectionServerStatus.value = 'running'
    } else if (status === 'stopped') {
      detectionServerStatus.value = 'stopped'
      detectionEnabled.value = false
      if (detectionInterval) {
        clearInterval(detectionInterval)
        detectionInterval = null
      }
      detections.value = []
    }
  })
}

async function toggleDetection() {
  if (detectionEnabled.value) {
    // 停止检测
    detectionEnabled.value = false
    if (detectionInterval) {
      clearInterval(detectionInterval)
      detectionInterval = null
    }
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
  // 每秒发送 5 帧进行检测
  detectionInterval = window.setInterval(() => {
    captureAndDetect()
  }, 200) // 200ms = 5 FPS
}

async function captureAndDetect() {
  const video = videoEl.value
  if (!video || video.paused || video.ended) return

  try {
    // 创建离屏 Canvas 捕获当前帧
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720

    // 更新视频尺寸（用于绘制）
    videoSize.value = { width: canvas.width, height: canvas.height }

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    // 转换为 Base64
    const imageData = canvas.toDataURL('image/jpeg', 0.8)

    // 发送到 Python 服务器
    const response = await fetch('http://127.0.0.1:8000/detect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageData })
    })

    const result = await response.json()
    if (result.success && result.detections) {
      detections.value = result.detections
      console.log(`[Dashboard] 收到 ${result.detections.length} 个检测结果`)
    }
  } catch (error) {
    // 静默失败，避免刷屏
    console.warn('[Dashboard] 检测请求失败:', error)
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
    } finally {
      isConnecting.value = false
    }
  })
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
  cleanup()
  stopHeatSimulation()
  // 停止检测
  if (detectionInterval) {
    clearInterval(detectionInterval)
    detectionInterval = null
  }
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
        <div class="modal-content" style="width: 540px" @click.stop>
          <button class="modal-close-btn" title="Close" @click="isSettingsVisible = false">
            ×
          </button>
          <h3>参数设置</h3>
          <div class="settings-grid">
            <div class="settings-column">
              <div class="form-item">
                <label>视频源</label>
                <div class="radio-group">
                  <label class="radio-item">
                    <input type="radio" v-model="videoSource" value="camera" />
                    <span>本地摄像头</span>
                  </label>
                  <label class="radio-item">
                    <input type="radio" v-model="videoSource" value="file" />
                    <span>视频文件</span>
                  </label>
                </div>
              </div>
              <div v-if="videoSource === 'file'" class="form-item">
                <label for="video-file">视频文件路径</label>
                <div class="path-input-group">
                  <input
                    id="video-file"
                    v-model="videoFilePath"
                    type="text"
                    placeholder="例: e:\\video.mp4"
                  />
                  <button class="browse-btn" @click="handleBrowseVideoFile">浏览</button>
                </div>
              </div>
              <div v-if="videoSource === 'camera'" class="form-item">
                <label for="camera-device">摄像头设备</label>
                <CustomSelect
                  v-model="selectedCameraId"
                  :options="cameraOptions"
                  placeholder="选择摄像头..."
                />
              </div>
              <div class="form-item">
                <label for="ip">IP 地址</label>
                <input id="ip" v-model="ipAddress" type="text" />
              </div>
              <div class="form-item">
                <label for="serial">图传串口</label>
                <input id="serial" v-model="serialPort" type="text" />
              </div>
            </div>
            <div class="settings-column">
              <div class="form-item">
                <label for="robot-type">机器人类型</label>
                <CustomSelect
                  v-model="selectedRobot"
                  :options="robotOptions"
                  placeholder="选择机器人..."
                />
              </div>
            </div>
          </div>
          <div class="modal-actions">
            <button class="modal-button-secondary" @click="isCrosshairSettingsVisible = true">
              自定义准星 (E)
            </button>
            <button class="modal-button-secondary" @click="handleReload">刷新界面</button>
            <button class="modal-button-primary" @click="connect">连接</button>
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

.modal-wide {
  width: 900px !important;
  max-width: 95vw;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.form-item label {
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
}
.form-item input {
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.04);
  color: #fff;
  border-radius: 6px;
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

.browse-btn:active {
  transform: scale(0.98);
}
</style>
