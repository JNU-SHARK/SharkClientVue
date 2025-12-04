<template>
  <div class="status-row health-row">
    <div class="status-icon">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path
          d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
        ></path>
      </svg>
    </div>
    <div class="status-content">
      <div class="status-header">
        <span class="status-label">血量</span>
        <span
          class="status-value"
          :class="{
            critical: healthPercent < 30,
            warning: healthPercent < 50 && healthPercent >= 30
          }"
        >
          {{ currentHealth }} / {{ maxHealth }}
        </span>
      </div>
      <div class="progress-bar health-bar">
        <div
          class="progress-fill"
          :class="{
            critical: healthPercent < 30,
            warning: healthPercent < 50 && healthPercent >= 30
          }"
          :style="{ width: healthPercent + '%' }"
        ></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  currentHealth?: number
  maxHealth?: number
}

const props = withDefaults(defineProps<Props>(), {
  currentHealth: 0,
  maxHealth: 600
})

const healthPercent = computed(() => {
  if (props.maxHealth === 0) return 0
  return Math.round((props.currentHealth / props.maxHealth) * 100)
})
</script>

<style scoped>
.status-row {
  display: flex;
  align-items: center;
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

.status-value.warning {
  color: #f59e0b;
}

.status-value.critical {
  color: #ef4444;
}

.progress-bar {
  height: 6px;
  background: rgba(148, 163, 184, 0.1);
  border-radius: 3px;
  overflow: hidden;
  position: relative;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #10b981, #34d399);
  transition: width 0.3s ease;
  border-radius: 3px;
}

.progress-fill.warning {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.progress-fill.critical {
  background: linear-gradient(90deg, #ef4444, #f87171);
}
</style>
