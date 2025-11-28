<template>
  <div class="settings-root">
    <!-- 固定标题区域 -->
    <div class="settings-header">
      <h1 class="settings-title">系统设置</h1>
      <p class="settings-subtitle">客户端配置与系统选项</p>
    </div>

    <!-- 可滚动内容区域 -->
    <div class="settings-container">
      <!-- 后端服务器设置 - 移到最前面 -->
      <div class="settings-section server-section">
        <div class="section-header">
          <div class="section-icon server">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
              <line x1="8" y1="21" x2="16" y2="21"></line>
              <line x1="12" y1="17" x2="12" y2="21"></line>
            </svg>
          </div>
          <div>
            <h3 class="section-title">后端服务器</h3>
            <p class="section-desc">AI 检测推理服务配置</p>
          </div>
        </div>

        <!-- Python 工程路径 -->
        <div class="config-card">
          <div class="config-label">
            <span class="label-text">Python 工程路径</span>
            <span class="label-hint">SharkVisionLiteServer 项目根目录</span>
          </div>
          <div class="path-input-group">
            <input
              id="python-path"
              v-model="pythonProjectPath"
              type="text"
              placeholder="c:\Users\Administrator\SharkVisionLiteServer"
              class="path-input"
            />
            <button class="browse-btn" @click="handleBrowsePythonPath">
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

        <!-- 服务器卡片网格 -->
        <div class="server-grid">
          <!-- FastAPI 检测服务器 -->
          <div class="server-card" :class="{ active: fastapiStatus === '运行中' }">
            <div class="server-card-header">
              <div class="server-icon-wrapper websocket">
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
                  <path
                    d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
                  ></path>
                </svg>
              </div>
              <span class="status-indicator" :class="fastapiStatusClass"></span>
            </div>
            <div class="server-card-body">
              <h4 class="server-name">FastAPI 服务器</h4>
              <p class="server-desc">WebSocket 通信 · HTTP/WS</p>
              <span class="status-text" :class="fastapiStatusClass">{{ fastapiStatus }}</span>
            </div>
            <div class="server-card-actions">
              <button
                class="action-btn start"
                :disabled="
                  fastapiStatus === '运行中' ||
                  fastapiStatus === '正在启动...' ||
                  pipeStatus !== '已停止'
                "
                @click="handleStartFastAPIServer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
              </button>
              <button
                class="action-btn stop"
                :disabled="fastapiStatus !== '运行中'"
                @click="handleStopFastAPIServer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="6" width="12" height="12" rx="2"></rect>
                </svg>
              </button>
            </div>
          </div>

          <!-- Named Pipe 服务器 -->
          <div class="server-card" :class="{ active: pipeStatus === '运行中' }">
            <div class="server-card-header">
              <div class="server-icon-wrapper pipe">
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
              <span class="status-indicator" :class="pipeStatusClass"></span>
            </div>
            <div class="server-card-body">
              <h4 class="server-name">Named Pipe 服务器</h4>
              <p class="server-desc">高性能本地通信 · IPC</p>
              <span class="status-text" :class="pipeStatusClass">{{ pipeStatus }}</span>
            </div>
            <div class="server-card-actions">
              <button
                class="action-btn start"
                :disabled="
                  pipeStatus === '运行中' ||
                  pipeStatus === '正在启动...' ||
                  fastapiStatus !== '已停止'
                "
                @click="handleStartPipeServer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
              </button>
              <button
                class="action-btn stop"
                :disabled="pipeStatus !== '运行中'"
                @click="handleStopPipeServer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="6" width="12" height="12" rx="2"></rect>
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div class="info-tip">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M12 16v-4"></path>
            <path d="M12 8h.01"></path>
          </svg>
          <span
            ><strong>WebSocket</strong> 适合网络通信，<strong>Named Pipe</strong>
            适合本地高性能场景</span
          >
        </div>
      </div>

      <!-- 连接设置 -->
      <!-- 网络配置 -->
      <div class="settings-section">
        <div class="section-header">
          <div class="section-icon network">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"
              ></path>
              <path
                d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"
              ></path>
              <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"></path>
              <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"></path>
            </svg>
          </div>
          <div>
            <h3 class="section-title">网络配置</h3>
            <p class="section-desc">机器人通信协议设置</p>
          </div>
        </div>

        <!-- 统一 IP 地址 -->
        <div class="config-card">
          <div class="config-label">
            <span class="label-text">机器人 IP 地址</span>
            <span class="label-hint">所有通信协议的统一目标地址</span>
          </div>
          <input
            id="robot-ip"
            v-model="robotHost"
            type="text"
            class="config-input"
            placeholder="192.168.12.1"
          />
        </div>

        <!-- 端口配置网格 -->
        <div class="form-grid">
          <div class="form-item">
            <label for="mqtt-port">MQTT 端口</label>
            <input id="mqtt-port" v-model="mqttPort" type="number" placeholder="3333" />
          </div>
          <div class="form-item">
            <label for="udp-port">UDP 端口</label>
            <input id="udp-port" v-model="udpPort" type="number" placeholder="3334" />
          </div>
        </div>

        <!-- 连接信息提示 -->
        <div class="info-tip">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          <div>
            <p class="tip-title">网络提示</p>
            <p class="tip-content">
              MQTT 用于接收比赛数据，UDP 用于发送控制命令。默认 IP: 192.168.12.1
            </p>
          </div>
        </div>
      </div>

      <!-- 窗口设置 -->
      <div class="settings-section">
        <div class="section-header">
          <div class="section-icon window">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
            </svg>
          </div>
          <div>
            <h3 class="section-title">窗口设置</h3>
            <p class="section-desc">显示与快捷键</p>
          </div>
        </div>
        <div class="toggle-item">
          <div class="toggle-info">
            <span class="toggle-label">F11 全屏切换</span>
            <span class="toggle-desc">按 F11 键快速切换全屏模式</span>
          </div>
          <label class="toggle-switch">
            <input v-model="isF11Enabled" type="checkbox" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <!-- 版本信息 -->
      <div class="settings-section">
        <div class="section-header">
          <div class="section-icon info">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
          </div>
          <div>
            <h3 class="section-title">版本信息</h3>
            <p class="section-desc">客户端运行环境</p>
          </div>
        </div>
        <Versions />
      </div>

      <!-- 危险操作区 -->
      <div class="settings-section danger-zone">
        <div class="section-header">
          <div class="section-icon danger">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
              ></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
          </div>
          <div>
            <h3 class="section-title danger">危险操作</h3>
            <p class="section-desc">请谨慎操作</p>
          </div>
        </div>
        <button class="exit-btn" @click="showExitConfirmation">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          退出客户端
        </button>
      </div>
    </div>

    <!-- 确认对话框 -->
    <ConfirmationDialog
      v-if="isExitDialogVisible"
      title="退出确认"
      message="确定退出自定义客户端吗？"
      @confirm="handleExitConfirm"
      @cancel="handleExitCancel"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onUnmounted } from 'vue'
import Versions from '../components/Versions.vue'
import ConfirmationDialog from '../components/ConfirmationDialog.vue'

const robotHost = ref<string>('192.168.12.1')
const mqttPort = ref<number>(3333)
const udpPort = ref<number>(3334)
const isExitDialogVisible = ref(false)
const isF11Enabled = ref(false)
const pythonProjectPath = ref('')

// 服务器状态
const fastapiStatus = ref('已停止')
const pipeStatus = ref('已停止')

// 清理函数
let cleanupFastAPIStatus: (() => void) | null = null
let cleanupPipeStatus: (() => void) | null = null

// 组件加载时自动获取保存的Python路径和服务器状态
onMounted(async () => {
  try {
    // 加载 Python 项目路径
    const savedPath = await window.api.getPythonProjectPath()
    if (savedPath) {
      pythonProjectPath.value = savedPath
      console.log('[Settings] 已加载保存的Python路径:', savedPath)
    }

    // 检查 FastAPI 服务器状态
    const detectionStatus = await window.api.detection.getStatus()
    if (detectionStatus.running) {
      fastapiStatus.value = '运行中'
    }

    // 检查 Pipe 服务器状态
    if (window.api.pipeServer) {
      const pipeServerStatus = await window.api.pipeServer.getStatus()
      if (pipeServerStatus.running) {
        pipeStatus.value = '运行中'
      }
    }

    // 监听 FastAPI 服务器状态变化
    if (window.api.onPythonServerStatus) {
      cleanupFastAPIStatus = window.api.onPythonServerStatus((status: string) => {
        console.log('[Settings] FastAPI 服务器状态变化:', status)
        if (status === 'running') {
          fastapiStatus.value = '运行中'
        } else if (status === 'stopped') {
          fastapiStatus.value = '已停止'
        }
      })
    }

    // 监听 Pipe 服务器状态变化
    if (window.api.pipeServer?.onStatusChanged) {
      cleanupPipeStatus = window.api.pipeServer.onStatusChanged((status: string) => {
        console.log('[Settings] Pipe 服务器状态变化:', status)
        if (status === 'running') {
          pipeStatus.value = '运行中'
        } else if (status === 'stopped') {
          pipeStatus.value = '已停止'
        } else if (status === 'starting') {
          pipeStatus.value = '正在启动...'
        } else if (status === 'error') {
          pipeStatus.value = '错误'
        }
      })
    }
  } catch (error) {
    console.error('[Settings] 初始化失败:', error)
  }
})

onUnmounted(() => {
  if (cleanupFastAPIStatus) cleanupFastAPIStatus()
  if (cleanupPipeStatus) cleanupPipeStatus()
})

const handleBrowsePythonPath = async (): Promise<void> => {
  const path = await window.api.selectDirectory()
  if (path) pythonProjectPath.value = path
}

// FastAPI 服务器状态样式
const fastapiStatusClass = computed(() => {
  const status = fastapiStatus.value
  if (status === '运行中') return 'status-success'
  if (status === '正在启动...') return 'status-loading'
  if (status.includes('失败') || status.includes('错误')) return 'status-error'
  return 'status-idle'
})

// Pipe 服务器状态样式
const pipeStatusClass = computed(() => {
  const status = pipeStatus.value
  if (status === '运行中') return 'status-success'
  if (status === '正在启动...') return 'status-loading'
  if (status.includes('失败') || status.includes('错误')) return 'status-error'
  return 'status-idle'
})

// 监听 F11 状态变化并同步到主进程
watch(
  isF11Enabled,
  (val) => {
    console.log('[Settings] F11 快捷键状态变更:', val)
    if (window.api?.setF11Shortcut) {
      window.api.setF11Shortcut(val)
      console.log('[Settings] 已发送 F11 状态到主进程')
    }
  },
  { immediate: true }
)

const showExitConfirmation = (): void => {
  isExitDialogVisible.value = true
}

const handleExitConfirm = (): void => {
  window.api.close()
  isExitDialogVisible.value = false
}

const handleExitCancel = (): void => {
  isExitDialogVisible.value = false
}

// FastAPI 服务器控制
async function handleStartFastAPIServer(): Promise<void> {
  if (!pythonProjectPath.value.trim()) {
    alert('请先配置 Python 工程路径')
    return
  }
  fastapiStatus.value = '正在启动...'
  try {
    const result = await window.api.startPythonServer(pythonProjectPath.value.trim())
    if (result.success) {
      fastapiStatus.value = '运行中'
    } else {
      fastapiStatus.value = '启动失败'
    }
  } catch (e) {
    fastapiStatus.value = '错误'
    console.error('[Settings] FastAPI 启动失败:', e)
  }
}

async function handleStopFastAPIServer(): Promise<void> {
  try {
    await window.api.detection.stopServer()
    fastapiStatus.value = '已停止'
  } catch (e) {
    console.error('[Settings] FastAPI 停止失败:', e)
  }
}

// Pipe 服务器控制
async function handleStartPipeServer(): Promise<void> {
  if (!pythonProjectPath.value.trim()) {
    alert('请先配置 Python 工程路径')
    return
  }
  if (!window.api.pipeServer) {
    alert('Pipe 服务器 API 不可用')
    return
  }
  pipeStatus.value = '正在启动...'
  try {
    const result = await window.api.pipeServer.start(pythonProjectPath.value.trim())
    if (result.success) {
      pipeStatus.value = '运行中'
    } else {
      pipeStatus.value = '启动失败'
    }
  } catch (e) {
    pipeStatus.value = '错误'
    console.error('[Settings] Pipe 服务器启动失败:', e)
  }
}

async function handleStopPipeServer(): Promise<void> {
  if (!window.api.pipeServer) return
  try {
    await window.api.pipeServer.stop()
    pipeStatus.value = '已停止'
  } catch (e) {
    console.error('[Settings] Pipe 服务器停止失败:', e)
  }
}
</script>

<style scoped>
.settings-root {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #0a0a0a 0%, #111 100%);
  color: #fff;
}

.settings-header {
  flex-shrink: 0;
  padding: 40px 60px 24px 60px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(10px);
}

.settings-container {
  flex: 1;
  overflow-y: auto;
  padding: 32px 60px 48px 60px;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.settings-container::-webkit-scrollbar {
  display: none;
}

.settings-title {
  font-size: 28px;
  font-weight: 700;
  margin: 0 0 6px 0;
  color: #fff;
  letter-spacing: -0.5px;
}

.settings-subtitle {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.45);
  margin: 0;
}

/* Section 通用样式 */
.settings-section {
  padding: 24px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  margin-bottom: 20px;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 20px;
}

.section-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.section-icon.server {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(147, 51, 234, 0.2));
  color: #60a5fa;
}

.section-icon.network {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(6, 182, 212, 0.2));
  color: #34d399;
}

.section-icon.window {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.2), rgba(245, 158, 11, 0.2));
  color: #fbbf24;
}

.section-icon.info {
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.2), rgba(139, 92, 246, 0.2));
  color: #818cf8;
}

.section-icon.danger {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.2));
  color: #f87171;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
  color: rgba(255, 255, 255, 0.95);
}

.section-title.danger {
  color: #f87171;
}

.section-desc {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
  margin: 2px 0 0 0;
}

/* 服务器区域特殊样式 */
.server-section {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.03), rgba(147, 51, 234, 0.03));
  border-color: rgba(59, 130, 246, 0.1);
}

/* 配置卡片 */
.config-card {
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  padding: 16px 20px;
  margin-bottom: 20px;
}

.config-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.label-text {
  font-size: 14px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
}

.label-hint {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
}

/* 路径输入组 */
.path-input-group {
  display: flex;
  gap: 10px;
}

.path-input {
  flex: 1;
  padding: 12px 16px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #fff;
  border-radius: 10px;
  font-size: 14px;
  transition: all 0.2s;
}

.path-input:focus {
  outline: none;
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(0, 0, 0, 0.6);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.path-input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}

.browse-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  border-radius: 10px;
  border: none;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.browse-btn:hover {
  background: linear-gradient(135deg, #60a5fa, #3b82f6);
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(59, 130, 246, 0.35);
}

/* 服务器卡片网格 */
.server-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.server-card {
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 14px;
  padding: 20px;
  transition: all 0.3s;
}

.server-card:hover {
  border-color: rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.4);
}

.server-card.active {
  border-color: rgba(34, 197, 94, 0.4);
  background: rgba(34, 197, 94, 0.05);
}

.server-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.server-icon-wrapper {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.server-icon-wrapper.websocket {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(37, 99, 235, 0.3));
  color: #60a5fa;
}

.server-icon-wrapper.pipe {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.2), rgba(245, 158, 11, 0.3));
  color: #fbbf24;
}

.status-indicator {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #6b7280;
}

.status-indicator.status-success {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.6);
  animation: pulse-green 2s infinite;
}

.status-indicator.status-loading {
  background: #f59e0b;
  animation: pulse-yellow 1s infinite;
}

.status-indicator.status-error {
  background: #ef4444;
}

.status-indicator.status-idle {
  background: #6b7280;
}

@keyframes pulse-green {
  0%,
  100% {
    box-shadow: 0 0 8px rgba(34, 197, 94, 0.6);
  }
  50% {
    box-shadow: 0 0 16px rgba(34, 197, 94, 0.8);
  }
}

@keyframes pulse-yellow {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.server-card-body {
  margin-bottom: 16px;
}

.server-name {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 4px 0;
  color: rgba(255, 255, 255, 0.95);
}

.server-desc {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
  margin: 0 0 10px 0;
}

.status-text {
  display: inline-block;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: 6px;
  background: rgba(107, 114, 128, 0.2);
  color: #9ca3af;
}

.status-text.status-success {
  background: rgba(34, 197, 94, 0.15);
  color: #4ade80;
}

.status-text.status-loading {
  background: rgba(245, 158, 11, 0.15);
  color: #fbbf24;
}

.status-text.status-error {
  background: rgba(239, 68, 68, 0.15);
  color: #f87171;
}

.server-card-actions {
  display: flex;
  gap: 10px;
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  border: none;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn.start {
  background: linear-gradient(135deg, #22c55e, #16a34a);
  color: white;
}

.action-btn.start:hover:not(:disabled) {
  background: linear-gradient(135deg, #4ade80, #22c55e);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.35);
}

.action-btn.stop {
  background: linear-gradient(135deg, #ef4444, #dc2626);
  color: white;
}

.action-btn.stop:hover:not(:disabled) {
  background: linear-gradient(135deg, #f87171, #ef4444);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.35);
}

.action-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  transform: none !important;
  box-shadow: none !important;
}

/* 信息提示 */
.info-tip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: rgba(99, 102, 241, 0.08);
  border: 1px solid rgba(99, 102, 241, 0.15);
  border-radius: 10px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
}

.info-tip svg {
  flex-shrink: 0;
  color: #818cf8;
}

.info-tip strong {
  color: #a5b4fc;
}

/* 表单网格 */
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-item label {
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
  font-weight: 500;
}

.form-item input {
  padding: 12px 16px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #fff;
  border-radius: 10px;
  font-size: 14px;
  transition: all 0.2s;
}

.form-item input:focus {
  outline: none;
  border-color: rgba(16, 185, 129, 0.5);
  background: rgba(0, 0, 0, 0.6);
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.1);
}

/* Toggle 开关 */
.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  transition: all 0.2s;
}

.toggle-item:hover {
  background: rgba(0, 0, 0, 0.3);
}

.toggle-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.toggle-label {
  font-size: 14px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
}

.toggle-desc {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
}

.toggle-switch {
  position: relative;
  width: 48px;
  height: 26px;
  cursor: pointer;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 13px;
  transition: all 0.3s;
}

.toggle-slider::before {
  content: '';
  position: absolute;
  width: 20px;
  height: 20px;
  left: 3px;
  bottom: 3px;
  background: white;
  border-radius: 50%;
  transition: all 0.3s;
}

.toggle-switch input:checked + .toggle-slider {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
}

.toggle-switch input:checked + .toggle-slider::before {
  transform: translateX(22px);
}

/* 危险区域 */
.danger-zone {
  border-color: rgba(239, 68, 68, 0.15);
  background: rgba(239, 68, 68, 0.03);
}

.exit-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 14px 28px;
  border-radius: 12px;
  border: none;
  background: linear-gradient(135deg, #dc2626, #b91c1c);
  color: white;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.exit-btn:hover {
  background: linear-gradient(135deg, #ef4444, #dc2626);
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(220, 38, 38, 0.4);
}

.exit-btn:active {
  transform: translateY(0);
}

/* 响应式 */
@media (max-width: 900px) {
  .settings-header,
  .settings-container {
    padding-left: 32px;
    padding-right: 32px;
  }

  .server-grid,
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
