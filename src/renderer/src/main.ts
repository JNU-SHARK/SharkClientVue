import './assets/main.css'
import './assets/modals.css'

import { createApp } from 'vue'
import App from './App.vue'
import pinia from './store'
import { addLog } from './store/log'

// --- 新增: 覆盖 console 函数 ---
const originalLog = console.log
console.log = (...args: unknown[]) => {
  addLog('log', ...args)
  originalLog.apply(console, args)
}

const originalWarn = console.warn
console.warn = (...args: unknown[]) => {
  addLog('warn', ...args)
  originalWarn.apply(console, args)
}

const originalError = console.error
console.error = (...args: unknown[]) => {
  addLog('error', ...args)
  originalError.apply(console, args)
}
// --- 结束 ---

// 创建 Vue 应用并注册 Pinia
const app = createApp(App)
app.use(pinia)
app.mount('#app')
