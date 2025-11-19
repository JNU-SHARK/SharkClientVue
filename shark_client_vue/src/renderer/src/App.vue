<script setup lang="ts">
import { ref, watch, onUnmounted } from 'vue'
import Dashboard from './views/Dashboard.vue'
import Telemetry from './views/Telemetry.vue'
import Controls from './views/Controls.vue'
import Strategy from './views/Strategy.vue'
import Settings from './views/Settings.vue'

type Tab = 'Dashboard' | 'Telemetry' | 'Controls' | 'Strategy' | 'Settings'
const tabs: Tab[] = ['Dashboard', 'Telemetry', 'Controls', 'Strategy', 'Settings']
const current = ref<Tab>('Dashboard')

// telemetry store
const telemetry = ref<any>(null)
let removeTelemetryListener: (() => void) | null = null

// 当切换到 Telemetry 页时订阅；切走则移除订阅
watch(current, (to) => {
  if (removeTelemetryListener) {
    removeTelemetryListener()
    removeTelemetryListener = null
  }
  if (to === 'Telemetry' && window.api?.onTelemetry) {
    removeTelemetryListener = window.api.onTelemetry((data: any) => {
      telemetry.value = data
    })
  }
})

// 清理
onUnmounted(() => {
  if (removeTelemetryListener) removeTelemetryListener()
})

function selectTab(t: Tab) {
  current.value = t
}
</script>

<template>
  <div id="app" style="display:flex; width:100%; height:100vh; padding:20px; box-sizing:border-box;">
    <aside style="width:200px; margin-right:20px;">
      <div style="font-weight:700; font-size:18px; margin-bottom:12px;">Robomaster Client</div>
      <nav>
        <button
          v-for="t in tabs"
          :key="t"
          @click="selectTab(t)"
          :style="{
            display: 'block',
            width: '100%',
            marginBottom: '8px',
            padding: '10px',
            textAlign: 'left',
            background: current===t ? '#3b82f6' : '#2a2a2a',
            color: 'white',
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer'
          }"
        >
          {{ t }}
        </button>
      </nav>
    </aside>

    <main style="flex:1; background: rgba(25,25,25,0.6); padding:16px; border-radius:8px; color:var(--color-text);">
      <component
        v-if="current === 'Dashboard'"
        :is="Dashboard"
      />
      <component
        v-else-if="current === 'Telemetry'"
        :is="Telemetry"
        :telemetry="telemetry"
      />
      <component
        v-else-if="current === 'Controls'"
        :is="Controls"
      />
      <component
        v-else-if="current === 'Strategy'"
        :is="Strategy"
      />
      <component
        v-else-if="current === 'Settings'"
        :is="Settings"
      />
    </main>
  </div>
</template>
