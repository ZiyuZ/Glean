<script setup lang="ts">
import type { Component } from 'vue'
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import Button from '@/components/ui/Button.vue'
import Input from '@/components/ui/Input.vue'

defineProps<{
  title?: string
  subtitle?: string
  actionIcon?: Component
  actionLoading?: boolean
  actionTitle?: string
  searchModelValue?: string
  searchPlaceholder?: string
  showSearch?: boolean
}>()

const emit = defineEmits<{
  action: []
  'update:searchModelValue': [value: string]
  searchInput: []
}>()

function onSearchUpdate(value: string) {
  emit('update:searchModelValue', value)
  emit('searchInput')
}

function clearSearch() {
  emit('update:searchModelValue', '')
  emit('searchInput')
}
</script>

<template>
  <header
    class="sticky top-0 z-40 bg-card/85 backdrop-blur-md border-b border-border transition-colors duration-200 pt-[env(safe-area-inset-top)]"
  >
    <div class="max-w-5xl mx-auto px-4 py-3">
      <div class="flex items-center justify-between">
        <!-- Left: Title & Subtitle -->
        <div>
          <slot name="title">
            <h1 v-if="title" class="text-xl font-bold tracking-tight text-foreground">
              {{ title }}
            </h1>
          </slot>
          <slot name="subtitle">
            <p v-if="subtitle" class="text-xs text-muted-foreground mt-0.5">
              {{ subtitle }}
            </p>
          </slot>
        </div>

        <!-- Right: Actions -->
        <div class="flex items-center gap-2">
          <slot name="actions">
            <Button
              v-if="actionIcon"
              variant="ghost"
              size="icon"
              :disabled="actionLoading"
              :title="actionTitle"
              @click="$emit('action')"
            >
              <component
                :is="actionIcon"
                class="w-5 h-5 text-muted-foreground"
                :class="{ 'animate-spin': actionLoading }"
              />
            </Button>
          </slot>
        </div>
      </div>

      <!-- Search Bar Integrated -->
      <div v-if="showSearch" class="mt-3 relative">
        <Input
          :model-value="searchModelValue"
          :placeholder="searchPlaceholder || '搜索...'"
          class="pl-9 pr-9 bg-muted/60 border-transparent focus-visible:bg-card focus-visible:border-input"
          @update:model-value="onSearchUpdate"
        />
        <div class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          <MagnifyingGlassIcon class="w-4 h-4" />
        </div>
        <button
          v-if="searchModelValue"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
          @click="clearSearch"
        >
          <XMarkIcon class="w-4 h-4" />
        </button>
      </div>

      <!-- Bottom: Extended content -->
      <div v-if="$slots.bottom" class="mt-3">
        <slot name="bottom" />
      </div>
    </div>
  </header>
</template>
