<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/lib/utils'

interface Props {
  modelValue: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  min: 0,
  max: 100,
  step: 1,
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
  valueCommit: [value: number]
}>()

const internalValue = computed({
  get: () => [props.modelValue],
  set: (val: number[]) => {
    if (val[0] !== undefined) {
      emit('update:modelValue', val[0])
    }
  },
})

function handleCommit(val: number[]) {
  if (val[0] !== undefined) {
    emit('valueCommit', val[0])
  }
}
</script>

<template>
  <SliderRoot
    v-model="internalValue"
    :min="min"
    :max="max"
    :step="step"
    :disabled="disabled"
    :class="cn('relative flex w-full touch-none select-none items-center py-2', props.class)"
    @value-commit="handleCommit"
  >
    <SliderTrack class="relative h-1.5 w-full grow overflow-hidden rounded-full bg-secondary">
      <SliderRange class="absolute h-full bg-primary" />
    </SliderTrack>
    <SliderThumb
      class="block h-4 w-4 rounded-full border-2 border-primary bg-card shadow-sm transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-110 disabled:pointer-events-none disabled:opacity-50 cursor-grab active:cursor-grabbing"
    />
  </SliderRoot>
</template>
