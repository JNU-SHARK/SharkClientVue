<script setup lang="ts">
import { ref } from 'vue'

const strategyCode = ref('// 默认策略: 前进并扫描\nrobot.move(50);\nrobot.scan(90);\n')
const feedback = ref<string | null>(null)
const isLoading = ref(false)

async function applyStrategy() {
  isLoading.value = true
  feedback.value = null
  try {
    const res = await window.api.invokeRobot('setStrategy', strategyCode.value)
    if (res.ok) {
      feedback.value = `成功: ${res.message}`
    } else {
      feedback.value = `失败: ${res.error}`
    }
  } catch (error) {
    feedback.value = `RPC 错误: ${(error as Error).message}`
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div>
    <h2>Strategy</h2>
    <p>策略编辑与下发</p>
    <textarea v-model="strategyCode" class="strategy-editor"></textarea>
    <div class="actions">
      <button @click="applyStrategy" :disabled="isLoading" class="action-btn">
        {{ isLoading ? '下发中...' : '应用策略' }}
      </button>
      <p v-if="feedback" class="feedback">{{ feedback }}</p>
    </div>
  </div>
</template>

<style scoped>
.strategy-editor {
  width: 100%;
  height: 300px;
  margin-top: 1.5rem;
  background: var(--ev-c-black-mute);
  border: 1px solid var(--ev-c-gray-3);
  color: var(--color-text);
  padding: 1rem;
  border-radius: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono',
    'Courier New', monospace;
  font-size: 14px;
}
.actions {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  gap: 1rem;
}
.action-btn {
  padding: 8px 16px;
  border-radius: 6px;
  background-color: #2563eb;
  color: white;
  border: none;
  cursor: pointer;
}
.action-btn:disabled {
  opacity: 0.5;
}
.feedback {
  color: var(--ev-c-text-2);
}
</style>
