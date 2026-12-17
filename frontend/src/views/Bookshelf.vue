<script setup lang="ts">
import type { Book } from '@/types/api'
import { BookOpenIcon, SignalSlashIcon, StarIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { StarIcon as StarIconSolid } from '@heroicons/vue/24/solid'
import { useDebounceFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import BookItem from '@/components/book/BookItem.vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import Button from '@/components/ui/Button.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import SkeletonLoader from '@/components/ui/SkeletonLoader.vue'
import { useBooksStore } from '@/stores/books'
import { useSystemStore } from '@/stores/system'

const router = useRouter()
const booksStore = useBooksStore()
const systemStore = useSystemStore()
const isOffline = computed(() => !systemStore.isServerReachable || systemStore.isOfflineMode)

const isDeleteModalOpen = ref(false)
const bookToDelete = ref<Book | null>(null)
const bookToDeleteTitle = ref('')
const deleteType = ref<'soft' | 'physical'>('physical')
const isBatchDeleteModalOpen = ref(false)
const batchDeleteCount = ref(0)
const isBatchDeleting = ref(false)

onMounted(() => {
  // 初始化默认状态：未读完
  if (booksStore.finishedFilter === undefined) {
    booksStore.finishedFilter = false
  }
  if (booksStore.startedFilter === undefined) {
    booksStore.startedFilter = true
  }
  booksStore.fetchBooks()
})

watch(isOffline, () => {
  booksStore.fetchBooks()
})

function retryReconnect() {
  void systemStore.probeServer()
}

const debouncedSearch = useDebounceFn(() => {
  booksStore.fetchBooks()
}, 300)

function onSearchInput() {
  debouncedSearch()
}

function openBook(book: Book) {
  router.push(`/reader/${book.id}`)
}

function toggleStar(book: Book) {
  booksStore.toggleStar(book.id!, !book.is_starred)
}

function confirmDelete(book: Book, type: 'soft' | 'physical' = 'physical') {
  bookToDelete.value = book
  bookToDeleteTitle.value = book.title // 保存标题以防在删除过程中 bookToDelete 变为 null
  deleteType.value = type
  isDeleteModalOpen.value = true
}

async function doDelete() {
  if (!bookToDelete.value) return

  try {
    const isPhysical = deleteType.value === 'physical'
    await booksStore.deleteBook(bookToDelete.value.id!, isPhysical)
  } catch (e) {
    console.error(e)
    toast.error('操作失败')
  } finally {
    isDeleteModalOpen.value = false
    bookToDelete.value = null
  }
}

function toggleStarredFilter() {
  booksStore.starredFilter = booksStore.starredFilter === true ? undefined : true
  booksStore.fetchBooks()
}

// 状态筛选：'reading' (未读完) | 'finished' (已读完) | 'all' (全部已开始)
function setStatusFilter(status: 'reading' | 'finished' | 'all') {
  if (status === 'reading') {
    booksStore.startedFilter = true
    booksStore.finishedFilter = false
  } else if (status === 'finished') {
    booksStore.startedFilter = true
    booksStore.finishedFilter = true
  } else {
    // All (Started)
    booksStore.startedFilter = true
    booksStore.finishedFilter = undefined
  }
  booksStore.fetchBooks()
}

// 计算当前激活的状态
const currentStatus = ref<'reading' | 'finished' | 'all'>('reading')
// 监听 store 变化同步状态 (简单起见，setter 同步更新 currentStatus)
const statusOptions: { value: 'reading' | 'finished' | 'all'; label: string }[] = [
  { value: 'reading', label: '未读完' },
  { value: 'finished', label: '已读完' },
  { value: 'all', label: '全部' },
]

function updateStatus(status: 'reading' | 'finished' | 'all') {
  currentStatus.value = status
  setStatusFilter(status)
}

// 获取需要删除的书籍（已读完且未收藏）
function getFinishedUnstarredBooks() {
  return booksStore.books.filter((book) => book.is_finished && !book.is_starred)
}

// 打开批量删除确认对话框
function confirmBatchDelete() {
  const booksToDelete = getFinishedUnstarredBooks()
  if (booksToDelete.length === 0) {
    toast.info('没有符合条件的书籍')
    return
  }
  batchDeleteCount.value = booksToDelete.length
  isBatchDeleteModalOpen.value = true
}

// 执行批量删除
async function doBatchDelete() {
  const booksToDelete = getFinishedUnstarredBooks()
  if (booksToDelete.length === 0) return

  isBatchDeleting.value = true
  try {
    const result = await booksStore.batchDeleteBooks(
      booksToDelete.map((book) => book.id!).filter((id): id is number => id !== undefined),
      true,
    )

    if (result.failed_count === 0) {
      toast.success(`成功删除 ${result.success_count} 本书`)
    } else {
      toast.error(`成功删除 ${result.success_count} 本，失败 ${result.failed_count} 本`)
    }
  } catch (e) {
    console.error(e)
    toast.error('批量删除失败')
  } finally {
    isBatchDeleteModalOpen.value = false
    isBatchDeleting.value = false
  }
}
</script>

<template>
  <div class="h-full overflow-y-auto">
    <!-- Header -->
    <AppHeader
      v-model:search-model-value="booksStore.searchQuery"
      title="我的书架"
      show-search
      search-placeholder="搜索书名..."
      :action-icon="!isOffline && currentStatus === 'finished' ? TrashIcon : undefined"
      :action-title="!isOffline && currentStatus === 'finished' ? '清理已读' : undefined"
      :action-loading="isBatchDeleting"
      @search-input="onSearchInput"
      @action="confirmBatchDelete"
    >
      <template #bottom>
        <!-- Offline Mode Banner -->
        <div
          v-if="isOffline"
          class="flex items-center justify-between gap-3 mb-2.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-300 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0">
            <SignalSlashIcon class="w-4 h-4 shrink-0" />
            <span class="truncate">当前处于离线模式，仅展示本地已缓存书籍</span>
          </div>
          <button
            class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 font-medium shrink-0 transition-colors disabled:opacity-50"
            :disabled="systemStore.isHealthChecking"
            @click="retryReconnect"
          >
            {{ systemStore.isHealthChecking ? '检测中...' : '重连' }}
          </button>
        </div>

        <!-- Filters -->
        <div class="flex items-center gap-2 mt-2 overflow-x-auto no-scrollbar pb-0.5">
          <SegmentedControl
            :model-value="currentStatus"
            :options="statusOptions"
            @update:model-value="updateStatus"
          />

          <div class="w-px h-5 bg-border mx-0.5 shrink-0" />

          <!-- Starred Toggle -->
          <button
            class="h-9 px-3 rounded-xl text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 border cursor-pointer shrink-0"
            :class="[
              booksStore.starredFilter === true
                ? 'bg-amber-500/12 text-amber-700 border-amber-500/30 dark:text-amber-400'
                : 'bg-muted text-muted-foreground border-transparent hover:text-foreground',
            ]"
            @click="toggleStarredFilter"
          >
            <component :is="booksStore.starredFilter === true ? StarIconSolid : StarIcon" class="w-4 h-4" />
            收藏
          </button>
        </div>
      </template>
    </AppHeader>

    <!-- Books List -->
    <main class="max-w-5xl mx-auto px-4 py-4">
      <SkeletonLoader v-if="booksStore.loading" type="list-item" />

      <EmptyState
        v-else-if="booksStore.filteredBooks.length === 0"
        :title="isOffline ? '暂无离线缓存书籍' : '暂无书籍'"
        :description="
          isOffline
            ? '联网后打开任意书籍将自动缓存后续章节到本地'
            : '您的书架还是空的，去发现页面找一些好书吧'
        "
        :icon="BookOpenIcon"
      >
        <template v-if="!isOffline" #actions>
          <Button @click="router.push('/discovery')"> 去发现 </Button>
        </template>
      </EmptyState>

      <div v-else class="space-y-3">
        <BookItem
          v-for="book in booksStore.filteredBooks"
          :key="book.id"
          :book="book"
          :cached-meta="booksStore.cachedBooksMap[book.id]"
          :offline="isOffline"
          @open="openBook"
          @toggle-star="toggleStar"
          @remove="confirmDelete($event, 'soft')"
          @delete="confirmDelete($event, 'physical')"
        />
      </div>
    </main>
    <!-- Delete Confirmation Modal -->
    <ConfirmModal
      :show="isDeleteModalOpen"
      :title="deleteType === 'physical' ? '彻底删除书籍' : '移出书架'"
      :message="`确定要${deleteType === 'physical' ? '彻底删除' : '移出'} &quot;${bookToDeleteTitle}&quot; 吗？`"
      :confirm-label="deleteType === 'physical' ? '彻底删除' : '移出'"
      :type="deleteType === 'physical' ? 'danger' : 'info'"
      @confirm="doDelete"
      @close="isDeleteModalOpen = false"
    >
      <template #extra>
        <span v-if="deleteType === 'physical'" class="text-red-500 font-medium block mt-2">
          此操作将删除物理文件，无法撤销！
        </span>
        <span v-else class="block mt-2"> 文件将保留在服务器上，后续可重新导入。 </span>
      </template>
    </ConfirmModal>

    <!-- Batch Delete Confirmation Modal -->
    <ConfirmModal
      :show="isBatchDeleteModalOpen"
      title="批量删除已读书籍"
      :message="`确定要彻底删除 ${batchDeleteCount} 本已读完且未收藏的书籍吗？`"
      confirm-label="全部删除"
      type="danger"
      @confirm="doBatchDelete"
      @close="isBatchDeleteModalOpen = false"
    >
      <template #extra>
        <span class="text-red-500 font-medium block mt-2"> 此操作将删除物理文件，无法撤销！ </span>
      </template>
    </ConfirmModal>
  </div>
</template>
