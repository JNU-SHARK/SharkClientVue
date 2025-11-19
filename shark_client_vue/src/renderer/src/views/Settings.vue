<script setup lang="ts">
import Versions from '../components/Versions.vue'
const host = ref<string>('192.168.1.100')
</script>

<template>
  <div>
    <h2>Settings</h2>
    <p>连接与客户端设置</p>
    <div style="margin-top:12px;">
      <label>Robot Host:</label>
      <input v-model="host" style="margin-left:8px; padding:6px 8px;" />
    </div>
    <div style="margin-top:12px;">
      <strong>Client Versions</strong>
      <Versions />
    </div>
  </div>
</template>
