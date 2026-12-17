import { useLocalStorage } from '@vueuse/core'
import { computed } from 'vue'

export type ReaderFontFamily = 'noto-serif' | 'lxgw-wenkai' | 'noto-sans' | 'system'

export const READER_FONT_OPTIONS: { value: ReaderFontFamily; label: string; css: string }[] = [
  {
    value: 'noto-sans',
    label: '思源黑体',
    css: "'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  },
  { value: 'noto-serif', label: '思源宋体', css: "'Noto Serif SC', 'Songti SC', 'STSong', Georgia, serif" },
  { value: 'lxgw-wenkai', label: '霞鹜文楷', css: "'LXGW WenKai Screen', 'Kaiti SC', 'STKaiti', serif" },
  { value: 'system', label: '系统默认', css: 'inherit' },
]

const LEGACY_FONT_MAP: Record<string, ReaderFontFamily> = {
  serif: 'noto-serif',
  kai: 'lxgw-wenkai',
  sans: 'noto-sans',
  system: 'system',
}

export function getReaderFontCss(family: ReaderFontFamily): string {
  return READER_FONT_OPTIONS.find((o) => o.value === family)?.css ?? READER_FONT_OPTIONS[0]!.css
}

/**
 * 阅读器配置
 */
export interface ReaderConfig {
  fontSize: number // 字体大小（px）
  fontFamily: ReaderFontFamily // 字体
  lineHeight: number // 行高（倍数）
  theme: 'light' | 'dark' | 'sepia' | 'night' // 主题
  brightness: number // 亮度（0-100）
  paddingX: number // 水平边距
  paddingY: number // 垂直边距
  margin: number // 段落间距（px）
  enableAnimation: boolean // 是否开启翻页动画
}

const defaultConfig: ReaderConfig = {
  fontSize: 21,
  fontFamily: 'noto-sans',
  lineHeight: 1.8,
  theme: 'sepia',
  brightness: 100,
  paddingX: 16,
  paddingY: 12,
  margin: 16,
  enableAnimation: false,
}

/**
 * 使用阅读器配置
 */
export function useReaderConfig() {
  const config = useLocalStorage<ReaderConfig>('reader-config', { ...defaultConfig }, { mergeDefaults: true })

  const fontSize = computed({
    get: () => config.value.fontSize,
    set: (value) => {
      config.value.fontSize = value
    },
  })

  const fontFamily = computed<ReaderFontFamily>({
    get: () => {
      const raw = config.value.fontFamily as string | undefined
      if (!raw) return defaultConfig.fontFamily
      if (READER_FONT_OPTIONS.some((o) => o.value === raw)) return raw as ReaderFontFamily
      return LEGACY_FONT_MAP[raw] ?? defaultConfig.fontFamily
    },
    set: (value) => {
      config.value.fontFamily = value
    },
  })

  const lineHeight = computed({
    get: () => config.value.lineHeight,
    set: (value) => {
      config.value.lineHeight = value
    },
  })

  const theme = computed({
    get: () => config.value.theme,
    set: (value) => {
      config.value.theme = value
    },
  })

  const brightness = computed({
    get: () => config.value.brightness,
    set: (value) => {
      config.value.brightness = value
    },
  })

  const paddingX = computed({
    get: () => config.value.paddingX ?? defaultConfig.paddingX,
    set: (v) => (config.value.paddingX = v),
  })

  const paddingY = computed({
    get: () => config.value.paddingY ?? defaultConfig.paddingY,
    set: (v) => (config.value.paddingY = v),
  })

  const enableAnimation = computed({
    get: () => config.value.enableAnimation ?? defaultConfig.enableAnimation,
    set: (v) => (config.value.enableAnimation = v),
  })

  const margin = computed({
    get: () => config.value.margin ?? defaultConfig.margin,
    set: (v) => (config.value.margin = v),
  })

  function resetConfig() {
    config.value = { ...defaultConfig }
  }

  return {
    config,
    fontSize,
    fontFamily,
    lineHeight,
    theme,
    brightness,
    paddingX,
    paddingY,
    margin,
    enableAnimation,
    resetConfig,
  }
}
