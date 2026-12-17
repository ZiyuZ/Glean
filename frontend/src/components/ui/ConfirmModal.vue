<script setup lang="ts">
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline'
import BaseModal from './BaseModal.vue'
import Button from './Button.vue'

interface Props {
  show: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  type?: 'danger' | 'info'
  loading?: boolean
}

withDefaults(defineProps<Props>(), {
  confirmLabel: '确定',
  cancelLabel: '取消',
  type: 'danger',
  loading: false,
})

const emit = defineEmits<{
  confirm: []
  close: []
}>()
</script>

<template>
  <BaseModal :show="show" :title="title" :show-header="false" max-width="lg" @close="emit('close')">
    <div class="sm:flex sm:items-start">
      <!-- Icon -->
      <div
        class="mx-auto flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full sm:mx-0 sm:h-10 sm:w-10"
        :class="type === 'danger' ? 'bg-destructive/10' : 'bg-secondary'"
      >
        <ExclamationTriangleIcon
          class="h-5 w-5"
          :class="type === 'danger' ? 'text-destructive' : 'text-foreground'"
        />
      </div>

      <!-- Content -->
      <div class="mt-3 text-center sm:ml-4 sm:mt-0 sm:text-left">
        <h3 class="text-base font-semibold leading-6 text-foreground">
          {{ title }}
        </h3>
        <div class="mt-1.5 text-sm text-muted-foreground leading-relaxed">
          {{ message }}
          <slot name="extra" />
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
      <Button variant="outline" class="w-full sm:w-auto" @click="emit('close')">
        {{ cancelLabel }}
      </Button>
      <Button
        :variant="type === 'danger' ? 'destructive' : 'default'"
        :disabled="loading"
        class="w-full sm:w-auto"
        @click="emit('confirm')"
      >
        {{ loading ? '处理中...' : confirmLabel }}
      </Button>
    </div>
  </BaseModal>
</template>
