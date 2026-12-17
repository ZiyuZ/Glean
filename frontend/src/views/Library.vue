<script setup lang="ts">
import { SignalSlashIcon, WrenchScrewdriverIcon } from '@heroicons/vue/24/outline'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import FileTree from '@/components/library/FileTree.vue'
import ScanManager from '@/components/library/ScanManager.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useBooksStore } from '@/stores/books'
import { useSystemStore } from '@/stores/system'

const router = useRouter()
const isScanManagerOpen = ref(false)
const booksStore = useBooksStore()
const systemStore = useSystemStore()
const searchQuery = ref('')
const isOffline = computed(() => !systemStore.isServerReachable || systemStore.isOfflineMode)

function onScanFinished() {
  booksStore.fetchBooks()
}

const filteredBooks = computed(() => {
  if (!searchQuery.value) return undefined // Pass undefined to let FileTree use store directly (or all books)

  const query = searchQuery.value.toLowerCase()
  return booksStore.books.filter(
    (book) => book.title.toLowerCase().includes(query) || book.path.toLowerCase().includes(query),
  )
})
</script>

<template>
  <div class="h-full flex flex-col overflow-hidden">
    <!-- Header -->
    <AppHeader
      v-model:search-model-value="searchQuery"
      title="书库"
      :action-icon="isOffline ? undefined : WrenchScrewdriverIcon"
      action-title="管理"
      :show-search="!isOffline"
      search-placeholder="搜索文件或路径..."
      @action="isScanManagerOpen = true"
    />

    <!-- Main Content -->
    <main class="px-4 py-4 max-w-5xl mx-auto flex flex-1 w-full min-h-0">
      <EmptyState
        v-if="isOffline"
        class="w-full"
        title="离线模式下不可用"
        description="「书库」及扫描管理需要连接服务器，请返回书架继续阅读已缓存书籍"
        :icon="SignalSlashIcon"
      >
        <template #actions>
          <Button @click="router.push('/')"> 返回书架 </Button>
        </template>
      </EmptyState>
      <FileTree v-else class="flex-1 w-full" :books="filteredBooks" />
    </main>

    <!-- Scan Manager Dialog -->
    <ScanManager
      :is-open="isScanManagerOpen"
      @close="isScanManagerOpen = false"
      @scan-finished="onScanFinished"
    />
  </div>
</template>
