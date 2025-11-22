<template>
  <div class="settings-root">
    <!-- 固定标题区域 -->
    <div class="settings-header">
      <h1 class="settings-title">系统设置</h1>
      <p class="settings-subtitle">客户端配置与系统选项</p>
    </div>

    <!-- 可滚动内容区域 -->
    <div class="settings-container">
      <!-- 窗口设置 -->
      <div class="settings-section">
        <h3 class="section-title">窗口设置</h3>
        <div class="checkbox-item">
          <input type="checkbox" id="f11-toggle" v-model="isF11Enabled" />
          <label for="f11-toggle">启用 F11 全屏切换快捷键</label>
        </div>
      </div>

      <!-- 连接设置 -->
      <div class="settings-section">
        <h3 class="section-title">连接设置</h3>
        <div class="form-group">
          <div class="form-item">
            <label for="host">机器人主机</label>
            <input type="text" id="host" v-model="robotHost" placeholder="192.168.1.100" />
          </div>
          <div class="form-item">
            <label for="port">遥测端口</label>
            <input type="number" id="port" v-model="telemetryPort" placeholder="8001" />
          </div>
        </div>
      </div>

      <!-- 后端服务器设置 -->
      <div class="settings-section">
        <h3 class="section-title">后端服务器</h3>
        <div class="info-box">
          <p style="margin: 0 0 8px 0; color: rgba(255, 255, 255, 0.7);">
            <strong>说明：</strong>请指定 SharkVisionLiteServer 项目的根目录
          </p>
          <p style="margin: 0; font-size: 12px; color: rgba(255, 255, 255, 0.5);">
            推荐路径：<code style="background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 3px;">c:\Users\Administrator\SharkVisionLiteServer</code>
          </p>
        </div>
        <div class="form-group">
          <label for="python-path">Python 工程路径</label>
          <div class="path-input-group">
            <input
              type="text"
              id="python-path"
              v-model="pythonProjectPath"
              placeholder="例如: c:\Users\Administrator\SharkVisionLiteServer"
            />
            <button class="browse-btn" @click="handleBrowsePythonPath">浏览</button>
          </div>
        </div>
        <div class="server-control-row">
          <button class="server-btn" @click="handleStartPythonServer">启动服务器</button>
          <span
            v-if="serverStatus"
            class="status-badge status-badge-with-dot"
            :class="serverStatusClass"
          >
            {{ serverStatus }}
          </span>
        </div>
      </div>

      <!-- 版本信息 -->
      <div class="settings-section">
        <h3 class="section-title">客户端版本</h3>
        <Versions />
      </div>

      <!-- 危险操作区 -->
      <div class="settings-section danger-zone">
        <h3 class="section-title danger">危险操作</h3>
        <button @click="showExitConfirmation" class="exit-btn">退出客户端</button>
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
import { ref, watch, computed, onMounted } from 'vue'
import Versions from '../components/Versions.vue'
import ConfirmationDialog from '../components/ConfirmationDialog.vue'

const robotHost = ref<string>('192.168.1.100')
const telemetryPort = ref<number>(8001)
const isExitDialogVisible = ref(false)
const isF11Enabled = ref(false)
const pythonProjectPath = ref('')
const serverStatus = ref('')

// 组件加载时自动获取保存的Python路径
onMounted(async () => {
  try {
    const savedPath = await window.api.getPythonProjectPath()
    if (savedPath) {
      pythonProjectPath.value = savedPath
      console.log('[Settings] 已加载保存的Python路径:', savedPath)
    }
  } catch (error) {
    console.error('[Settings] 加载Python路径失败:', error)
  }
})

const handleBrowsePythonPath = async (): Promise<void> => {
  const path = await window.api.selectDirectory()
  if (path) pythonProjectPath.value = path
}

const serverStatusClass = computed(() => {
  const status = serverStatus.value
  if (status.includes('已启动')) return 'status-success'
  if (status.includes('正在启动')) return 'status-loading'
  if (status.includes('失败') || status.includes('错误')) return 'status-error'
  return 'status-warning'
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

const showExitConfirmation = () => {
  isExitDialogVisible.value = true
}

const handleExitConfirm = () => {
  window.api.close()
  isExitDialogVisible.value = false
}

const handleExitCancel = () => {
  isExitDialogVisible.value = false
}

async function handleStartPythonServer() {
  if (!pythonProjectPath.value.trim()) {
    serverStatus.value = '请输入有效的工程路径'
    return
  }
  serverStatus.value = '正在启动...'
  try {
    const result = await window.api.startPythonServer(pythonProjectPath.value.trim())
    if (result.success) {
      serverStatus.value = '服务器已启动'
    } else {
      serverStatus.value = '启动失败'
    }
  } catch (e) {
    serverStatus.value = '启动失败: ' + (e instanceof Error ? e.message : String(e))
  }
}
</script>

<style scoped>
.settings-root {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #000;
  color: #fff;
}

.settings-root::-webkit-scrollbar {
  display: none; /* Chrome/Safari/Opera */
}

.settings-header {
  flex-shrink: 0;
  padding: 40px 60px 20px 60px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  background: #000;
}

.settings-container {
  flex: 1;
  overflow-y: auto;
  padding: 32px 60px 40px 60px;
  /* 隐藏滚动条但保留滚动功能 */
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE/Edge */
}

.settings-container::-webkit-scrollbar {
  display: none; /* Chrome/Safari/Opera */
}

.settings-title {
  font-size: 32px;
  font-weight: 700;
  margin: 0 0 8px 0;
  color: #fff;
}

.settings-subtitle {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.5);
  margin: 0;
}

.settings-section {
  padding: 24px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  margin-bottom: 24px;
}

.settings-section:last-child {
  margin-bottom: 0;
}

.section-title {
  font-size: 18px;
  font-weight: 600;
  margin: 0 0 16px 0;
  color: rgba(255, 255, 255, 0.9);
}

.section-title.danger {
  color: #ff6b6b;
}

.form-group {
  display: grid;
  grid-template-columns: 1fr 1fr;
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
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #fff;
  border-radius: 6px;
  font-size: 14px;
  transition: all 0.2s;
}

.form-item input:focus {
  outline: none;
  border-color: rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.6);
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 8px;
  transition: background 0.2s;
}

.checkbox-item:hover {
  background: rgba(0, 0, 0, 0.3);
}

.checkbox-item input[type='checkbox'] {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.checkbox-item label {
  color: rgba(255, 255, 255, 0.8);
  font-size: 14px;
  cursor: pointer;
  user-select: none;
}

.danger-zone {
  border-color: rgba(255, 107, 107, 0.2);
  background: rgba(255, 107, 107, 0.05);
}

.exit-btn {
  padding: 12px 24px;
  border-radius: 8px;
  border: none;
  background-color: #c53030;
  color: white;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(197, 48, 48, 0.3);
}

.exit-btn:hover {
  background-color: #9b2c2c;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(197, 48, 48, 0.4);
}

.exit-btn:active {
  transform: translateY(0);
}

.server-btn {
  padding: 10px 20px;
  border-radius: 6px;
  border: none;
  background-color: #007bff;
  color: white;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(0, 123, 255, 0.3);
}

.server-btn:hover {
  background-color: #0056b3;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0, 123, 255, 0.4);
}

.server-btn:active {
  transform: translateY(0);
}

/* 路径输入框组样式 */
.path-input-group {
  display: flex;
  gap: 8px;
  align-items: stretch;
}

.path-input-group input {
  flex: 1;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #fff;
  border-radius: 6px;
  font-size: 14px;
  transition: all 0.2s;
}

.path-input-group input:focus {
  outline: none;
  border-color: rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.6);
}

.browse-btn {
  padding: 10px 20px;
  border-radius: 6px;
  border: none;
  background-color: #3b82f6;
  color: white;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  white-space: nowrap;
}

.browse-btn:hover {
  background-color: #2563eb;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
}

.browse-btn:active {
  transform: translateY(0);
}

/* 服务器控制行样式 */
.server-control-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}

/* 信息框样式 */
.info-box {
  padding: 12px 16px;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 8px;
  margin-bottom: 16px;
}

.server-status {
  margin-top: 8px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.7);
}
</style>
