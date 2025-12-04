<template>
  <div class="status-row power-row">
    <div class="status-icon">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
      </svg>
    </div>
    <div class="status-content">
      <div class="status-header">
        <span class="status-label">功率</span>
        <span class="status-value power-value">
          {{ currentPower }}W / {{ maxPower }}W
        </span>
      </div>
      <div class="power-bar-container">
        <div class="power-bar">
          <div class="power-bar-inner">
            <div class="power-segment vehicle-power" :style="{ width: powerPercent + '%' }"></div>
          </div>
        </div>
        <div class="power-limit-marker"></div>
      </div>

      <!-- 能量条（缓冲+超电） -->
      <div v-if="hasCapacitor || maxBufferEnergy > 0" class="capacitor-bars">
        <!-- 缓冲能量条 -->
        <div v-if="maxBufferEnergy > 0" class="cap-bar-row">
          <span class="cap-bar-label buffer">缓冲</span>
          <div class="cap-bar-track">
            <div class="cap-bar-fill buffer" :style="{ width: bufferPercent + '%' }"></div>
          </div>
          <span class="cap-bar-value buffer">{{ Math.round(currentBufferEnergy) }}</span>
        </div>

        <!-- 超电能量条 -->
        <div v-if="hasCapacitor" class="cap-bar-row">
          <span class="cap-bar-label capacitor">超电</span>
          <div class="cap-bar-track">
            <div class="cap-bar-fill capacitor" :style="{ width: capacitorPercent + '%' }"></div>
          </div>
          <span class="cap-bar-value capacitor">{{ Math.round(currentCapacitorEnergy) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  currentPower?: number
  maxPower?: number
  currentBufferEnergy?: number
  maxBufferEnergy?: number
  currentCapacitorEnergy?: number
  maxCapacitorEnergy?: number
  hasCapacitor?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  currentPower: 0,
  maxPower: 45,
  currentBufferEnergy: 0,
  maxBufferEnergy: 60,
  currentCapacitorEnergy: 0,
  maxCapacitorEnergy: 0,
  hasCapacitor: false
})

const powerPercent = computed(() => {
  if (props.maxPower === 0) return 0
  return Math.min(100, Math.round((props.currentPower / props.maxPower) * 100))
})

const bufferPercent = computed(() => {
  if (props.maxBufferEnergy === 0) return 0
  return Math.round((props.currentBufferEnergy / props.maxBufferEnergy) * 100)
})

const capacitorPercent = computed(() => {
  if (props.maxCapacitorEnergy === 0) return 0
  return Math.round((props.currentCapacitorEnergy / props.maxCapacitorEnergy) * 100)
})
</script>

<style scoped>
.status-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 0;
}

.status-icon {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(139, 92, 246, 0.1);
  border-radius: 8px;
  color: #a78bfa;
  margin-top: 2px;
}

.status-content {
  flex: 1;
  min-width: 0;
}

.status-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.status-label {
  font-size: 13px;
  color: #94a3b8;
  font-weight: 500;
}

.status-value {
  font-size: 13px;
  font-weight: 600;
  color: #10b981;
  font-family: 'Orbitron', monospace;
}

.power-bar-container {
  position: relative;
  margin-bottom: 8px;
}

.power-bar {
  height: 6px;
  background: rgba(148, 163, 184, 0.1);
  border-radius: 3px;
  overflow: visible;
  position: relative;
}

.power-bar-inner {
  height: 100%;
  display: flex;
  border-radius: 3px;
  overflow: hidden;
}

.power-segment {
  height: 100%;
  transition: width 0.3s ease;
}

.vehicle-power {
  background: linear-gradient(90deg, #10b981, #34d399);
}

.power-limit-marker {
  position: absolute;
  right: 0;
  top: -2px;
  height: calc(100% + 4px);
  width: 2px;
  background: rgba(239, 68, 68, 0.5);
  border-radius: 1px;
}

.capacitor-bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
}

.cap-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cap-bar-label {
  font-size: 11px;
  font-weight: 500;
  width: 32px;
  flex-shrink: 0;
}

.cap-bar-label.buffer {
  color: #06b6d4;
}

.cap-bar-label.capacitor {
  color: #f59e0b;
}

.cap-bar-track {
  flex: 1;
  height: 4px;
  background: rgba(148, 163, 184, 0.1);
  border-radius: 2px;
  overflow: hidden;
}

.cap-bar-fill {
  height: 100%;
  transition: width 0.3s ease;
  border-radius: 2px;
}

.cap-bar-fill.buffer {
  background: linear-gradient(90deg, #06b6d4, #22d3ee);
}

.cap-bar-fill.capacitor {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.cap-bar-value {
  font-size: 11px;
  font-weight: 600;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
  font-family: 'Orbitron', monospace;
}

.cap-bar-value.buffer {
  color: #22d3ee;
}

.cap-bar-value.capacitor {
  color: #fbbf24;
}
</style>
