<script setup lang="ts">
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { ref } from 'vue'

withDefaults(
  defineProps<{
    show: boolean
    title: string
    subtitle?: string
    maxHeightClass?: string
  }>(),
  {
    maxHeightClass: 'max-h-[82vh]',
  },
)

const emit = defineEmits<{
  close: []
}>()

// 支持顶部拖动手柄下滑关闭
const dragOffsetY = ref(0)
const isDraggingHandle = ref(false)
let startY = 0

function onHandleTouchStart(e: TouchEvent) {
  const touch = e.touches[0]
  if (!touch) return
  startY = touch.clientY
  isDraggingHandle.value = true
  dragOffsetY.value = 0
}

function onHandleTouchMove(e: TouchEvent) {
  if (!isDraggingHandle.value) return
  const touch = e.touches[0]
  if (!touch) return
  const dy = touch.clientY - startY
  dragOffsetY.value = dy > 0 ? dy : 0
}

function onHandleTouchEnd() {
  if (!isDraggingHandle.value) return
  isDraggingHandle.value = false
  if (dragOffsetY.value > 72) {
    dragOffsetY.value = 0
    emit('close')
  } else {
    dragOffsetY.value = 0
  }
}

function onOpenChange(open: boolean) {
  if (!open) {
    dragOffsetY.value = 0
    emit('close')
  }
}
</script>

<template>
  <DialogRoot :open="show" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay class="glean-overlay fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
      <div class="fixed inset-x-0 bottom-0 z-50 flex pointer-events-none" :class="maxHeightClass">
        <DialogContent
          class="glean-sheet pointer-events-auto w-full bg-card text-card-foreground rounded-t-2xl shadow-2xl border-t border-border flex flex-col overflow-hidden focus:outline-none"
          :style="{
            transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
            transition: isDraggingHandle ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
          }"
          :aria-describedby="undefined"
        >
          <!-- Drag Handle + Fixed Header -->
          <div
            class="shrink-0 border-b border-border touch-none"
            @touchstart.passive="onHandleTouchStart"
            @touchmove.passive="onHandleTouchMove"
            @touchend="onHandleTouchEnd"
            @touchcancel="onHandleTouchEnd"
          >
            <div class="flex justify-center pt-2.5 pb-1">
              <div class="h-1 w-9 rounded-full bg-muted-foreground/25" />
            </div>
            <div class="flex items-center justify-between px-5 pb-3 pt-1">
              <div class="flex items-baseline gap-2 min-w-0">
                <DialogTitle class="text-base font-semibold text-foreground truncate">
                  {{ title }}
                </DialogTitle>
                <span v-if="subtitle" class="text-xs font-normal text-muted-foreground tabular-nums shrink-0">
                  {{ subtitle }}
                </span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <slot name="header-actions" />
              </div>
            </div>
          </div>

          <!-- Content Slot -->
          <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
            <slot />
          </div>
        </DialogContent>
      </div>
    </DialogPortal>
  </DialogRoot>
</template>
