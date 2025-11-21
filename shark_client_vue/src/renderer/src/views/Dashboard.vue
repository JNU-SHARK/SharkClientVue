<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed, onActivated, onDeactivated } from 'vue'
import Peer from 'simple-peer'
import HudPanel from '../components/HudPanel.vue'

const isSettingsVisible = ref(false)
const ipAddress = ref('192.168.1.10')
const serialPort = ref('COM3')
const isF11Enabled = ref(false)
const robotTypes = ref<string[]>([])
const selectedRobot = ref('')
const videoEl = ref<HTMLVideoElement | null>(null)
const videoStatus = ref('正在初始化...')
const cameraStatus = ref('初始化...')
const hintText = ref('按 P 键打开设置 | 按 C 键连接')

// --- WebRTC State ---
let localStream: MediaStream | null = null
let peer1: Peer.Instance | null = null
let peer2: Peer.Instance | null = null

// --- 模拟：枪口热量（用于显示环形进度条） ---
const muzzleHeat = ref(0)
const MAX_MUZZLE_HEAT = 100
let _heatTimer: number | null = null

const heatPercent = computed(() =>
  Math.max(0, Math.min(1, (muzzleHeat.value || 0) / MAX_MUZZLE_HEAT))
)

// 颜色从绿 (#22c55e) 到红 (#ef4444) 线性插值
const ringColor = computed(() => {
  const t = heatPercent.value
  const r = Math.round(34 + (239 - 34) * t)
  const g = Math.round(197 + (68 - 197) * t)
  const b = Math.round(94 + (68 - 94) * t)
  return `rgb(${r}, ${g}, ${b})`
})

function startHeatSimulation() {
  const start = performance.now()
  if (_heatTimer != null) return
  // 使用正弦波产生平滑的示意热量（周期约为 ~6s）
  _heatTimer = window.setInterval(() => {
    const t = (performance.now() - start) / 1000
    // 在 0..MAX_MUZZLE_HEAT 之间平滑摆动
    muzzleHeat.value = ((Math.sin(t * ((Math.PI * 2) / 6)) + 1) / 2) * MAX_MUZZLE_HEAT
  }, 100)
}

function stopHeatSimulation() {
  if (_heatTimer != null) {
    clearInterval(_heatTimer)
    _heatTimer = null
  }
}

// 环形参数（与模板中 SVG 半径保持一致）
// 将尺寸放大以和准星十字线对齐
const RING_R = 36
const ringCircumference = 2 * Math.PI * RING_R

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key.toLowerCase() === 'p') {
    isSettingsVisible.value = !isSettingsVisible.value
  }
  // --- New: 'c' key to connect ---
  if (event.key.toLowerCase() === 'c') {
    initiateWebRTC()
  }
}

const selectedTeam = computed<'red' | 'blue' | null>(() => {
  const v = selectedRobot.value || ''
  if (v.includes('红') || v.includes('红色')) return 'red'
  if (v.includes('蓝') || v.includes('蓝色')) return 'blue'
  return null
})

const reloadUI = () => {
  if (window.api?.reload) {
    window.api.reload()
  }
}

const stopVideo = () => {
  if (videoEl.value) {
    videoEl.value.pause()
    videoEl.value.src = ''
  }
  console.log('视频已停止。')
}

const loadVideo = async () => {
  console.log('尝试加载视频文件...')
  videoStatus.value = '正在加载...'
  cameraStatus.value = '加载中...'
  const video = videoEl.value
  if (!video) {
    const errorMsg = '错误: Video 元素渲染失败'
    videoStatus.value = errorMsg
    cameraStatus.value = '错误'
    return
  }
  try {
    video.src = 'app://test.mp4'
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('视频播放超时')), 5000)
      video.onplaying = () => {
        clearTimeout(timeout)
        resolve()
      }
      video.onerror = () => {
        clearTimeout(timeout)
        reject(new Error('视频文件加载或播放失败'))
      }
    })
    console.log('视频已成功开始播放。')
    videoStatus.value = ''
    cameraStatus.value = '正常 (测试视频)'
  } catch (error: any) {
    console.error('加载视频失败:', error)
    videoStatus.value = `错误: ${error.message}`
    cameraStatus.value = '错误'
  } finally {
    isSettingsVisible.value = false
  }
}

async function startLocalMedia() {
  try {
    videoStatus.value = '请求摄像头权限...'
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false
    })
    cameraStatus.value = '摄像头已激活'
    videoStatus.value = '本地视频流就绪'
    return localStream
  } catch (err) {
    console.error('摄像头访问失败:', err)
    cameraStatus.value = '摄像头错误'
    videoStatus.value = '摄像头访问失败，请检查权限。'
    throw err
  }
}

function destroyPeers() {
  if (peer1) {
    peer1.destroy()
    peer1 = null
  }
  if (peer2) {
    peer2.destroy()
    peer2 = null
  }
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop())
    localStream = null
  }
  if (videoEl.value) {
    videoEl.value.srcObject = null
  }
  console.log('WebRTC 连接已断开。')
  videoStatus.value = '连接已断开'
  cameraStatus.value = '未连接'
}

async function initiateWebRTC() {
  destroyPeers()
  videoStatus.value = '正在启动 WebRTC...'

  try {
    const stream = await startLocalMedia()

    // Peer 1 (Initiator - sends the stream)
    peer1 = new Peer({ initiator: true, stream: stream })

    // Peer 2 (Receiver)
    peer2 = new Peer()

    peer1.on('signal', (data) => {
      // In a real app, this signal data would be sent to the other peer via a server
      peer2?.signal(data)
    })

    peer2.on('signal', (data) => {
      // And vice-versa
      peer1?.signal(data)
    })

    peer2.on('stream', (remoteStream) => {
      // Got remote video stream, now showing it in a video tag
      if (videoEl.value) {
        videoEl.value.srcObject = remoteStream
        videoEl.value.play()
        videoStatus.value = '' // Clear status on successful playback
        cameraStatus.value = 'WebRTC 连接成功'
      }
    })

    peer1.on('error', (err) => console.error('Peer1 error:', err))
    peer2.on('error', (err) => console.error('Peer2 error:', err))
  } catch (error) {
    console.error('WebRTC 初始化失败:', error)
  }
}

onActivated(() => {
  console.log('Dashboard component activated.')
  startHeatSimulation()
})

onDeactivated(() => {
  console.log('Dashboard component deactivated. Stopping WebRTC.')
  destroyPeers()
  stopHeatSimulation()
})

onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown)
  try {
    if (window.api?.getRobotTypes) {
      robotTypes.value = await window.api.getRobotTypes()
      if (robotTypes.value.length > 0) selectedRobot.value = robotTypes.value[0]
    }
  } catch (e) {
    console.warn('无法加载机器人类型', e)
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
  destroyPeers()
  stopHeatSimulation()
})

watch(isF11Enabled, (val) => {
  if (window.api?.setF11Shortcut) window.api.setF11Shortcut(val)
})
</script>

<template>
  <div class="dashboard-root">
    <main class="video-stream-area">
      <video ref="videoEl" class="video-stream" autoplay playsinline muted></video>
      <div v-if="videoStatus" class="video-status-overlay">{{ videoStatus }}</div>

      <!-- 准星（带环形热量进度） -->
      <div class="crosshair">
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
      </div>

      <div class="hint">{{ hintText }}</div>
    </main>

    <HudPanel
      title="模块状态"
      :team="selectedTeam"
      :initial-style="{ bottom: '26px', left: '28px', width: '320px' }"
    >
      <div class="small-body">
        <div class="status-row">
          <span>相机:</span> <span class="value status-ok">{{ cameraStatus }}</span>
        </div>
        <div class="status-row"><span>通信:</span> <span class="value status-ok">良好</span></div>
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
          <button class="modal-close-btn" @click="isSettingsVisible = false" title="Close">
            ×
          </button>
          <h3>参数设置</h3>
          <div class="settings-grid">
            <div class="settings-column">
              <div class="form-item">
                <label for="ip">IP 地址</label>
                <input id="ip" type="text" v-model="ipAddress" />
              </div>
              <div class="form-item">
                <label for="serial">图传串口</label>
                <input id="serial" type="text" v-model="serialPort" />
              </div>
            </div>
            <div class="settings-column">
              <div class="form-item">
                <label for="robot-type">机器人类型</label>
                <select id="robot-type" v-model="selectedRobot" class="select-box">
                  <option v-for="robot in robotTypes" :key="robot" :value="robot">
                    {{ robot }}
                  </option>
                </select>
              </div>
              <div class="checkbox-item">
                <input type="checkbox" id="f11-toggle" v-model="isF11Enabled" />
                <label for="f11-toggle">启用 F11 窗口模式</label>
              </div>
            </div>
          </div>
          <div class="modal-actions">
            <button class="modal-button-secondary" @click="reloadUI">刷新界面</button>
            <button class="modal-button-primary" @click="initiateWebRTC">连接</button>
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
  .crosshair {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 56px;
    height: 56px;
    z-index: 60;
    pointer-events: none;
  }

  .crosshair-ring {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 0; /* 放在下层 */
  }

  .crosshair .ring {
    transform: rotate(-90deg);
    transform-origin: 28px 28px;
    transition:
      stroke-dashoffset 0.25s cubic-bezier(0.4, 0, 0.2, 1),
      stroke 0.2s;
  }

  .crosshair::before,
  .crosshair::after {
    content: '';
    position: absolute;
    background-color: rgba(0, 255, 13, 0.9);
    box-shadow: 0 0 6px rgba(0, 255, 13, 0.45);
    z-index: 2; /* 线在上层 */
  }

  .crosshair::before {
    top: 50%;
    left: 0;
    width: 100%;
    height: 3px; /* 稍微加粗 */
    transform: translateY(-50%);
  }

  .crosshair::after {
    top: 0;
    left: 50%;
    width: 3px; /* 稍微加粗 */
    height: 100%;
    transform: translateX(-50%);
  }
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
  width: 80px;
  height: 80px;
  z-index: 10;
  pointer-events: none; /* 确保准星不会捕获鼠标事件 */
}

.crosshair-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0; /* 放在下层 */
}

.crosshair .ring {
  transform: rotate(90deg) scaleX(-1);
  transform-origin: 40px 40px;
  transition:
    stroke-dashoffset 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    stroke 0.2s;
}

.crosshair::before,
.crosshair::after {
  content: '';
  position: absolute;
  background-color: rgba(0, 255, 13, 0.85);
  box-shadow: 0 0 5px rgba(0, 255, 13, 0.4);
  z-index: 2; /* 线在上层 */
}

/* 水平线 */
.crosshair::before {
  top: 50%;
  left: 50%;
  width: 24px;
  height: 2px;
  transform: translate(-50%, -50%);
}

/* 垂直线 */
.crosshair::after {
  top: 50%;
  left: 50%;
  width: 2px;
  height: 24px;
  transform: translate(-50%, -50%);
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
.form-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.form-item label {
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
}
.form-item input,
.select-box {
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
</style>
