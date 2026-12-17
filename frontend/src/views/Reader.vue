<script setup lang="ts">
import {
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ChevronDoubleDownIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ChevronDoubleUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Cog6ToothIcon,
  ListBulletIcon,
} from '@heroicons/vue/24/outline'
import { useHead } from '@unhead/vue'
import { useDebounceFn } from '@vueuse/core'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import ReaderSettings from '@/components/reader/ReaderSettings.vue'
import ReaderTOC from '@/components/reader/ReaderTOC.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import Button from '@/components/ui/Button.vue'
import Slider from '@/components/ui/Slider.vue'
import { getReaderFontCss, useReaderConfig } from '@/composables/useReader'
import { useReaderStore } from '@/stores/reader'
import { useSystemStore } from '@/stores/system'

const route = useRoute()
const router = useRouter()
const readerStore = useReaderStore()
const systemStore = useSystemStore()
const {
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
} = useReaderConfig()

// --- State ---
const contentRef = ref<HTMLElement | null>(null)
const tocRef = ref<InstanceType<typeof ReaderTOC> | null>(null)
const currentPage = ref(0)
const totalPages = ref(1)
const isMenuOpen = ref(false)
const showTOC = ref(false)
const showSettings = ref(false)
const isSliderDragging = ref(false)

// --- Swipe Gesture State ---
const isSwipeDragging = ref(false)
const swipeOffset = ref(0)
const isSuppressingTransition = ref(false)
const chapterEnterOffset = ref(0)
let touchStartX = 0
let touchStartY = 0
let touchStartTime = 0
let rawDeltaX = 0
let swipeLock: 'none' | 'horizontal' | 'vertical' = 'none'
let suppressNextClick = false
let suppressClickTimer: number | null = null

const isDragging = computed(() => isSliderDragging.value || isSwipeDragging.value)
const isOffline = computed(() => !systemStore.isServerReachable || systemStore.isOfflineMode)

// --- Theme & Styles ---
const themeColors = computed(() => {
  const themes = {
    light: { bg: '#fbfbfb', text: '#333333' },
    sepia: { bg: '#f4ecd8', text: '#5b4636' },
    dark: { bg: '#1a1a1a', text: '#cecece' },
    night: { bg: '#000000', text: '#888888' },
  }
  return themes[theme.value]
})

useHead({
  title: computed(() => readerStore.currentBook?.title),
  meta: [
    {
      name: 'theme-color',
      content: computed(() => {
        if (isMenuOpen.value) {
          if (theme.value === 'dark' || theme.value === 'night') return '#111827'
          return '#ffffff'
        }
        return themeColors.value.bg
      }),
    },
  ],
})

const containerStyle = computed(() => ({
  backgroundColor: themeColors.value.bg,
  color: themeColors.value.text,
}))

// 使用纯黑遮罩调暗替代 filter: brightness()，避免移动端合成性能损耗
const brightnessOverlayOpacity = computed(() => {
  const clamped = Math.min(100, Math.max(10, brightness.value))
  return ((100 - clamped) / 100) * 0.75
})

// 阅读进度百分比（按全书章节 + 当前章内页码估算）
const bookProgressPercent = computed(() => {
  const totalChapters = readerStore.chapters.length
  const chIdx = readerStore.currentChapterIndex
  if (!totalChapters || chIdx === null) return 0
  const pageRatio = totalPages.value > 0 ? (currentPage.value + 1) / totalPages.value : 0
  const pct = ((chIdx + pageRatio) / totalChapters) * 100
  return Math.min(100, Math.max(0, Math.round(pct * 10) / 10))
})

// Styles for the paging content
const contentTextStyle = computed(() => {
  const extraOffset = swipeOffset.value + chapterEnterOffset.value
  return {
    fontSize: `${fontSize.value}px`,
    fontFamily: getReaderFontCss(fontFamily.value),
    lineHeight: lineHeight.value,
    columnGap: `${paddingX.value * 2}px`,
    paddingTop: `calc(${paddingY.value}px + env(safe-area-inset-top) + 26px)`,
    paddingBottom: `calc(${paddingY.value}px + env(safe-area-inset-bottom) + 28px)`,
    paddingLeft: `${paddingX.value}px`,
    paddingRight: `${paddingX.value}px`,
    transform:
      extraOffset !== 0
        ? `translateX(calc(-${currentPage.value * 100}vw + ${extraOffset}px))`
        : `translateX(-${currentPage.value * 100}vw)`,
    transition:
      enableAnimation.value && !isDragging.value && !isSuppressingTransition.value
        ? 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none',
    willChange: isSwipeDragging.value || chapterEnterOffset.value !== 0 ? 'transform' : 'auto',
  }
})

// --- Content Processing ---
const paragraphs = computed(() => {
  if (!readerStore.currentContent) return []
  return readerStore.currentContent
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => line.trim())
})

// --- Core Logic: Rendering ---
async function updateMetrics() {
  await nextTick()
  if (!contentRef.value) return

  const fullWidth = contentRef.value.scrollWidth
  const viewWidth = window.innerWidth
  totalPages.value = Math.max(1, Math.ceil(fullWidth / viewWidth))

  if (currentPage.value >= totalPages.value) {
    currentPage.value = totalPages.value - 1
  }
}

// --- Navigation ---
function nextPage() {
  if (currentPage.value < totalPages.value - 1) {
    currentPage.value++
  } else if (readerStore.hasNextChapter) {
    void loadChapter(readerStore.currentChapterIndex! + 1, 'start', 'next')
  } else {
    void finishBook()
  }
}

async function finishBook() {
  if (readerStore.currentBook && !readerStore.currentBook.is_finished) {
    try {
      await readerStore.saveProgress(readerStore.currentContent.length)
      await readerStore.markFinished(true)
      toast.success('恭喜，您已读完本书！', {
        description: readerStore.currentBook.title,
      })
    } catch (e) {
      console.error(e)
    }
  }
}

function prevPage() {
  if (currentPage.value > 0) {
    currentPage.value--
  } else if (readerStore.hasPreviousChapter) {
    void loadChapter(readerStore.currentChapterIndex! - 1, 'end', 'prev')
  }
}

function prevChapter() {
  if (readerStore.hasPreviousChapter) {
    void loadChapter(readerStore.currentChapterIndex! - 1, 'start', 'prev')
  }
}

function nextChapter() {
  if (readerStore.hasNextChapter) {
    void loadChapter(readerStore.currentChapterIndex! + 1, 'start', 'next')
  }
}

async function loadChapter(
  index: number,
  position: 'start' | 'end' = 'start',
  direction: 'next' | 'prev' | 'none' = 'none',
) {
  if (!readerStore.currentBook) return

  await saveProgress()
  const ok = await readerStore.loadChapter(index)
  if (!ok) return

  // 切章时先关闭过渡动画，避免从旧页码直接反向滑回新页码
  isSuppressingTransition.value = true
  await updateMetrics()
  currentPage.value = position === 'start' ? 0 : Math.max(0, totalPages.value - 1)

  if (enableAnimation.value && direction !== 'none') {
    // 将新章节放到同方向的屏幕外一页，再平滑滑入，保持翻页方向一致
    chapterEnterOffset.value = direction === 'next' ? window.innerWidth : -window.innerWidth
    await nextTick()
    // 强制触发一次回流，确保起始位置生效
    void contentRef.value?.offsetWidth
    isSuppressingTransition.value = false
    chapterEnterOffset.value = 0
  } else {
    chapterEnterOffset.value = 0
    await nextTick()
    void contentRef.value?.offsetWidth
    isSuppressingTransition.value = false
  }
}

async function init() {
  const bookId = Number(route.params.bookId)
  if (Number.isNaN(bookId)) {
    router.push('/')
    return
  }
  try {
    await readerStore.loadBook(bookId)
    await updateMetrics()

    if (readerStore.currentBook?.chapter_offset && readerStore.currentContent) {
      const contentLength = readerStore.currentContent.length
      if (contentLength > 0) {
        const progress = readerStore.currentBook.chapter_offset / contentLength
        const page = Math.round(progress * totalPages.value)
        currentPage.value = Math.min(Math.max(0, page), totalPages.value - 1)
      }
    }
  } catch (e) {
    console.error(e)
    router.push('/')
  }
}

async function saveProgress() {
  if (readerStore.currentBook && readerStore.currentChapterIndex !== null) {
    let offset = 0
    if (readerStore.currentContent) {
      const contentLength = readerStore.currentContent.length
      if (totalPages.value <= 1 || currentPage.value === totalPages.value - 1) {
        offset = contentLength
      } else {
        const progress = currentPage.value / totalPages.value
        offset = Math.floor(progress * contentLength)
      }
    }

    await readerStore.saveProgress(offset)
  }
}

// Auto-save progress with debounce
const debouncedSave = useDebounceFn(() => {
  void saveProgress()
}, 2000)

watch(currentPage, () => {
  debouncedSave()
})

// --- Interaction: 3x3 Grid ---
function handleGridClick(index: number) {
  if (suppressNextClick) {
    suppressNextClick = false
    return
  }

  // 1 2 3    ↑ ↑ ↓
  // 4 5 6 => ↓ ○ ↓
  // 7 8 9    ↓ ↓ ↓
  if (index === 5) {
    isMenuOpen.value = !isMenuOpen.value
    return
  }

  if (index === 1 || index === 2) {
    prevPage()
    return
  }

  nextPage()
}

// --- Interaction: Finger-Following Swipe ---
function onTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const touch = e.touches[0]
  if (!touch) return

  // 避让 iOS 屏幕最左边缘的系统返回手势区域
  if (touch.clientX < 14) return

  touchStartX = touch.clientX
  touchStartY = touch.clientY
  touchStartTime = Date.now()
  rawDeltaX = 0
  swipeLock = 'none'
  swipeOffset.value = 0
  isSwipeDragging.value = false
}

function onTouchMove(e: TouchEvent) {
  if (e.touches.length !== 1 || touchStartTime === 0) return
  const touch = e.touches[0]
  if (!touch) return

  const dx = touch.clientX - touchStartX
  const dy = touch.clientY - touchStartY

  if (swipeLock === 'none') {
    if (Math.hypot(dx, dy) < 8) return
    if (Math.abs(dx) > Math.abs(dy)) {
      swipeLock = 'horizontal'
      isSwipeDragging.value = true
    } else {
      swipeLock = 'vertical'
      return
    }
  }

  if (swipeLock !== 'horizontal') return

  e.preventDefault()
  rawDeltaX = dx

  const atFirstPage = currentPage.value === 0
  const atLastPage = currentPage.value >= totalPages.value - 1
  const pullingPastEdge = (dx > 0 && atFirstPage) || (dx < 0 && atLastPage)
  const viewWidth = window.innerWidth

  if (pullingPastEdge) {
    // 章节首尾页增加阻尼感
    swipeOffset.value = Math.sign(dx) * Math.min(viewWidth * 0.35, Math.abs(dx) * 0.35)
  } else {
    swipeOffset.value = Math.max(-viewWidth, Math.min(viewWidth, dx))
  }
}

function finishSwipe(cancelled = false) {
  if (swipeLock === 'horizontal') {
    const elapsed = Math.max(1, Date.now() - touchStartTime)
    const velocity = rawDeltaX / elapsed // px / ms
    const viewWidth = window.innerWidth
    const distanceThreshold = viewWidth * 0.22
    const shouldTurn =
      !cancelled &&
      (Math.abs(rawDeltaX) > distanceThreshold || (Math.abs(rawDeltaX) > 30 && Math.abs(velocity) > 0.35))

    isSwipeDragging.value = false
    swipeOffset.value = 0

    // 阻止 touchend 后的合成 click 触发 3x3 网格
    suppressNextClick = true
    if (suppressClickTimer !== null) window.clearTimeout(suppressClickTimer)
    suppressClickTimer = window.setTimeout(() => {
      suppressNextClick = false
      suppressClickTimer = null
    }, 320)

    if (shouldTurn) {
      if (rawDeltaX > 0) {
        prevPage()
      } else {
        nextPage()
      }
    }
  }

  touchStartTime = 0
  rawDeltaX = 0
  swipeLock = 'none'
  isSwipeDragging.value = false
  swipeOffset.value = 0
}

// --- Interaction: Keyboard Paging ---
function onKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

  if (e.key === 'Escape') {
    if (showTOC.value || showSettings.value || isMenuOpen.value) {
      showTOC.value = false
      showSettings.value = false
      isMenuOpen.value = false
    }
    return
  }

  if (showTOC.value || showSettings.value) return

  if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
    e.preventDefault()
    nextPage()
  } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
    e.preventDefault()
    prevPage()
  }
}

function handleManualCache() {
  void readerStore.cacheUpcomingChapters(30, false)
}

// --- Lifecycle ---
onMounted(() => {
  void init()
  window.addEventListener('resize', updateMetrics)
  window.addEventListener('keydown', onKeyDown)
  if (typeof document !== 'undefined' && 'fonts' in document) {
    void document.fonts.ready.then(() => {
      void updateMetrics()
    })
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', updateMetrics)
  window.removeEventListener('keydown', onKeyDown)
  if (suppressClickTimer !== null) {
    window.clearTimeout(suppressClickTimer)
  }
  void saveProgress()
  readerStore.reset()
})

watch([fontSize, fontFamily, lineHeight, paddingX, paddingY, margin], updateMetrics)
</script>

<template>
  <div
    class="reader-app relative w-full h-full overflow-hidden select-none transition-colors duration-300"
    :style="containerStyle"
  >
    <!-- 3x3 Interaction Grid Overlay + Finger-Following Swipe Layer -->
    <div
      v-if="!isMenuOpen && !showSettings && !showTOC"
      class="absolute inset-0 z-40 grid grid-cols-3 grid-rows-3 touch-pan-y"
      @touchstart.passive="onTouchStart"
      @touchmove="onTouchMove"
      @touchend="finishSwipe(false)"
      @touchcancel="finishSwipe(true)"
    >
      <div v-for="i in 9" :key="i" class="cursor-pointer" @click.stop="handleGridClick(i)" />
    </div>

    <!-- Mask to close menu when clicking outside (if menu is open) -->
    <div
      v-else
      class="absolute inset-0 z-40"
      @click="
        isMenuOpen = false;
        showSettings = false;
        showTOC = false
      "
    />

    <!-- Subtle Persistent HUD: Top Chapter Title -->
    <div
      class="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+6px)] pb-1 text-xs opacity-60"
    >
      <span class="truncate">{{ readerStore.currentChapter?.title || readerStore.currentBook?.title }}</span>
    </div>

    <!-- Subtle Persistent HUD: Bottom Progress & Page Number -->
    <div
      class="pointer-events-none absolute bottom-0 inset-x-0 z-20 flex items-center justify-between px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+8px)] text-xs tabular-nums opacity-60"
    >
      <div class="flex items-center gap-2">
        <span>{{ bookProgressPercent }}%</span>
        <span
          v-if="isOffline"
          class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 font-medium text-[11px]"
        >
          离线
        </span>
      </div>
      <span>{{ currentPage + 1 }} / {{ totalPages }}</span>
    </div>

    <!-- Header -->
    <transition
      enter-active-class="transition duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="-translate-y-full opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-180 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="-translate-y-full opacity-0"
    >
      <div
        v-if="isMenuOpen"
        class="absolute top-0 left-0 w-full z-50 bg-card/95 backdrop-blur-md shadow-xs border-b border-border pt-[env(safe-area-inset-top)]"
        @click.stop
      >
        <div class="px-3 flex justify-between items-center h-14">
          <div class="flex items-center gap-2 text-foreground overflow-hidden">
            <Button variant="ghost" size="icon" @click="router.back()">
              <ArrowLeftIcon class="w-5 h-5" />
            </Button>
            <div class="min-w-0">
              <p class="font-medium text-sm truncate">
                {{ readerStore.currentBook?.title }}
              </p>
              <p class="text-[11px] text-muted-foreground tabular-nums">
                已离线缓存 {{ readerStore.cachedChapterIndices.size }} / {{ readerStore.chapters.length }} 章
              </p>
            </div>
          </div>
          <div class="flex gap-1 flex-shrink-0 text-foreground">
            <Button
              v-if="!isOffline"
              variant="ghost"
              size="icon"
              :disabled="readerStore.isCachingChapters"
              title="缓存后续 30 章"
              @click="handleManualCache"
            >
              <ArrowDownTrayIcon
                class="w-5 h-5"
                :class="{ 'animate-pulse text-emerald-500': readerStore.isCachingChapters }"
              />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="目录"
              @click="
                showTOC = true;
                isMenuOpen = false
              "
            >
              <ListBulletIcon class="w-5 h-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="阅读设置"
              @click="
                showSettings = true;
                isMenuOpen = false
              "
            >
              <Cog6ToothIcon class="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Footer -->
    <transition
      enter-active-class="transition duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="translate-y-full opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-180 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-full opacity-0"
    >
      <div
        v-if="isMenuOpen"
        class="absolute bottom-0 left-0 w-full z-50 bg-card/95 backdrop-blur-md shadow-xs border-t border-border pb-[env(safe-area-inset-bottom)]"
        @click.stop
      >
        <div class="px-2 py-2.5">
          <div class="flex items-center gap-1">
            <!-- Prev Chapter Button -->
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 shrink-0"
              :disabled="!readerStore.hasPreviousChapter"
              @click="prevChapter"
            >
              <ChevronDoubleLeftIcon class="w-4 h-4 text-muted-foreground" />
            </Button>

            <!-- Prev Page Button -->
            <Button variant="ghost" size="icon" class="h-8 w-8 shrink-0" @click="prevPage">
              <ChevronLeftIcon class="w-4 h-4 text-muted-foreground" />
            </Button>

            <span class="text-xs text-muted-foreground font-medium tabular-nums min-w-[1.5rem] text-right">
              {{ currentPage + 1 }}
            </span>

            <Slider
              v-model="currentPage"
              :min="0"
              :max="Math.max(0, totalPages - 1)"
              :step="1"
              class="flex-1 mx-2"
              @pointerdown="isSliderDragging = true"
              @pointerup="isSliderDragging = false"
              @value-commit="isSliderDragging = false"
            />

            <span class="text-xs text-muted-foreground font-medium tabular-nums min-w-[1.5rem]">{{
              totalPages
            }}</span>

            <!-- Next Page Button -->
            <Button variant="ghost" size="icon" class="h-8 w-8 shrink-0" @click="nextPage">
              <ChevronRightIcon class="w-4 h-4 text-muted-foreground" />
            </Button>

            <!-- Next Chapter Button -->
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 shrink-0"
              :disabled="!readerStore.hasNextChapter"
              @click="nextChapter"
            >
              <ChevronDoubleRightIcon class="w-4 h-4 text-muted-foreground" />
            </Button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Content Area: Paging Mode -->
    <div class="absolute inset-0 z-0 overflow-hidden">
      <div
        ref="contentRef"
        class="column-content h-full w-screen [column-width:90vw] [column-fill:auto]"
        :style="contentTextStyle"
      >
        <div v-if="readerStore.loading" class="h-full w-full flex items-center justify-center">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-current opacity-50" />
        </div>
        <template v-else>
          <h1 class="text-2xl font-bold mb-8 mt-4">
            {{ readerStore.currentChapter?.title }}
          </h1>
          <p
            v-for="(para, i) in paragraphs"
            :key="i"
            class="reader-paragraph"
            :style="{ marginBottom: `${margin}px` }"
          >
            {{ para }}
          </p>
        </template>
      </div>
    </div>

    <!-- Brightness Dimming Overlay (GPU friendly) -->
    <div
      v-if="brightnessOverlayOpacity > 0"
      class="pointer-events-none fixed inset-0 z-[60] bg-black transition-opacity duration-150"
      :style="{ opacity: brightnessOverlayOpacity }"
    />

    <!-- TOC BottomSheet -->
    <BottomSheet
      :show="showTOC"
      title="目录"
      :subtitle="`${readerStore.chapters.length} 章节`"
      max-height-class="max-h-[85vh]"
      @close="showTOC = false"
    >
      <template #header-actions>
        <button
          class="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 active:scale-95 transition-all text-gray-500 dark:text-gray-400"
          title="回到顶部"
          @click="tocRef?.scrollToTop()"
        >
          <ChevronDoubleUpIcon class="w-4 h-4" />
        </button>
        <button
          class="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 active:scale-95 transition-all text-gray-500 dark:text-gray-400"
          title="跳到底部"
          @click="tocRef?.scrollToBottom()"
        >
          <ChevronDoubleDownIcon class="w-4 h-4" />
        </button>
      </template>

      <ReaderTOC
        ref="tocRef"
        :chapters="readerStore.chapters"
        :current-chapter-index="readerStore.currentChapterIndex"
        :has-book="!!readerStore.currentBook"
        :cached-indices="readerStore.cachedChapterIndices"
        :is-offline="isOffline"
        @jump-to-chapter="
          (i) => {
            loadChapter(i)
            showTOC = false
          }
        "
      />
    </BottomSheet>

    <!-- Settings BottomSheet -->
    <BottomSheet
      :show="showSettings"
      title="阅读设置"
      max-height-class="max-h-[78vh]"
      @close="showSettings = false"
    >
      <template #header-actions>
        <button
          type="button"
          class="text-xs font-medium text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 px-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          @click="resetConfig"
        >
          恢复默认
        </button>
      </template>

      <ReaderSettings />
    </BottomSheet>
  </div>
</template>

<style scoped>
.reader-paragraph {
  text-indent: 2em;
  text-align: justify;
  break-inside: auto;
  orphans: 1;
  widows: 1;
  overflow-wrap: break-word;
}
</style>
