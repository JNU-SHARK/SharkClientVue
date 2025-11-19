<!-- filepath: e:\desktop\SharkClientVue\shark_client_vue\src\renderer\src\components\ConfirmationDialog.vue -->
<script setup lang="ts">
defineProps({
  title: {
    type: String,
    default: '确认'
  },
  message: {
    type: String,
    required: true
  }
})

const emit = defineEmits(['confirm', 'cancel'])

const onConfirm = () => {
  emit('confirm')
}

const onCancel = () => {
  emit('cancel')
}
</script>

<template>
  <Transition name="dialog-fade">
    <div class="dialog-backdrop" @click="onCancel">
      <div class="dialog-content" @click.stop>
        <h3>{{ title }}</h3>
        <p>{{ message }}</p>
        <div class="dialog-actions">
          <button class="btn cancel-btn" @click="onCancel">取消</button>
          <button class="btn confirm-btn" @click="onConfirm">确定</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(10px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 200;
}

.dialog-content {
  width: 400px;
  background-color: rgba(25, 28, 38, 0.3);
  backdrop-filter: blur(30px) saturate(1.2);
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.05);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  text-align: center;
}

.dialog-content h3 {
  margin: 0;
  color: #fff;
  font-size: 1.25rem;
}

.dialog-content p {
  margin: 0;
  color: var(--ev-c-text-2);
}

.dialog-actions {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 1rem;
}

.btn {
  padding: 10px 20px;
  border-radius: 8px;
  border: none;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.cancel-btn {
  background-color: rgba(255, 255, 255, 0.1);
  color: #fff;
}
.cancel-btn:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.confirm-btn {
  background-color: #c53030;
  color: white;
}
.confirm-btn:hover {
  background-color: #9b2c2c;
}

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.25s ease;
}
.dialog-fade-enter-active .dialog-content,
.dialog-fade-leave-active .dialog-content {
  transition: transform 0.25s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}
.dialog-fade-enter-from .dialog-content,
.dialog-fade-leave-to .dialog-content {
  transform: scale(0.95);
}
</style>