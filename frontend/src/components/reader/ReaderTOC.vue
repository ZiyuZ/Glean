<script setup lang="ts">
import type { Chapter } from '@/types/api'
import { ref } from 'vue'
import Badge from '@/components/ui/Badge.vue'

defineProps<{
  chapters: Chapter[]
  currentChapterIndex: number | null
  hasBook: boolean
  cachedIndices?: Set<number>
  isOffline?: boolean
}>()

const emit = defineEmits<{
  jumpToChapter: [chapterIndex: number]
}>()

const listRef = ref<HTMLElement | null>(null)

function scrollToTop() {
  listRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

function scrollToBottom() {
  if (listRef.value) {
    listRef.value.scrollTo({ top: listRef.value.scrollHeight, behavior: 'smooth' })
  }
}

defineExpose({
  scrollToTop,
  scrollToBottom,
})
</script>

<template>
  <div
    ref="listRef"
    class="flex-1 overflow-y-auto overscroll-contain py-2 px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] no-scrollbar"
  >
    <div class="space-y-1">
      <button
        v-for="(chapter, index) in chapters"
        :key="chapter.id"
        class="w-full text-left px-3.5 py-3 rounded-xl transition-all flex items-center gap-3 group active:scale-[0.99] cursor-pointer"
        :class="[
          currentChapterIndex === chapter.order_index
            ? 'bg-secondary text-foreground font-semibold'
            : isOffline && cachedIndices && !cachedIndices.has(chapter.order_index)
              ? 'opacity-40 text-muted-foreground'
              : 'hover:bg-accent/70 text-foreground/85',
        ]"
        @click="emit('jumpToChapter', chapter.order_index)"
      >
        <span
          class="text-xs tabular-nums min-w-[1.5rem] text-muted-foreground"
          :class="{ 'text-foreground font-medium': currentChapterIndex === chapter.order_index }"
        >
          {{ (index + 1).toString().padStart(2, '0') }}
        </span>
        <span class="truncate flex-1 text-sm">{{ chapter.title }}</span>
        <Badge v-if="cachedIndices?.has(chapter.order_index)" variant="success"> 已缓存 </Badge>
      </button>
    </div>
  </div>
</template>
