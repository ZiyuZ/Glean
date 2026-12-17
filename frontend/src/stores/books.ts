import type { Book } from '@/types/api'
import type { CachedBookRecord } from '@/utils/offlineDb'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as api from '@/api'
import { listCachedBooks } from '@/utils/offlineDb'
import { useSystemStore } from './system'

export const useBooksStore = defineStore('books', () => {
  const books = ref<Book[]>([])
  const cachedBooksMap = ref<Record<number, CachedBookRecord>>({})
  const loading = ref(false)
  const error = ref<string | null>(null)

  // 筛选条件
  const starredFilter = ref<boolean | undefined>(undefined)
  const finishedFilter = ref<boolean | undefined>(undefined)
  const startedFilter = ref<boolean | undefined>(undefined) // 默认显示所有书籍
  const searchQuery = ref('')

  // 筛选后的书籍列表
  const filteredBooks = computed(() => {
    // 默认按照最后阅读时间倒序排序
    const sortedBooks = books.value.toSorted((a, b) => {
      const timeA = a.last_read_time || 0
      const timeB = b.last_read_time || 0
      return timeB - timeA
    })

    let result = sortedBooks

    if (starredFilter.value !== undefined) {
      result = result.filter((book) => book.is_starred === starredFilter.value)
    }

    if (finishedFilter.value !== undefined) {
      result = result.filter((book) => book.is_finished === finishedFilter.value)
    }

    if (searchQuery.value.trim()) {
      const query = searchQuery.value.toLowerCase()
      result = result.filter((book) => book.title.toLowerCase().includes(query))
    }

    return result
  })

  async function refreshCachedBooksMap() {
    const records = await listCachedBooks()
    const nextMap: Record<number, CachedBookRecord> = {}
    for (const r of records) {
      nextMap[r.id] = r
    }
    cachedBooksMap.value = nextMap
    return records
  }

  // 获取书籍列表（离线模式下直接读取 IndexedDB 中已缓存的书籍）
  async function fetchBooks() {
    loading.value = true
    error.value = null
    const systemStore = useSystemStore()

    try {
      const cachedRecords = await refreshCachedBooksMap()

      if (!systemStore.isServerReachable || systemStore.isOfflineMode) {
        books.value = cachedRecords.map((r) => r.book)
        return
      }

      books.value = await api.listBooks({
        starred: starredFilter.value,
        finished: finishedFilter.value,
        started: startedFilter.value,
        search: searchQuery.value || undefined,
      })
    } catch (err) {
      const cachedRecords = await refreshCachedBooksMap()
      if (systemStore.isOfflineMode && cachedRecords.length > 0) {
        books.value = cachedRecords.map((r) => r.book)
      } else {
        books.value = []
      }
      error.value = err instanceof Error ? err.message : '获取书籍列表失败'
      console.error('Failed to fetch books:', err)
    } finally {
      loading.value = false
    }
  }

  // 获取随机书籍
  async function fetchRandomBooks(count: number = 1) {
    loading.value = true
    error.value = null
    try {
      return await api.getRandomBooks({ count })
    } catch (err) {
      error.value = err instanceof Error ? err.message : '获取随机书籍失败'
      console.error('Failed to fetch random books:', err)
      return []
    } finally {
      loading.value = false
    }
  }

  // 更新阅读进度
  async function updateProgress(
    bookId: number,
    chapterIndex: number,
    chapterOffset: number,
  ): Promise<Book | null> {
    try {
      const updatedBook = await api.updateProgress(bookId, {
        chapter_index: chapterIndex,
        chapter_offset: chapterOffset,
      })
      // 更新本地状态
      const index = books.value.findIndex((b) => b.id === bookId)
      if (index !== -1) {
        books.value[index] = updatedBook
      }
      return updatedBook
    } catch (err) {
      console.error('Failed to update progress:', err)
      return null
    }
  }

  // 切换标星状态
  async function toggleStar(bookId: number, starred: boolean) {
    try {
      const updatedBook = await api.toggleStar(bookId, starred)
      const index = books.value.findIndex((b) => b.id === bookId)
      if (index !== -1) {
        books.value[index] = updatedBook
      }
    } catch (err) {
      console.error('Failed to toggle star:', err)
    }
  }

  // 删除书籍
  async function deleteBook(bookId: number, physical = false) {
    try {
      await api.deleteBook(bookId, physical)
      books.value = books.value.filter((b) => b.id !== bookId)
    } catch (err) {
      console.error('Failed to delete book:', err)
      throw err
    }
  }

  async function batchDeleteBooks(bookIds: number[], physical = true) {
    try {
      const result = await api.batchDeleteBooks(bookIds, physical)
      const failedSet = new Set(result.failed_book_ids)
      books.value = books.value.filter((book) => {
        const id = book.id
        if (id === undefined || !bookIds.includes(id)) {
          return true
        }
        return failedSet.has(id)
      })
      return result
    } catch (err) {
      console.error('Failed to batch delete books:', err)
      throw err
    }
  }

  return {
    books,
    cachedBooksMap,
    loading,
    error,
    starredFilter,
    finishedFilter,
    startedFilter,
    searchQuery,
    filteredBooks,
    refreshCachedBooksMap,
    fetchBooks,
    fetchRandomBooks,
    updateProgress,
    toggleStar,
    deleteBook,
    batchDeleteBooks,
  }
})
