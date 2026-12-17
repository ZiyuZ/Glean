<script setup lang="ts">
import type { ReaderConfig } from '@/composables/useReader'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { computed } from 'vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import Slider from '@/components/ui/Slider.vue'
import { READER_FONT_OPTIONS, useReaderConfig } from '@/composables/useReader'

interface ThemeOption {
  value: ReaderConfig['theme']
  label: string
  bg: string
  text: string
}

const themeOptions: ThemeOption[] = [
  { value: 'light', label: '明亮', bg: '#fbfbfb', text: '#27272a' },
  { value: 'sepia', label: '护眼', bg: '#f4ecd8', text: '#5b4636' },
  { value: 'dark', label: '深色', bg: '#1a1a1a', text: '#cecece' },
  { value: 'night', label: '夜间', bg: '#000000', text: '#888888' },
]

const { fontSize, fontFamily, lineHeight, theme, brightness, paddingX, paddingY, margin, enableAnimation } =
  useReaderConfig()

const fontSegmentedOptions = READER_FONT_OPTIONS.map((opt) => ({
  value: opt.value,
  label: opt.label,
  style: { fontFamily: opt.css },
}))

const animationValue = computed({
  get: () => (enableAnimation.value ? 'on' : 'off'),
  set: (v: 'on' | 'off') => {
    enableAnimation.value = v === 'on'
  },
})

const animationOptions: { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: '开启' },
  { value: 'off', label: '关闭' },
]

function onThemeChange(value: unknown) {
  if (typeof value === 'string' && value) {
    theme.value = value as ReaderConfig['theme']
  }
}

const settingRanges = {
  fontSize: { min: 12, max: 36, step: 1 },
  lineHeight: { min: 1.2, max: 2.4, step: 0.1 },
  margin: { min: 0, max: 40, step: 1 },
  paddingX: { min: 0, max: 40, step: 1 },
  paddingY: { min: 0, max: 60, step: 1 },
  brightness: { min: 10, max: 100, step: 1 },
}
</script>

<template>
  <div
    data-settings-panel
    class="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-5 pb-[calc(1rem+env(safe-area-inset-bottom))]"
  >
    <div class="divide-y divide-border">
      <!-- Font Size -->
      <div class="grid grid-cols-[68px_1fr] items-center gap-3 py-4">
        <p class="text-sm font-medium text-foreground">字号</p>
        <div class="flex items-center gap-3">
          <span class="text-xs text-muted-foreground">A-</span>
          <Slider
            v-model="fontSize"
            :min="settingRanges.fontSize.min"
            :max="settingRanges.fontSize.max"
            :step="settingRanges.fontSize.step"
            class="flex-1"
          />
          <span class="text-xs text-muted-foreground">A+</span>
          <span class="text-sm font-medium text-foreground tabular-nums min-w-[2rem] text-right">
            {{ fontSize }}
          </span>
        </div>
      </div>

      <!-- Font Family -->
      <div class="grid grid-cols-[68px_1fr] items-center gap-3 py-4">
        <p class="text-sm font-medium text-foreground">字体</p>
        <SegmentedControl v-model="fontFamily" :options="fontSegmentedOptions" :columns="2" />
      </div>

      <!-- Theme -->
      <div class="py-4">
        <p class="text-sm font-medium text-foreground mb-3">背景主题</p>
        <ToggleGroupRoot
          type="single"
          :model-value="theme"
          class="grid grid-cols-4 gap-2.5"
          @update:model-value="onThemeChange"
        >
          <ToggleGroupItem
            v-for="option in themeOptions"
            :key="option.value"
            :value="option.value"
            class="flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 border-border data-[state=on]:border-primary data-[state=on]:shadow-xs data-[state=on]:scale-[1.02]"
            :style="{ backgroundColor: option.bg, color: option.text }"
          >
            <div
              class="w-4 h-4 rounded-full border border-black/15 dark:border-white/15"
              :style="{ backgroundColor: option.bg }"
            />
            <span class="text-xs font-medium">{{ option.label }}</span>
          </ToggleGroupItem>
        </ToggleGroupRoot>
      </div>

      <!-- Line Height, Margin, Padding -->
      <div class="space-y-4 py-4">
        <div class="grid grid-cols-2 gap-5">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-foreground">行高</p>
              <span class="text-xs text-muted-foreground tabular-nums">{{ lineHeight }}</span>
            </div>
            <Slider
              v-model="lineHeight"
              :min="settingRanges.lineHeight.min"
              :max="settingRanges.lineHeight.max"
              :step="settingRanges.lineHeight.step"
            />
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-foreground">段间距</p>
              <span class="text-xs text-muted-foreground tabular-nums">{{ margin }}</span>
            </div>
            <Slider
              v-model="margin"
              :min="settingRanges.margin.min"
              :max="settingRanges.margin.max"
              :step="settingRanges.margin.step"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-5">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-foreground">水平边距</p>
              <span class="text-xs text-muted-foreground tabular-nums">{{ paddingX }}</span>
            </div>
            <Slider
              v-model="paddingX"
              :min="settingRanges.paddingX.min"
              :max="settingRanges.paddingX.max"
              :step="settingRanges.paddingX.step"
            />
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-foreground">垂直边距</p>
              <span class="text-xs text-muted-foreground tabular-nums">{{ paddingY }}</span>
            </div>
            <Slider
              v-model="paddingY"
              :min="settingRanges.paddingY.min"
              :max="settingRanges.paddingY.max"
              :step="settingRanges.paddingY.step"
            />
          </div>
        </div>
      </div>

      <!-- Animation Toggle -->
      <div class="grid grid-cols-[68px_1fr] items-center gap-3 py-4">
        <p class="text-sm font-medium text-foreground">翻页动画</p>
        <SegmentedControl v-model="animationValue" :options="animationOptions" :columns="2" />
      </div>

      <!-- Brightness -->
      <div class="grid grid-cols-[68px_1fr] items-center gap-3 py-4">
        <p class="text-sm font-medium text-foreground">亮度</p>
        <div class="flex items-center gap-3">
          <Slider
            v-model="brightness"
            :min="settingRanges.brightness.min"
            :max="settingRanges.brightness.max"
            :step="settingRanges.brightness.step"
            class="flex-1"
          />
          <span class="text-sm font-medium text-foreground tabular-nums min-w-[2.5rem] text-right">
            {{ brightness }}%
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
