<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed, onActivated, onDeactivated } from 'vue'
import HudPanel from '../components/HudPanel.vue' // 导入新组件

const isSettingsVisible = ref(false)
const ipAddress = ref('192.168.1.10')
const serialPort = ref('COM3')
const isF11Enabled = ref(false)
const robotTypes = ref<string[]>([])
const selectedRobot = ref('')
const videoEl = ref<HTMLVideoElement | null>(null)
const videoStatus = ref('正在初始化...')
const cameraStatus = ref('初始化...')
const areHudsLocked = ref(true)
const hintText = ref('按 P 键打开设置')

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key.toLowerCase() === 'p') {
    isSettingsVisible.value = !isSettingsVisible.value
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

// --- 修改: 简化为停止视频文件播放 ---
const stopVideo = () => {
  if (videoEl.value) {
    videoEl.value.pause()
    videoEl.value.src = ''
  }
  console.log('视频已停止。')
}
// --- 结束 ---

// --- 修改: 改为加载并播放 public 目录下的视频文件 ---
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
// --- 结束 ---

// --- 新增: 使用 keep-alive 的生命周期钩子 ---
onActivated(() => {
  console.log('Dashboard component activated. Reloading video.')
  loadVideo()
})

onDeactivated(() => {
  console.log('Dashboard component deactivated. Stopping video.')
  stopVideo()
})
// --- 结束 ---

onMounted(async () => {
  // loadVideo() // 从 onMounted 中移除，因为它现在由 onActivated 处理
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
  stopVideo() // 同样在最终卸载时停止视频
})

watch(isF11Enabled, (val) => {
  if (window.api?.setF11Shortcut) window.api.setF11Shortcut(val)
})
</script>

<template>
  <div class="dashboard-root">
    <main class="video-stream-area">
      <video ref="videoEl" class="video-stream" autoplay playsinline muted loop></video>
      <div v-if="videoStatus" class="video-status-overlay">{{ videoStatus }}</div>
      <div class="hint">{{ hintText }}</div>
    </main>

    <div class="hud-wrapper hud-top-right">
      <HudPanel
        title="队伍状态 (6)"
        :team="selectedTeam"
        :locked="areHudsLocked"
      >
        <div class="status-row">
          <span>在线:</span>
          <span class="value">6</span>
        </div>
        <div class="status-row">
          <span>待命:</span>
          <span class="value">1</span>
        </div>
      </HudPanel>
    </div>

    <div class="hud-wrapper hud-bottom-left">
      <HudPanel title="模块状态" :team="selectedTeam" :locked="areHudsLocked">
        <div class="small-body">
          <div class="status-row"><span>相机:</span> <span class="value status-ok">{{ cameraStatus }}</span></div>
          <div class="status-row"><span>通信:</span> <span class="value status-ok">良好</span></div>
          <div class="status-row"><span>电源:</span> <span class="value">84%</span></div>
        </div>
      </HudPanel>
    </div>

    <div class="hud-wrapper hud-bottom-right">
      <HudPanel title="队伍血量" :team="selectedTeam" :locked="areHudsLocked">
        <div class="small-body">
          <div class="hp-row"><span class="hp-label">红队A:</span><span class="hp-value">88%</span></div>
          <div class="hp-row"><span class="hp-label">红队B:</span><span class="hp-value">76%</span></div>
        </div>
      </HudPanel>
    </div>

    <!-- 参数设置模态窗口（按P弹出） -->
    <Transition name="win11-modal">
      <div v-if="isSettingsVisible" class="settings-modal-backdrop" @click="isSettingsVisible = false">
        <div class="settings-modal-content" @click.stop>
          <button class="close-btn" @click="isSettingsVisible = false" title="Close">×</button>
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
                  <option v-for="robot in robotTypes" :key="robot" :value="robot">{{ robot }}</option>
                </select>
              </div>
              <div class="checkbox-item">
                <input type="checkbox" id="f11-toggle" v-model="isF11Enabled" />
                <label for="f11-toggle">启用 F11 窗口模式</label>
              </div>
              <div class="checkbox-item">
                <input type="checkbox" id="lock-huds" v-model="areHudsLocked" />
                <label for="lock-huds">锁定状态栏悬浮位置</label>
              </div>
            </div>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 8px">
            <button class="secondary-btn" @click="reloadUI">刷新界面</button>
            <button class="connect-btn" @click="loadVideo">重新加载</button>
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

/* 定位包装器样式 */
.hud-wrapper {
  position: absolute;
  z-index: 60;
}
.hud-top-right {
  top: 18px;
  right: 18px;
  width: 280px;
}
.hud-bottom-left {
  left: 28px;
  bottom: 26px;
  width: 220px;
}
.hud-bottom-right {
  right: 28px;
  bottom: 26px;
  width: 220px;
}

/* HUD 内部内容样式 */
.small-body {
  font-size: 13px;
}
.status-row {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.status-row:last-child {
  border-bottom: none;
}
.status-row .value {
  font-weight: 500;
  color: #fff;
}
.status-row .status-ok {
  color: #4ade80; /* green-400 */
}
.hp-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 0;
}
.hp-label {
  color: rgba(255, 255, 255, 0.7);
}
.hp-value {
  font-weight: 700;
}
:deep(.team-red) .hp-value {
  color: #f87171; /* red-400 */
}
:deep(.team-blue) .hp-value {
  color: #60a5fa; /* blue-400 */
}

/* 设置弹窗 */
.settings-modal-backdrop {
  position: absolute;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(12px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 120;
}
.settings-modal-content {
  width: 540px;
  background-color: rgba(25, 28, 38, 0.28);
  backdrop-filter: blur(28px) saturate(1.1);
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  padding: 20px;
  position: relative;
  z-index: 130;
}
.close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  cursor: pointer;
}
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
.connect-btn {
  padding: 8px 14px;
  border-radius: 8px;
  border: none;
  background: #2563eb;
  color: white;
  cursor: pointer;
}
.secondary-btn {
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: background-color 0.2s;
}
.secondary-btn:hover {
  background: rgba(255, 255, 255, 0.1);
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
