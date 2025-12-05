<template>
  <div
    v-if="visible"
    class="robot-context-menu"
    :style="{ top: `${position.y}px`, left: `${position.x}px` }"
    @mousedown.stop
    @contextmenu.prevent
  >
    <div class="menu-header">
      <span class="menu-title">机器人配置</span>
      <button class="close-btn" @click="$emit('close')">×</button>
    </div>

    <div class="menu-content">
      <div class="form-group">
        <label>名称</label>
        <input v-model="localData.name" type="text" class="input-field" @change="updateData" />
      </div>

      <div class="form-group">
        <label>队伍</label>
        <select v-model="localData.team" class="select-field" @change="updateData">
          <option value="red">红队</option>
          <option value="blue">蓝队</option>
        </select>
      </div>

      <div class="form-group">
        <label>HP</label>
        <input
          v-model.number="localData.hp"
          type="number"
          class="input-field"
          @change="updateData"
        />
      </div>

      <div class="form-group">
        <label>弹药</label>
        <input
          v-model.number="localData.ammo"
          type="number"
          class="input-field"
          @change="updateData"
        />
      </div>

      <div class="form-group">
        <label>速度</label>
        <input
          v-model.number="localData.speed"
          type="number"
          step="0.1"
          class="input-field"
          @change="updateData"
        />
      </div>

      <div class="form-group">
        <label>质量</label>
        <div class="input-with-unit">
          <input
            v-model.number="localData.mass"
            type="number"
            step="1"
            min="1"
            class="input-field"
            @change="updateData"
          />
          <span class="unit">kg</span>
        </div>
      </div>

      <div class="actions">
        <button class="action-btn drive-btn" @click="$emit('drive', localData.id)">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <polygon points="10 8 16 12 10 16 10 8"></polygon>
          </svg>
          驾驶模式
        </button>
        <button class="action-btn delete-btn" @click="$emit('delete', localData.id)">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <polyline points="3 6 5 6 21 6"></polyline>
            <path
              d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
            ></path>
          </svg>
          删除
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, PropType } from 'vue'
import { RobotData } from './RobotManager'

const props = defineProps({
  visible: Boolean,
  position: {
    type: Object as PropType<{ x: number; y: number }>,
    required: true
  },
  robotData: {
    type: Object as PropType<RobotData | null>,
    default: null
  }
})

const emit = defineEmits(['close', 'delete', 'drive', 'update'])

const localData = ref<RobotData>({
  id: '',
  name: '',
  team: 'blue',
  hp: 0,
  maxHp: 0,
  ammo: 0,
  speed: 0,
  mass: 20
})

watch(
  () => props.robotData,
  (newVal) => {
    if (newVal) {
      localData.value = { ...newVal }
    }
  },
  { immediate: true }
)

function updateData(): void {
  emit('update', localData.value)
}
</script>

<style scoped>
.robot-context-menu {
  position: fixed;
  width: 240px;
  background: rgba(17, 24, 39, 0.95);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 8px;
  backdrop-filter: blur(12px);
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
  z-index: 1000;
  color: #fff;
  font-family: 'Inter', sans-serif;
  overflow: hidden;
}

.menu-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: rgba(59, 130, 246, 0.1);
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.menu-title {
  font-size: 13px;
  font-weight: 600;
  color: #3b82f6;
}

.close-btn {
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  font-size: 16px;
  padding: 0;
  line-height: 1;
}

.close-btn:hover {
  color: #fff;
}

.menu-content {
  padding: 12px;
}

.form-group {
  margin-bottom: 10px;
  display: flex;
  align-items: center;
}

.form-group label {
  width: 50px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.input-field,
.select-field {
  flex: 1;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  padding: 4px 8px;
  color: #fff;
  font-size: 12px;
  outline: none;
}

.input-field:focus,
.select-field:focus {
  border-color: #3b82f6;
}

.input-with-unit {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 6px;
}

.input-with-unit .input-field {
  flex: 1;
}

.input-with-unit .unit {
  color: rgba(255, 255, 255, 0.4);
  font-size: 11px;
  min-width: 20px;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
}

.drive-btn {
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
  border-color: rgba(34, 197, 94, 0.2);
}

.drive-btn:hover {
  background: rgba(34, 197, 94, 0.2);
}

.delete-btn {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.2);
}

.delete-btn:hover {
  background: rgba(239, 68, 68, 0.2);
}
</style>
