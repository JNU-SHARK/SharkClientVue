<script setup lang="ts">
import { ref } from 'vue'

const status = ref<any>(null)
const loading = ref(false)

async function refreshStatus() {
  loading.value = true
  if (window.api?.invokeRobot) {
    status.value = await window.api.invokeRobot('getStatus')
  } else {
    status.value = { ok: false, error: 'api unavailable' }
  }
  loading.value = false
}
</script>

<template>
  <div>
    <h2>Dashboard</h2>
    <p>概览与快速操作</p>
    <div style="margin-top:12px;">
      <button @click="refreshStatus" style="padding:8px 12px; border-radius:6px;">刷新状态</button>
    </div>
    <pre style="margin-top:12px; background:#121212; padding:12px; border-radius:6px;">{{ loading ? 'Loading...' : JSON.stringify(status, null, 2) }}</pre>
  </div>
</template>
