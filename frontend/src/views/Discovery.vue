<script setup lang="ts">
import type { Book } from '@/types/api'
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentTextIcon,
  SignalSlashIcon,
  StarIcon,
} from '@heroicons/vue/24/outline'
import { StarIcon as StarIconSolid } from '@heroicons/vue/24/solid'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SkeletonLoader from '@/components/ui/SkeletonLoader.vue'
import { useBooksStore } from '@/stores/books'
import { useSystemStore } from '@/stores/system'
import { formatFileSize, formatReadTime } from '@/utils/format'

const router = useRouter()
const booksStore = useBooksStore()
const systemStore = useSystemStore()
const isOffline = computed(() => !systemStore.isServerReachable || systemStore.isOfflineMode)

const randomBooks = ref<Book[]>([])
const loading = ref(false)

onMounted(() => {
  if (!isOffline.value) {
    loadRandomBooks()
  }
})

async function loadRandomBooks() {
  loading.value = true
  try {
    randomBooks.value = await booksStore.fetchRandomBooks(8)
  } finally {
    loading.value = false
  }
}

function openBook(book: Book) {
  router.push(`/reader/${book.id}`)
}

function toggleStar(book: Book, event: Event) {
  event.stopPropagation()
  booksStore.toggleStar(book.id!, !book.is_starred).then(() => {
    // 更新本地状态
    const index = randomBooks.value.findIndex((b) => b.id === book.id)
    if (index !== -1 && randomBooks.value[index]) {
      randomBooks.value[index].is_starred = !book.is_starred
    }
  })
}
</script>

<template>
  <div class="h-full overflow-y-auto">
    <!-- Header -->
    <AppHeader
      title="发现"
      subtitle="从书库中随机发现好书"
      :action-icon="isOffline ? undefined : ArrowPathIcon"
      :action-loading="loading"
      action-title="换一批"
      @action="loadRandomBooks"
    />

    <!-- Random Books -->
    <main class="max-w-5xl mx-auto px-4 py-4">
      <EmptyState
        v-if="isOffline"
        title="离线模式下不可用"
        description="「发现」需要连接服务器，请先返回书架阅读已缓存书籍"
        :icon="SignalSlashIcon"
      >
        <template #actions>
          <Button @click="router.push('/')"> 返回书架 </Button>
        </template>
      </EmptyState>

      <SkeletonLoader v-else-if="loading" type="card" :count="8" />

      <EmptyState
        v-else-if="randomBooks.length === 0"
        title="暂无书籍"
        description="书库中还没有发现任何书籍，尝试扫描文件夹？"
        :icon="DocumentTextIcon"
      />

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div
          v-for="book in randomBooks"
          :key="book.id"
          class="bg-card text-card-foreground rounded-2xl p-4 flex flex-col justify-between shadow-2xs hover:shadow-sm transition-all cursor-pointer border border-border"
          @click="openBook(book)"
        >
          <!-- Header with title and star -->
          <div class="flex items-start justify-between mb-3">
            <h3 class="text-[15px] font-semibold text-foreground line-clamp-2 flex-1 pr-2">
              {{ book.title }}
            </h3>
            <div class="flex items-center gap-1 flex-shrink-0">
              <span v-if="book.is_finished" title="已读完" class="text-emerald-500 p-1.5">
                <CheckCircleIcon class="size-[18px]" />
              </span>
              <span v-else-if="book.chapter_index !== null" title="阅读中" class="text-foreground/70 p-1.5">
                <ClockIcon class="size-[18px]" />
              </span>
              <button
                class="p-1.5 rounded-xl transition-colors cursor-pointer"
                :class="[
                  book.is_starred
                    ? 'text-amber-500 bg-amber-500/10'
                    : 'text-muted-foreground hover:text-amber-500 hover:bg-accent',
                ]"
                @click.stop="toggleStar(book, $event)"
              >
                <component :is="book.is_starred ? StarIconSolid : StarIcon" class="size-[18px]" />
              </button>
            </div>
          </div>

          <!-- Book info -->
          <div class="flex items-center gap-4 text-xs text-muted-foreground">
            <div class="flex items-center gap-1.5">
              <DocumentTextIcon class="size-[14px] flex-shrink-0" />
              <span>{{ formatFileSize(book.file_size) }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <ClockIcon class="size-[14px] flex-shrink-0" />
              <span>{{ formatReadTime(book.last_read_time) }}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
