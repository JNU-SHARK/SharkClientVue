<!-- filepath: e:\desktop\SharkClientVue\shark_client_vue\src\renderer\src\views\Debug.vue -->
<script setup lang="ts">
import { logStore } from '../store/log'
</script>

<template>
  <div class="debug-container">
    <h2>调试信息</h2>
    <p>这里会显示应用运行期间所有的 console.log, .warn, .error 输出。</p>
    <div class="log-area">
      <div v-for="(log, index) in logStore.logs" :key="index" :class="['log-entry', `log-${log.type}`]">
        <span class="timestamp">{{ log.timestamp }}</span>
        <pre class="message">{{ log.message }}</pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.debug-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.log-area {
  flex-grow: 1;
  background-color: rgba(10, 12, 15, 0.8);
  border-radius: 8px;
  padding: 16px;
  overflow-y: auto;
  font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  font-size: 13px;
}

.log-entry {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.log-entry:first-child {
  padding-top: 0;
}

.timestamp {
  color: #6b7280; /* gray-500 */
  flex-shrink: 0;
}

.message {
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0;
}

.log-log .message {
  color: #d1d5db; /* gray-300 */
}

.log-warn .message {
  color: #facc15; /* yellow-400 */
}

.log-error .message {
  color: #f87171; /* red-400 */
}
</style>