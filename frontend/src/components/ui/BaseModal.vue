<script setup lang="ts">
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'

interface Props {
  show?: boolean
  title?: string
  showClose?: boolean
  showHeader?: boolean
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
}

withDefaults(defineProps<Props>(), {
  show: false,
  showClose: true,
  showHeader: true,
  maxWidth: 'xl',
})

const emit = defineEmits<{
  close: []
}>()

const maxWidthClasses = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl',
  '2xl': 'sm:max-w-2xl',
}

function onOpenChange(open: boolean) {
  if (!open) {
    emit('close')
  }
}
</script>

<template>
  <DialogRoot :open="show" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay class="glean-overlay fixed inset-0 z-50 bg-black/50 backdrop-blur-xs" />
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto pointer-events-none"
      >
        <DialogContent
          class="glean-modal pointer-events-auto relative w-[95%] sm:w-full rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl focus:outline-none"
          :class="[maxWidthClasses[maxWidth]]"
          :aria-describedby="undefined"
        >
          <!-- Header -->
          <div v-if="showHeader" class="flex justify-between items-center mb-5">
            <DialogTitle class="text-base font-semibold leading-6 text-foreground">
              <slot name="title">
                {{ title }}
              </slot>
            </DialogTitle>

            <button
              v-if="showClose"
              type="button"
              class="rounded-full p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent focus:outline-none transition-colors cursor-pointer"
              @click="emit('close')"
            >
              <XMarkIcon class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <DialogTitle v-else class="sr-only">
            {{ title || '对话框' }}
          </DialogTitle>

          <!-- Main Content -->
          <slot />
        </DialogContent>
      </div>
    </DialogPortal>
  </DialogRoot>
</template>
