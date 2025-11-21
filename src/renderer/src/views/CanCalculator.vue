<script setup lang="ts">
import { ref, reactive, onMounted, watch } from 'vue'

// --- 类型定义 ---
type FrameType = 'CAN_STANDARD' | 'CAN_EXTENDED' | 'FDCAN_STANDARD' | 'FDCAN_EXTENDED'
interface CanMessage {
  frequency: number
  dataLength: number
  frameCount: number
  frameType: FrameType
}

// --- 常量 ---
const CONSTANTS = {
  DEFAULT_BAUD_RATE: 1000000,
  MAX_BAUD_RATE: 5000000,
  MAX_DATA_LENGTH: 8,
  MAX_FDCAN_DATA_LENGTH: 64
}
const DLC_TO_LENGTH = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64]
const defaultMessages: CanMessage[] = [
  { frequency: 1000, dataLength: 8, frameCount: 1, frameType: 'CAN_EXTENDED' },
  { frequency: 500, dataLength: 8, frameCount: 4, frameType: 'CAN_EXTENDED' }
]

// --- 响应式状态 ---
const baudRate = ref(CONSTANTS.DEFAULT_BAUD_RATE)
const canMessages = reactive<CanMessage[]>([])
const minLoadResult = ref('0%')
const avgLoadResult = ref('0%')
const maxLoadResult = ref('0%')
const loadBarWidth = ref('0%')
const loadBarColor = ref('var(--success-color)') // Updated variable name
const errorMessage = ref('')
const bitStreamTitle = ref('')
const bitStream = ref<BitInfo[]>([])

// --- 计算逻辑 ---
function getFrameLength(frameType: FrameType, dataLength: number): { min: number; max: number } {
  let stuffableOverhead = 0
  const fixedBits = 1 + 1 + 2 + 7 + 3 // SOF, CRC Del, ACK(Slot+Del), EOF, IFS
  let dataBits = dataLength * 8
  let dlcVal = dataLength

  switch (frameType) {
    case 'CAN_STANDARD':
      stuffableOverhead = 11 + 1 + 1 + 1 + 4 + 15 // ID, RTR, IDE, r0, DLC, CRC
      break
    case 'CAN_EXTENDED':
      stuffableOverhead = 11 + 1 + 1 + 18 + 1 + 1 + 1 + 4 + 15 // BaseID, SRR, IDE, ExtID, RTR, r1, r0, DLC, CRC
      break
    case 'FDCAN_STANDARD': {
      dlcVal = DLC_TO_LENGTH.findIndex((len) => len >= dataLength)
      if (dlcVal === -1) dlcVal = 15
      dataBits = DLC_TO_LENGTH[dlcVal] * 8
      const crcBitCount = dlcVal <= 10 ? 17 : 21
      stuffableOverhead = 11 + 1 + 1 + 1 + 1 + 1 + 1 + 4 + 4 + crcBitCount // ID, RRS, IDE, FDF, r, BRS, ESI, DLC, StuffCount, CRC
      break
    }
    case 'FDCAN_EXTENDED': {
      dlcVal = DLC_TO_LENGTH.findIndex((len) => len >= dataLength)
      if (dlcVal === -1) dlcVal = 15
      dataBits = DLC_TO_LENGTH[dlcVal] * 8
      const crcBitCount = dlcVal <= 10 ? 21 : 25
      stuffableOverhead = 11 + 1 + 1 + 18 + 1 + 1 + 1 + 1 + 4 + 4 + crcBitCount // BaseID, SRR, IDE, ExtID, FDF, r, BRS, ESI, DLC, StuffCount, CRC
      break
    }
  }

  const stuffableBits = stuffableOverhead + dataBits
  const minLength = stuffableBits + fixedBits
  const maxStuffing = Math.floor(stuffableBits / 5)
  const maxLength = minLength + maxStuffing

  return { min: minLength, max: maxLength }
}

// --- UI 和事件处理 ---
function validateInputData(): boolean {
  errorMessage.value = ''
  if (baudRate.value > CONSTANTS.MAX_BAUD_RATE) {
    errorMessage.value = `波特率超出上限 (${CONSTANTS.MAX_BAUD_RATE})`
    return false
  }
  const hasFdcan = canMessages.some((m) => m.frameType.startsWith('FDCAN'))
  const hasClassicCan = canMessages.some((m) => m.frameType.startsWith('CAN_'))
  if (hasFdcan && hasClassicCan) {
    errorMessage.value = '不允许混合使用经典CAN和FDCAN'
    return false
  }
  for (const message of canMessages) {
    const isFd = message.frameType.startsWith('FDCAN')
    const maxLen = isFd ? CONSTANTS.MAX_FDCAN_DATA_LENGTH : CONSTANTS.MAX_DATA_LENGTH
    if (message.dataLength > maxLen) {
      errorMessage.value = `数据长度超出 ${message.frameType} 上限 (${maxLen}字节)`
      return false
    }
  }
  return true
}

function calculateBusLoad(): void {
  if (!validateInputData()) {
    loadBarWidth.value = '100%'
    loadBarColor.value = 'var(--danger-color)'
    minLoadResult.value = '错误'
    avgLoadResult.value = '—'
    maxLoadResult.value = '错误'
    return
  }
  errorMessage.value = ''

  let totalMinBitsPerSecond = 0
  let totalMaxBitsPerSecond = 0

  canMessages.forEach((message) => {
    const { min, max } = getFrameLength(message.frameType, message.dataLength)
    totalMinBitsPerSecond += min * message.frequency * message.frameCount
    totalMaxBitsPerSecond += max * message.frequency * message.frameCount
  })

  const minBusLoad = (totalMinBitsPerSecond / baudRate.value) * 100
  const maxBusLoad = (totalMaxBitsPerSecond / baudRate.value) * 100
  const avgBusLoad = (minBusLoad + maxBusLoad) / 2

  updateLoadDisplay(minBusLoad, avgBusLoad, maxBusLoad)
  saveToLocalStorage()
}

function updateLoadDisplay(minLoad: number, avgLoad: number, maxLoad: number): void {
  minLoadResult.value = `${minLoad.toFixed(2)}%`
  avgLoadResult.value = `${avgLoad.toFixed(2)}%`
  maxLoadResult.value = `${maxLoad.toFixed(2)}%`

  const displayLoad = avgLoad
  loadBarWidth.value = `${Math.min(displayLoad, 100)}%`

  if (displayLoad > 90) loadBarColor.value = 'var(--danger-color)'
  else if (displayLoad > 80) loadBarColor.value = 'var(--warning-color)'
  else loadBarColor.value = 'var(--success-color)'
}

function addNewRow(): void {
  canMessages.push({ frequency: 0, dataLength: 8, frameCount: 1, frameType: 'CAN_STANDARD' })
}

function deleteRow(index: number): void {
  if (canMessages.length <= 1) return
  canMessages.splice(index, 1)
}

function resetAll(): void {
  localStorage.removeItem('CANbus-Load-Calculator:canMessages')
  localStorage.removeItem('CANbus-Load-Calculator:baudRate')
  baudRate.value = CONSTANTS.DEFAULT_BAUD_RATE
  canMessages.splice(0, canMessages.length, ...JSON.parse(JSON.stringify(defaultMessages)))
}

function getMaxDataLength(frameType: FrameType): number {
  return frameType.startsWith('FDCAN') ? CONSTANTS.MAX_FDCAN_DATA_LENGTH : CONSTANTS.MAX_DATA_LENGTH
}

function handleDataLengthChange(message: CanMessage): void {
  const max = getMaxDataLength(message.frameType)
  if (message.dataLength > max) {
    message.dataLength = max
  }
}

// --- 可视化逻辑 ---
const VIS_COLORS = {
  SOF: '#58a6ff',
  ARBITRATION: '#56d364',
  CONTROL: '#e3b341',
  DATA: '#ff7b72',
  DATA_ALT: '#ff9991',
  CRC: '#d8b8ff',
  ACK: '#a5d6ff',
  EOF: '#7ee787',
  IFS: '#484f58',
  STUFF: '#ff99f8'
}

interface BitInfo {
  value: string
  label: string
  type: string
  color: string
}

function generateRandomBits(count: number): string[] {
  return Array.from({ length: count }, () => Math.round(Math.random()).toString())
}

function applyBitStuffing(bitObjects: BitInfo[]): BitInfo[] {
  if (bitObjects.length === 0) return []
  let stuffed: BitInfo[] = []
  let consecutiveCount = 0
  let lastBitValue = -1
  for (const bitObject of bitObjects) {
    stuffed.push(bitObject)
    if (parseInt(bitObject.value) === lastBitValue) {
      consecutiveCount++
    } else {
      consecutiveCount = 1
      lastBitValue = parseInt(bitObject.value)
    }
    if (consecutiveCount === 5) {
      const stuffBitValue = lastBitValue === 1 ? '0' : '1'
      stuffed.push({ value: stuffBitValue, label: '填充', type: 'STUFF', color: VIS_COLORS.STUFF })
      consecutiveCount = 0
      lastBitValue = -1
    }
  }
  return stuffed
}

function visualizeMessage(message: CanMessage): void {
  bitStream.value = [] // 清空旧数据
  let finalBitStream: BitInfo[] = []
  let stuffablePart: BitInfo[] = []
  const DATA_BYTE_COLORS = [VIS_COLORS.DATA, VIS_COLORS.DATA_ALT]

  finalBitStream.push({ value: '0', label: 'SOF', type: 'SOF', color: VIS_COLORS.SOF })

  const { frameType, dataLength } = message
  const isFd = frameType.startsWith('FDCAN')
  const isExtended = frameType.endsWith('EXTENDED')

  const baseIdBits = generateRandomBits(11)
  baseIdBits.forEach((b, i) =>
    stuffablePart.push({
      value: b,
      label: `ID${10 - i}`,
      type: 'ARBITRATION',
      color: VIS_COLORS.ARBITRATION
    })
  )

  if (isExtended) {
    stuffablePart.push({
      value: '1',
      label: 'SRR',
      type: 'ARBITRATION',
      color: VIS_COLORS.ARBITRATION
    })
    stuffablePart.push({
      value: '1',
      label: 'IDE',
      type: 'ARBITRATION',
      color: VIS_COLORS.ARBITRATION
    })
    const extIdBits = generateRandomBits(18)
    extIdBits.forEach((b, i) =>
      stuffablePart.push({
        value: b,
        label: `ExtID${17 - i}`,
        type: 'ARBITRATION',
        color: VIS_COLORS.ARBITRATION
      })
    )
  } else {
    const rtrLabel = isFd ? 'RRS' : 'RTR'
    const rtrBit = isFd ? '1' : '0'
    stuffablePart.push({
      value: rtrBit,
      label: rtrLabel,
      type: 'ARBITRATION',
      color: VIS_COLORS.ARBITRATION
    })
    stuffablePart.push({
      value: '0',
      label: 'IDE',
      type: 'ARBITRATION',
      color: VIS_COLORS.ARBITRATION
    })
  }

  let dlcVal = dataLength
  if (isFd) {
    stuffablePart.push({ value: '1', label: 'FDF', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    stuffablePart.push({ value: '0', label: 'r', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    stuffablePart.push({ value: '1', label: 'BRS', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    stuffablePart.push({ value: '0', label: 'ESI', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    dlcVal = DLC_TO_LENGTH.findIndex((len) => len >= dataLength)
    if (dlcVal === -1) dlcVal = 15
  } else {
    if (isExtended) {
      stuffablePart.push({ value: '0', label: 'RTR', type: 'CONTROL', color: VIS_COLORS.CONTROL })
      stuffablePart.push({ value: '0', label: 'r1', type: 'CONTROL', color: VIS_COLORS.CONTROL })
      stuffablePart.push({ value: '0', label: 'r0', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    } else {
      stuffablePart.push({ value: '0', label: 'r0', type: 'CONTROL', color: VIS_COLORS.CONTROL })
    }
  }
  const dlcBits = dlcVal.toString(2).padStart(4, '0').split('')
  dlcBits.forEach((b, i) =>
    stuffablePart.push({
      value: b,
      label: `DLC${3 - i}`,
      type: 'CONTROL',
      color: VIS_COLORS.CONTROL
    })
  )

  const actualDataLength = isFd ? DLC_TO_LENGTH[dlcVal] : dataLength
  const dataBits = generateRandomBits(actualDataLength * 8)
  dataBits.forEach((b, i) => {
    const byteIndex = Math.floor(i / 8)
    stuffablePart.push({
      value: b,
      label: `D${7 - (i % 8)}`,
      type: 'DATA',
      color: DATA_BYTE_COLORS[byteIndex % DATA_BYTE_COLORS.length]
    })
  })

  let crcBitCount
  if (isFd) {
    stuffablePart.push(
      ...generateRandomBits(4).map((b, i) => ({
        value: b,
        label: `SC${3 - i}`,
        type: 'CRC',
        color: VIS_COLORS.CRC
      }))
    )
    if (isExtended) crcBitCount = dlcVal <= 10 ? 21 : 25
    else crcBitCount = dlcVal <= 10 ? 17 : 21
  } else {
    crcBitCount = 15
  }
  stuffablePart.push(
    ...generateRandomBits(crcBitCount).map((b, i) => ({
      value: b,
      label: `CRC${crcBitCount - 1 - i}`,
      type: 'CRC',
      color: VIS_COLORS.CRC
    }))
  )

  finalBitStream.push(...applyBitStuffing(stuffablePart))

  finalBitStream.push({ value: '1', label: 'Del', type: 'CRC', color: VIS_COLORS.CRC })
  finalBitStream.push({ value: '0', label: 'Slot', type: 'ACK', color: VIS_COLORS.ACK })
  finalBitStream.push({ value: '1', label: 'Del', type: 'ACK', color: VIS_COLORS.ACK })
  finalBitStream.push(
    ...Array(7)
      .fill(0)
      .map(() => ({ value: '1', label: 'EOF', type: 'EOF', color: VIS_COLORS.EOF }))
  )
  finalBitStream.push(
    ...Array(3)
      .fill(0)
      .map(() => ({ value: '1', label: 'IFS', type: 'IFS', color: VIS_COLORS.IFS }))
  )

  bitStreamTitle.value = `单帧模拟 (总计: ${finalBitStream.length} bits)`
  bitStream.value = finalBitStream
}

// --- 本地存储 ---
function saveToLocalStorage(): void {
  try {
    localStorage.setItem('CANbus-Load-Calculator:canMessages', JSON.stringify(canMessages))
    localStorage.setItem('CANbus-Load-Calculator:baudRate', baudRate.value.toString())
  } catch (error) {
    console.error('Error saving data to localStorage:', error)
  }
}

function loadFromLocalStorage(): void {
  try {
    const savedMessages = localStorage.getItem('CANbus-Load-Calculator:canMessages')
    const savedBaudRate = localStorage.getItem('CANbus-Load-Calculator:baudRate')

    if (savedMessages) {
      const parsed = JSON.parse(savedMessages)
      if (Array.isArray(parsed) && parsed.length > 0) {
        canMessages.push(...parsed)
      } else {
        canMessages.push(...JSON.parse(JSON.stringify(defaultMessages)))
      }
    } else {
      canMessages.push(...JSON.parse(JSON.stringify(defaultMessages)))
    }

    if (savedBaudRate) {
      baudRate.value = parseInt(savedBaudRate, 10)
    }
  } catch (error) {
    console.error('Error loading data from localStorage:', error)
    canMessages.splice(0, canMessages.length, ...JSON.parse(JSON.stringify(defaultMessages)))
  }
}

// --- 侦听器和生命周期钩子 ---
watch([canMessages, baudRate], calculateBusLoad, { deep: true })

onMounted(() => {
  loadFromLocalStorage()
  calculateBusLoad()
})
</script>

<template>
  <div class="can-calculator-view">
    <!-- 结果面板 -->
    <div class="panel">
      <h2 class="panel-title">总线负载</h2>
      <div class="panel-content">
        <div v-if="errorMessage" class="error-message-box">
          {{ errorMessage }}
        </div>
        <div v-else class="load-results">
          <div class="result-item">
            <span class="result-label">最小负载</span>
            <span class="result-value">{{ minLoadResult }}</span>
          </div>
          <div class="result-item">
            <span class="result-label">平均负载</span>
            <span class="result-value avg">{{ avgLoadResult }}</span>
          </div>
          <div class="result-item">
            <span class="result-label">最大负载</span>
            <span class="result-value">{{ maxLoadResult }}</span>
          </div>
        </div>
        <div class="load-bar-container">
          <div class="load-bar-background">
            <div
              class="load-bar-fill"
              :style="{ width: loadBarWidth, backgroundColor: loadBarColor }"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <div class="main-layout">
      <!-- 左侧：计算器 -->
      <div class="calculator-area">
        <div class="panel">
          <h2 class="panel-title">参数配置</h2>
          <div class="panel-content baud-rate-container">
            <label for="baud-rate">波特率 (bps):</label>
            <input
              id="baud-rate"
              v-model.number="baudRate"
              type="number"
              min="1"
              :max="CONSTANTS.MAX_BAUD_RATE"
            />
          </div>
        </div>

        <div class="panel flex-grow">
          <h2 class="panel-title">消息列表</h2>
          <div class="panel-content table-wrapper">
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th>频率 (Hz)</th>
                    <th>数据长度</th>
                    <th>帧数量</th>
                    <th>帧类型</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(message, index) in canMessages" :key="index">
                    <td>
                      <input v-model.number="message.frequency" type="number" min="0" step="1" />
                    </td>
                    <td>
                      <input
                        v-model.number="message.dataLength"
                        type="number"
                        min="0"
                        :max="getMaxDataLength(message.frameType)"
                        step="1"
                        @input="handleDataLengthChange(message)"
                      />
                    </td>
                    <td>
                      <input v-model.number="message.frameCount" type="number" min="1" step="1" />
                    </td>
                    <td>
                      <select v-model="message.frameType">
                        <option value="CAN_STANDARD">CAN 标准帧</option>
                        <option value="CAN_EXTENDED">CAN 扩展帧</option>
                        <option value="FDCAN_STANDARD">CAN FD 标准帧</option>
                        <option value="FDCAN_EXTENDED">CAN FD 扩展帧</option>
                      </select>
                    </td>
                    <td class="action-buttons">
                      <button class="icon-btn" title="模拟" @click="visualizeMessage(message)">
                        📊
                      </button>
                      <button
                        class="icon-btn"
                        title="删除"
                        :disabled="canMessages.length <= 1"
                        @click="deleteRow(index)"
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="table-buttons">
              <button @click="addNewRow">添加消息</button>
              <button class="secondary" @click="resetAll">重置</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧：模拟 -->
      <div class="visualization-area">
        <div class="panel">
          <h2 class="panel-title">通信数据模拟</h2>
          <div class="panel-content visualization-container">
            <h4 v-if="bitStreamTitle" class="bit-stream-title">{{ bitStreamTitle }}</h4>
            <div v-if="bitStream.length > 0" class="bit-stream-container">
              <div
                v-for="(bit, index) in bitStream"
                :key="index"
                class="bit-cell"
                :style="{ backgroundColor: bit.color }"
              >
                <div class="bit-label">{{ bit.label }}</div>
                <div class="bit-value">{{ bit.value }}</div>
              </div>
            </div>
            <p v-else class="placeholder-text">点击消息旁的 "📊" 按钮来查看单帧数据构成。</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.can-calculator-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--color-text);
}

.panel {
  background-color: #1f2937; /* Updated to match HudPanel style */
  border: 1px solid rgba(255, 255, 255, 0.1); /* Updated */
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel.flex-grow {
  flex: 1;
  min-height: 0;
}

.panel-title {
  font-size: 1rem;
  font-weight: 600;
  padding: 10px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1); /* Updated */
  color: #e2e8f0; /* Updated */
  background-color: rgba(255, 255, 255, 0.05); /* Updated */
}

.panel-content {
  padding: 16px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* 结果区域 */
.load-results {
  display: flex;
  justify-content: space-around;
  gap: 16px;
  margin-bottom: 16px;
}
.result-item {
  text-align: center;
}
.result-label {
  font-size: 0.8rem;
  color: var(--color-text-2);
}
.result-value {
  display: block;
  font-size: 1.5rem;
  font-weight: 500;
  color: var(--color-text-1);
}
.result-value.avg {
  font-size: 1.8rem;
  font-weight: 700;
  color: var(--color-primary);
}

/* --- DELETED: Old status indicator --- */

/* --- New: Skewed Load Bar Styles --- */
.load-bar-container {
  width: 100%;
  display: flex;
  justify-content: center;
  padding: 4px 0;
}
.load-bar-background {
  width: 95%;
  height: 12px;
  background-color: rgba(0, 0, 0, 0.25);
  border-radius: 3px;
  transform: skewX(-25deg);
  overflow: hidden;
  position: relative;
  border: 1px solid rgba(0, 0, 0, 0.3);
}
.load-bar-fill {
  height: 100%;
  border-radius: 2px;
  box-shadow: 0 0 10px 1px var(--load-bar-shadow-color, rgba(255, 255, 255, 0.2));
  transition:
    width 0.3s ease,
    background-color 0.3s ease;
}
/* --- End --- */

.error-message-box {
  text-align: center;
  color: var(--color-danger);
  font-size: 1.2rem;
  font-weight: bold;
  padding: 1rem 0;
}

/* 主布局 */
.main-layout {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}
.calculator-area {
  flex: 3;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.visualization-area {
  flex: 2;
}
.visualization-area .panel {
  height: 100%;
}

/* 配置 */
.baud-rate-container {
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 0 16px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

/* 表格 */
.table-wrapper {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
  padding: 16px;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th {
  text-align: left;
  padding: 8px 12px;
  color: var(--color-text-2);
  font-size: 0.8rem;
  font-weight: 600;
  background-color: var(--color-background-soft);
  position: sticky;
  top: 0;
}
td {
  padding: 8px;
  border-top: 1px solid var(--color-border);
}
.action-buttons {
  display: flex;
  gap: 8px;
}

.table-buttons {
  padding: 16px;
  border-top: 1px solid var(--color-border);
  display: flex;
  gap: 12px;
}

/* 可视化 */
.visualization-container {
  overflow-y: auto;
}
.bit-stream-title {
  margin: 0 0 12px 0;
  font-size: 0.9rem;
  color: var(--color-text-2);
}
.bit-stream-container {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(32px, 1fr));
  gap: 2px;
  font-family: 'Courier New', Courier, monospace;
}
.bit-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 48px;
  text-align: center;
  word-break: break-all;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  transition: transform 0.15s ease;
}
.bit-cell:hover {
  transform: scale(1.1);
  z-index: 10;
}
.bit-label {
  color: rgba(0, 0, 0, 0.6);
  font-size: 0.6rem;
  font-weight: 500;
  height: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1.1;
}
.bit-value {
  font-weight: 700;
  font-size: 1rem;
  color: rgba(0, 0, 0, 0.85);
  height: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.placeholder-text {
  text-align: center;
  color: var(--color-text-2);
  padding: 2rem 0;
}

/* 表单元素 */
input[type='number'],
select {
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #fff;
  border-radius: 6px;
  width: 100%;
}

label {
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
}

select {
  -webkit-appearance: none;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E");
  background-position: right 0.5rem center;
  background-repeat: no-repeat;
  background-size: 1.5em 1.5em;
  padding-right: 2.5rem;
}

button {
  padding: 8px 14px;
  border-radius: 8px;
  border: none;
  background: #3b82f6;
  color: white;
  cursor: pointer;
  font-weight: 600;
  transition: background-color 0.2s;
}
button:hover {
  background: #2563eb;
}

button.secondary {
  background-color: rgba(255, 255, 255, 0.08);
  color: #e5e7eb;
  border: 1px solid rgba(255, 255, 255, 0.1);
}
button.secondary:hover {
  background-color: rgba(255, 255, 255, 0.15);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.icon-btn {
  background: transparent;
  border: none;
  padding: 4px;
  font-size: 1.2rem;
  line-height: 1;
  border-radius: 4px;
}
.icon-btn:hover:not(:disabled) {
  background: var(--color-background-soft);
}
</style>
