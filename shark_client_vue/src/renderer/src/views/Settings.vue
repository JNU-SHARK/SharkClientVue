<template>
  <div>
    <h2>Settings</h2>
    <p>客户端与连接设置</p>
    <div class="settings-group">
      <h3>连接设置</h3>
      <div class="form-item">
        <label for="host">机器人主机</label>
        <input type="text" id="host" v-model="robotHost" />
      </div>
      <div class="form-item">
        <label for="port">遥测端口</label>
        <input type="number" id="port" v-model="telemetryPort" />
      </div>
    </div>

    <div class="settings-group">
      <h3>客户端版本</h3>
      <Versions />
    </div>

    <!-- 退出按钮 -->
    <div class="settings-group danger-zone">
      <button @click="showExitConfirmation" class="exit-btn">退出客户端</button>
    </div>

    <!-- 自定义确认对话框 -->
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
import { ref } from 'vue'
import Versions from '../components/Versions.vue'
import ConfirmationDialog from '../components/ConfirmationDialog.vue' // 导入自定义对话框组件

const robotHost = ref<string>('192.168.1.100')
const telemetryPort = ref<number>(8001)
const isExitDialogVisible = ref(false) // 控制对话框的显示状态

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
</script>

<style scoped>
.settings-group {
  margin-top: 2rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--ev-c-gray-3);
}
.form-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 1rem;
}
label {
  width: 100px;
  color: var(--ev-c-text-2);
}
input {
  padding: 8px 12px;
  background: var(--ev-c-black-mute);
  border: 1px solid var(--ev-c-gray-3);
  color: var(--color-text);
  border-radius: 6px;
}

.danger-zone {
  border-bottom: none;
  margin-top: 2rem;
}

.exit-btn {
  padding: 10px 20px;
  border-radius: 6px;
  border: none;
  background-color: #c53030;
  color: white;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.2s;
}

.exit-btn:hover {
  background-color: #9b2c2c;
}
</style>
