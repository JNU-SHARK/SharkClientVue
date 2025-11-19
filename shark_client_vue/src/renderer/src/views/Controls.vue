<script setup lang="ts">
function send(cmd: string) {
  if (window.api?.sendRobotCommand) {
    window.api.sendRobotCommand(cmd, { ts: Date.now() })
  } else {
    console.warn('api unavailable')
  }
}
</script>

<template>
  <div>
    <h2>Controls</h2>
    <p>远程控制指令（示例）</p>
    <div style="display:flex; gap:8px; margin-top:12px;">
      <button @click="() => send('forward')" style="padding:8px 12px;">Forward</button>
      <button @click="() => send('backward')" style="padding:8px 12px;">Backward</button>
      <button @click="() => send('left')" style="padding:8px 12px;">Left</button>
      <button @click="() => send('right')" style="padding:8px 12px;">Right</button>
      <button @click="() => send('stop')" style="padding:8px 12px; background:#ef4444; color:white;">Stop</button>
    </div>
  </div>
</template>
