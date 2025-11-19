<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import type { RobotTelemetry } from '../../../preload/index.d'
import PrimeWorker from '../workers/prime.worker.ts?worker' // 导入新的 Worker

const telemetry = ref<RobotTelemetry | null>(null)
let cleanupListener: (() => void) | null = null

onMounted(() => {
  cleanupListener = window.api.onTelemetry((data) => {
    telemetry.value = data
  })
})

onUnmounted(() => {
  if (cleanupListener) {
    cleanupListener()
  }
})

const calculationLimit = ref(500000)
const result = ref('等待计算...')
const isCalculating = ref(false)
let worker: Worker | null = null

const startCalculation = () => {
  if (isCalculating.value) return

  // --- 修改: 使用 Vite 的 ?worker 后缀来创建 Worker ---
  worker = new PrimeWorker()
  // --- 结束 ---
  isCalculating.value = true
  result.value = '正在计算中...'

  // Handle messages received from the worker
  worker.onmessage = (e) => {
    const { task, result: workerResult, duration } = e.data
    if (task === 'calculationComplete') {
      result.value = `${workerResult} \n计算耗时: ${duration} ms`
      isCalculating.value = false
      // Demo: Pass the result to the main process via preload API
      if (window.api?.logWorkerMessage) {
        window.api.logWorkerMessage(result.value)
      }
      terminateWorker()
    }
  }

  worker.onerror = (e) => {
    console.error('[Telemetry] Worker error:', e)
    result.value = `Worker 发生错误: ${e.message}`
    isCalculating.value = false
    terminateWorker()
  }

  // Send data to the worker to start the task
  worker.postMessage({
    task: 'calculatePrimes',
    payload: calculationLimit.value
  })
}

const terminateWorker = () => {
  if (worker) {
    worker.terminate()
    worker = null
  }
}

onUnmounted(() => {
  // Ensure worker is terminated when the component is unmounted
  terminateWorker()
})
</script>

<template>
  <div>
    <h2>多线程加速 (Web Worker)</h2>
    <p>点击按钮将在后台线程中进行一个密集的计算任务（寻找素数），而不会冻结 UI 界面。</p>
    <div class="controls">
      <div class="form-item">
        <label for="limit">计算上限</label>
        <input id="limit" type="number" v-model="calculationLimit" />
      </div>
      <button @click="startCalculation" :disabled="isCalculating" class="action-btn">
        {{ isCalculating ? '正在计算...' : '开始后台计算' }}
      </button>
    </div>
    <div class="result-area">
      <h3>计算结果:</h3>
      <pre>{{ result }}</pre>
    </div>
    <h2>Telemetry</h2>
    <p>机器人实时遥测数据</p>
    <div v-if="telemetry" class="telemetry-grid">
      <div class="card">
        <h4>电量</h4>
        <div class="value">{{ telemetry.battery }}<span>%</span></div>
      </div>
      <div class="card">
        <h4>位置 (X, Y)</h4>
        <div class="value small">{{ telemetry.x }}, {{ telemetry.y }}</div>
      </div>
      <div class="card">
        <h4>朝向</h4>
        <div class="value">{{ telemetry.heading }}<span>°</span></div>
      </div>
      <div class="card">
        <h4>时间戳</h4>
        <div class="value small">{{ new Date(telemetry.timestamp).toLocaleTimeString() }}</div>
      </div>
    </div>
    <div v-else class="placeholder">等待遥测数据...</div>
  </div>
</template>

<style scoped>
.controls {
  display: flex;
  align-items: flex-end;
  gap: 1rem;
  margin-top: 1.5rem;
}
.form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.form-item label {
  font-size: 14px;
  color: var(--ev-c-text-2);
}
.form-item input {
  padding: 8px 12px;
  background: var(--ev-c-black-mute);
  border: 1px solid var(--ev-c-gray-3);
  color: var(--color-text);
  border-radius: 6px;
  width: 150px;
}
.action-btn {
  padding: 8px 16px;
  border-radius: 6px;
  background-color: var(--ev-button-alt-bg);
  color: var(--ev-button-alt-text);
  border: 1px solid var(--ev-button-alt-border);
  cursor: pointer;
  height: 38px;
}
.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.result-area {
  margin-top: 1.5rem;
}
pre {
  margin-top: 1rem;
  padding: 1rem;
  background-color: var(--color-background);
  border-radius: 8px;
  white-space: pre-wrap;
  word-break: break-all;
  color: #a7b3c0;
}
.telemetry-grid {
  margin-top: 1.5rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
}
.card {
  background-color: var(--color-background);
  padding: 1rem;
  border-radius: 8px;
}
.card h4 {
  color: var(--ev-c-text-2);
  font-weight: 500;
  margin-bottom: 0.5rem;
}
.value {
  font-size: 2rem;
  font-weight: 700;
}
.value.small {
  font-size: 1.25rem;
}
.value span {
  font-size: 1rem;
  color: var(--ev-c-text-2);
  margin-left: 4px;
}
.placeholder {
  margin-top: 1.5rem;
  padding: 2rem;
  text-align: center;
  color: var(--ev-c-text-3);
  background-color: var(--color-background);
  border-radius: 8px;
}
</style>
