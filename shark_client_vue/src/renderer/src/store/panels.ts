import { reactive, type Ref } from 'vue'

// 我们存储每个面板的根元素 ref
export const panels = reactive<Set<Ref<HTMLDivElement | null>>>(new Set())

export function registerPanel(panelRef: Ref<HTMLDivElement | null>) {
  panels.add(panelRef)
}

export function unregisterPanel(panelRef: Ref<HTMLDivElement | null>) {
  panels.delete(panelRef)
}
