<script setup lang="ts">
import { reactive } from 'vue'

const versions = reactive({ ...window.electron.process.versions })
</script>

<template>
  <ul class="versions">
    <li class="version-item">Electron v{{ versions.electron }}</li>
    <li class="version-separator">•</li>
    <li class="version-item">Chromium v{{ versions.chrome }}</li>
    <li class="version-separator">•</li>
    <li class="version-item">Node v{{ versions.node }}</li>
  </ul>
</template>

<style scoped>
.versions {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 14px;
}

.version-item {
  margin: 0;
  padding: 0;
}

.version-separator {
  color: rgba(255, 255, 255, 0.3);
  user-select: none;
}
</style>
