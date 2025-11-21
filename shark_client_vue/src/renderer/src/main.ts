import './assets/main.css'
import './assets/modals.css'

import { createApp } from 'vue'
import App from './App.vue'
import { addLog } from './store/log'
import { Buffer } from 'buffer'

// Shim for simple-peer
globalThis.Buffer = Buffer

// --- 新增: 覆盖 console 函数 ---
const originalLog = console.log
console.log = (...args: any[]) => {
  addLog('log', ...args)
  originalLog.apply(console, args)
}

const originalWarn = console.warn
console.warn = (...args: any[]) => {
  addLog('warn', ...args)
  originalWarn.apply(console, args)
}

const originalError = console.error
console.error = (...args: any[]) => {
  addLog('error', ...args)
  originalError.apply(console, args)
}
// --- 结束 ---

createApp(App).mount('#app')
