<script setup lang="ts">
import type { Book } from '@/types/api'
import type { CachedBookRecord } from '@/utils/offlineDb'
import {
  CheckCircleIcon,
  EllipsisHorizontalIcon,
  MinusCircleIcon,
  StarIcon,
  TrashIcon,
} from '@heroicons/vue/24/outline'
import { StarIcon as StarIconSolid } from '@heroicons/vue/24/solid'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'
import { computed } from 'vue'
import Badge from '@/components/ui/Badge.vue'
import { formatReadTime } from '@/utils/format'

const props = defineProps<{
  book: Book
  cachedMeta?: CachedBookRecord
  offline?: boolean
}>()

const emit = defineEmits<{
  open: [book: Book]
  toggleStar: [book: Book]
  remove: [book: Book]
  delete: [book: Book]
}>()

const spinePalettes = [
  'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:border-stone-800',
  'bg-amber-50 text-amber-800 border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60',
  'bg-sky-50 text-sky-700 border-sky-200/70 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60',
  'bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60',
  'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
]

const monogram = computed(() => {
  const title = props.book.title.trim()
  return title ? title[0] : '书'
})

const spineColorClass = computed(() => {
  let hash = 0
  for (let i = 0; i < props.book.title.length; i++) {
    hash = (hash * 31 + props.book.title.charCodeAt(i)) >>> 0
  }
  return spinePalettes[hash % spinePalettes.length]
})

const cachedCount = computed(() => props.cachedMeta?.cachedChapterIndices.length ?? 0)

const progressPercent = computed(() => {
  if (props.book.is_finished) return 100
  const total = props.cachedMeta?.totalChapters
  if (!total || props.book.chapter_index === null) return null
  return Math.min(100, Math.max(1, Math.round(((props.book.chapter_index + 1) / total) * 100)))
})
</script>

<template>
  <div
    class="relative bg-card text-card-foreground rounded-2xl p-3.5 shadow-2xs hover:shadow-sm transition-all border border-border"
  >
    <!-- Card Click Target -->
    <button
      class="absolute inset-0 w-full h-full rounded-2xl active:bg-accent/60 transition-colors z-0 cursor-pointer"
      @click="emit('open', book)"
    />

    <div class="relative flex items-center gap-3.5 z-10 pointer-events-none">
      <!-- Minimalist Book Spine / Monogram -->
      <div
        class="w-10 h-12 rounded-xl border flex items-center justify-center font-serif font-semibold text-base shrink-0 select-none"
        :class="spineColorClass"
      >
        {{ monogram }}
      </div>

      <!-- Book Meta -->
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-1.5">
          <h2 class="text-[15px] font-semibold text-foreground truncate">
            {{ book.title }}
          </h2>
          <CheckCircleIcon v-if="book.is_finished" class="w-4 h-4 text-emerald-500 shrink-0" title="已读完" />
        </div>

        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-muted-foreground">
          <span>{{ formatReadTime(book.last_read_time) }}</span>
          <template v-if="book.chapter_index !== null">
            <span class="opacity-40">·</span>
            <span class="tabular-nums">第 {{ book.chapter_index + 1 }} 章</span>
          </template>
          <Badge v-if="cachedCount > 0" variant="success"> 离线 {{ cachedCount }} 章 </Badge>
        </div>

        <!-- Subtle Progress Bar when total chapters is known -->
        <div v-if="progressPercent !== null" class="mt-2 flex items-center gap-2">
          <div class="flex-1 h-1 rounded-full bg-secondary overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="book.is_finished ? 'bg-emerald-500' : 'bg-primary'"
              :style="{ width: `${progressPercent}%` }"
            />
          </div>
          <span class="text-[10px] text-muted-foreground tabular-nums">{{ progressPercent }}%</span>
        </div>
      </div>

      <!-- Actions (disabled in offline mode) -->
      <div v-if="!offline" class="flex items-center gap-1 ml-1 pointer-events-auto shrink-0">
        <button
          class="p-2 rounded-xl transition-all active:scale-95 cursor-pointer"
          :class="[
            book.is_starred
              ? 'text-amber-500 bg-amber-500/10 hover:bg-amber-500/15'
              : 'text-muted-foreground hover:text-amber-500 hover:bg-accent',
          ]"
          @click.stop="emit('toggleStar', book)"
        >
          <component :is="book.is_starred ? StarIconSolid : StarIcon" class="w-5 h-5" />
        </button>

        <DropdownMenuRoot>
          <DropdownMenuTrigger as-child>
            <button
              class="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              @click.stop
            >
              <EllipsisHorizontalIcon class="w-5 h-5" />
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuPortal>
            <DropdownMenuContent
              align="end"
              :side-offset="6"
              :collision-padding="16"
              class="glean-popover z-[60] min-w-[8.5rem] overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg origin-[var(--reka-dropdown-menu-content-transform-origin)]"
            >
              <DropdownMenuItem
                class="flex w-full cursor-pointer select-none items-center rounded-lg px-2.5 py-2 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground"
                @select="emit('remove', book)"
              >
                <MinusCircleIcon class="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                移出书架
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-1 h-px bg-border" />
              <DropdownMenuItem
                class="flex w-full cursor-pointer select-none items-center rounded-lg px-2.5 py-2 text-sm text-destructive outline-none transition-colors focus:bg-destructive/10"
                @select="emit('delete', book)"
              >
                <TrashIcon class="mr-2 h-4 w-4" aria-hidden="true" />
                彻底删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>
      </div>
    </div>
  </div>
</template>
