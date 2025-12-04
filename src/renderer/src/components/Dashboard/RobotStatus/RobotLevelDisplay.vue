<template>
  <div class="status-row level-row">
    <div class="status-icon">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <polygon
          points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
        ></polygon>
      </svg>
    </div>
    <div class="status-content">
      <div class="status-header level-header">
        <span class="status-label">等级</span>
        <div class="level-badges">
          <span
            v-for="i in maxLevel"
            :key="i"
            class="level-badge"
            :class="{ active: i <= currentLevel }"
            :title="`等级 ${i}`"
          >
            {{ i }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  currentLevel?: number
  maxLevel?: number
}

withDefaults(defineProps<Props>(), {
  currentLevel: 1,
  maxLevel: 3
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
}

.level-header {
  margin-bottom: 0;
}

.status-label {
  font-size: 13px;
  color: #94a3b8;
  font-weight: 500;
}

.level-badges {
  display: flex;
  gap: 6px;
}

.level-badge {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.1);
  color: #64748b;
  cursor: default;
  transition: all 0.2s ease;
  font-family: 'Orbitron', monospace;
}

.level-badge.active {
  background: linear-gradient(135deg, #a78bfa, #8b5cf6);
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(139, 92, 246, 0.3);
}
</style>
