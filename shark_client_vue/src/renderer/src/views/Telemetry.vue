<script setup lang="ts">
import { defineProps } from 'vue'
const props = defineProps<{ telemetry: any }>()
</script>

<template>
  <div>
    <h2>Telemetry</h2>
    <p>机器人实时 telemetry（示例数据）</p>
    <div style="margin-top:12px; display:flex; gap:12px;">
      <div style="flex:1; background:#0f1724; padding:12px; border-radius:6px;">
        <strong>Battery</strong>
        <div style="font-size:20px; margin-top:6px;">{{ props.telemetry?.battery ?? '—' }}%</div>
      </div>
      <div style="flex:1; background:#0f1724; padding:12px; border-radius:6px;">
        <strong>Position</strong>
        <div style="margin-top:6px;">
          x: {{ props.telemetry?.x ?? '—' }}, y: {{ props.telemetry?.y ?? '—' }}
        </div>
        <div style="margin-top:6px;">heading: {{ props.telemetry?.heading ?? '—' }}°</div>
      </div>
    </div>

    <pre style="margin-top:12px; background:#0b1220; padding:12px; border-radius:6px;">{{ JSON.stringify(props.telemetry, null, 2) }}</pre>
  </div>
</template>
