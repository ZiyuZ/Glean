<script setup lang="ts" generic="T extends string">
import type { HTMLAttributes } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { cn } from '@/lib/utils'

export interface SegmentedOption<V extends string = string> {
  value: V
  label: string
  style?: Record<string, string>
}

const props = withDefaults(
  defineProps<{
    modelValue: T
    options: SegmentedOption<T>[]
    columns?: 2 | 3 | 4 | 'auto'
    class?: HTMLAttributes['class']
  }>(),
  {
    columns: 'auto',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: T]
}>()

const gridClass = {
  auto: 'inline-flex',
  2: 'grid grid-cols-2 w-full',
  3: 'grid grid-cols-3 w-full',
  4: 'grid grid-cols-4 w-full',
}

function handleUpdate(value: unknown) {
  if (typeof value === 'string' && value) {
    emit('update:modelValue', value as T)
  }
}
</script>

<template>
  <ToggleGroupRoot
    type="single"
    :model-value="modelValue"
    :class="cn('gap-1 rounded-xl bg-muted p-1', gridClass[columns], props.class)"
    @update:model-value="handleUpdate"
  >
    <ToggleGroupItem
      v-for="opt in options"
      :key="opt.value"
      :value="opt.value"
      :style="opt.style"
      class="inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 text-muted-foreground hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
    >
      {{ opt.label }}
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>
