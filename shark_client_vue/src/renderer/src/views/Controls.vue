<script setup lang="ts">
import { ref } from 'vue'
const lastCommand = ref<string | null>(null)
function send(cmd: string) {
  window.api.sendRobotCommand(cmd, { timestamp: Date.now() })
  lastCommand.value = `${cmd} @ ${new Date().toLocaleTimeString()}`
}
</script>

<template>
  <div>
    <h2>Controls</h2>
    <p>远程手动控制</p>
    <div class="controls-grid">
      <div></div>
      <button @click="send('forward')">↑</button>
      <div></div>
      <button @click="send('left')">←</button>
      <button @click="send('stop')" class="stop-btn">STOP</button>
      <button @click="send('right')">→</button>
      <div></div>
      <button @click="send('backward')">↓</button>
      <div></div>
    </div>
    <p v-if="lastCommand" class="log">Last command: {{ lastCommand }}</p>
  </div>
</template>

<style scoped>
.controls-grid {
  margin-top: 1.5rem;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 1rem;
  max-width: 300px;
}
.controls-grid button {
  height: 80px;
  font-size: 2rem;
  border-radius: 8px;
  background-color: var(--ev-button-alt-bg);
  color: var(--ev-button-alt-text);
  border: 1px solid var(--ev-button-alt-border);
  cursor: pointer;
  transition: all 0.2s;
}
.controls-grid button:hover {
  background-color: var(--ev-button-alt-hover-bg);
  transform: translateY(-2px);
}
.stop-btn {
  background-color: #c53030;
  color: white;
}
.stop-btn:hover {
  background-color: #9b2c2c;
}
.log {
  margin-top: 1.5rem;
  color: var(--ev-c-text-2);
}
</style>
