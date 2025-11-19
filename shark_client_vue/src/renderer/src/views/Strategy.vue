<script setup lang="ts">
import { ref } from 'vue'
const strategy = ref<string>('default-strategy')

async function applyStrategy() {
  if (window.api?.invokeRobot) {
    const res = await window.api.invokeRobot('setStrategy', strategy.value)
    console.log('setStrategy result', res)
    alert('策略已提交')
  } else {
    alert('api unavailable')
  }
}
</script>

<template>
  <div>
    <h2>Strategy</h2>
    <p>策略编辑与下发</p>
    <textarea v-model="strategy" style="width:100%; height:160px; margin-top:12px;"></textarea>
    <div style="margin-top:8px;">
      <button @click="applyStrategy" style="padding:8px 12px;">下发策略</button>
    </div>
  </div>
</template>
