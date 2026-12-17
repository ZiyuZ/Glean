import type { Book, Chapter } from '@/types/api'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import * as api from '@/api'
import {
  getCachedBook,
  getCachedChapter,
  getPendingProgress,
  saveCachedBookMeta,
  saveCachedChapter,
  savePendingProgress,
  updateCachedBookProgress,
} from '@/utils/offlineDb'
import { useBooksStore } from './books'
import { useSystemStore } from './system'

const AUTO_OFFLINE_CACHE_AHEAD = 15

function cacheKey(chapterIndex: number): string {
  return String(chapterIndex)
}

export const useReaderStore = defineStore('reader', () => {
  const currentBook = ref<Book | null>(null)
  const chapters = ref<Chapter[]>([])
  const currentChapterIndex = ref<number | null>(null)
  const currentContent = ref<string>('')
  const loading = ref(false)
  const contentCache = ref<Map<string, string>>(new Map())
  const cachedChapterIndices = ref<Set<number>>(new Set())
  const isCachingChapters = ref(false)

  // 记录加载书籍时的服务端基准时间戳，供离线同步冲突检测使用
  const baseServerLastReadTime = ref<number | null>(null)
  // 后台离线缓存任务版本号，切书或重置时递增以取消旧任务
  let cacheTaskGeneration = 0

  // 当前章节
  const currentChapter = computed(() => {
    if (currentChapterIndex.value === null) return null
    return chapters.value.find((ch) => ch.order_index === currentChapterIndex.value) || null
  })

  // 是否有上一章
  const hasPreviousChapter = computed(() => {
    if (currentChapterIndex.value === null) return false
    return currentChapterIndex.value > 0
  })

  // 是否有下一章
  const hasNextChapter = computed(() => {
    if (currentChapterIndex.value === null) return false
    return currentChapterIndex.value < chapters.value.length - 1
  })

  function markChapterCached(index: number) {
    if (!cachedChapterIndices.value.has(index)) {
      const next = new Set(cachedChapterIndices.value)
      next.add(index)
      cachedChapterIndices.value = next
    }
  }

  // 加载书籍和章节列表（支持离线回退）
  async function loadBook(bookId: number) {
    reset()
    loading.value = true

    const systemStore = useSystemStore()
    const isOffline = !systemStore.isServerReachable || systemStore.isOfflineMode

    try {
      if (isOffline) {
        await loadBookFromOfflineCache(bookId)
      } else {
        try {
          const [book, chapterList] = await Promise.all([api.getBook(bookId), api.listChapters(bookId)])
          currentBook.value = book
          chapters.value = chapterList
          baseServerLastReadTime.value = book.last_read_time ?? null

          // 同步元数据到本地 IndexedDB，并恢复已缓存章节索引
          await saveCachedBookMeta(book, chapterList).catch(() => {})
          const cached = await getCachedBook(bookId)
          if (cached) {
            cachedChapterIndices.value = new Set(cached.cachedChapterIndices)
          }

          // 如果该书还有未同步的本地进度且云端未更新，优先使用本地进度
          const pending = await getPendingProgress(bookId)
          if (pending && book.last_read_time === pending.baseServerLastReadTime) {
            currentBook.value = {
              ...book,
              chapter_index: pending.chapterIndex,
              chapter_offset: pending.chapterOffset,
            }
          }
        } catch (err) {
          // 网络异常时尝试回退到本地缓存
          const fallbackOk = await tryLoadBookFromOfflineCache(bookId)
          if (!fallbackOk) {
            throw err
          }
        }
      }

      // 恢复阅读位置
      if (currentBook.value && currentBook.value.chapter_index !== null) {
        currentChapterIndex.value = currentBook.value.chapter_index
        await loadChapter(currentBook.value.chapter_index)
      } else if (chapters.value.length > 0) {
        const firstChapter = chapters.value[0]
        if (firstChapter) {
          currentChapterIndex.value = firstChapter.order_index
          await loadChapter(currentChapterIndex.value)
        }
      }
    } catch (err) {
      console.error('Failed to load book:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function tryLoadBookFromOfflineCache(bookId: number): Promise<boolean> {
    const cached = await getCachedBook(bookId)
    if (!cached) return false

    const pending = await getPendingProgress(bookId)
    currentBook.value = pending
      ? {
          ...cached.book,
          chapter_index: pending.chapterIndex,
          chapter_offset: pending.chapterOffset,
        }
      : { ...cached.book }
    chapters.value = cached.chapters
    cachedChapterIndices.value = new Set(cached.cachedChapterIndices)
    baseServerLastReadTime.value = cached.serverLastReadTime
    return true
  }

  async function loadBookFromOfflineCache(bookId: number) {
    const ok = await tryLoadBookFromOfflineCache(bookId)
    if (!ok) {
      toast.error('该书籍尚未离线缓存')
      throw new Error('Book not available offline')
    }
  }

  // 加载章节内容（内存 -> IndexedDB -> 网络）
  async function loadChapter(chapterIndex: number): Promise<boolean> {
    if (!currentBook.value) return false

    const bookId = currentBook.value.id
    const key = cacheKey(chapterIndex)
    const systemStore = useSystemStore()
    const isOffline = !systemStore.isServerReachable || systemStore.isOfflineMode

    // 1. 内存缓存命中
    if (contentCache.value.has(key)) {
      currentContent.value = contentCache.value.get(key)!
      currentChapterIndex.value = chapterIndex
      if (!isOffline) {
        preloadNeighbors(chapterIndex)
        void cacheUpcomingChapters(AUTO_OFFLINE_CACHE_AHEAD, true)
      }
      return true
    }

    // 2. IndexedDB 本地缓存命中
    const offlineContent = await getCachedChapter(bookId, chapterIndex)
    if (offlineContent !== null) {
      currentContent.value = offlineContent
      contentCache.value.set(key, offlineContent)
      currentChapterIndex.value = chapterIndex
      markChapterCached(chapterIndex)
      if (!isOffline) {
        preloadNeighbors(chapterIndex)
        void cacheUpcomingChapters(AUTO_OFFLINE_CACHE_AHEAD, true)
      }
      return true
    }

    // 3. 离线且未缓存
    if (isOffline) {
      toast.warning('该章节尚未离线缓存，请联网后阅读')
      return false
    }

    // 4. 在线请求
    loading.value = true
    try {
      const content = await api.getChapterContent(bookId, chapterIndex)
      currentContent.value = content
      contentCache.value.set(key, content)
      currentChapterIndex.value = chapterIndex

      await saveCachedChapter(bookId, chapterIndex, content).catch(() => {})
      markChapterCached(chapterIndex)

      preloadNeighbors(chapterIndex)
      void cacheUpcomingChapters(AUTO_OFFLINE_CACHE_AHEAD, true)
      return true
    } catch (err) {
      console.error('Failed to load chapter:', err)
      toast.error('加载章节失败')
      return false
    } finally {
      loading.value = false
    }
  }

  function preloadNeighbors(currentIndex: number) {
    if (!currentBook.value) return

    const bookId = currentBook.value.id
    const targets = [currentIndex - 1, currentIndex + 1, currentIndex + 2]

    targets.forEach((index) => {
      if (index >= 0 && index < chapters.value.length) {
        const key = cacheKey(index)
        if (!contentCache.value.has(key)) {
          api
            .getChapterContent(bookId, index)
            .then((content) => {
              contentCache.value.set(key, content)
              markChapterCached(index)
              void saveCachedChapter(bookId, index, content).catch(() => {})
            })
            .catch(() => {
              // Ignore preload errors
            })
        }
      }
    })

    // Prune memory cache if it gets too big (> 20)
    if (contentCache.value.size > 20) {
      for (const key of contentCache.value.keys()) {
        const index = Number.parseInt(key, 10)
        if (!Number.isNaN(index) && Math.abs(index - currentIndex) > 10) {
          contentCache.value.delete(key)
        }
      }
    }
  }

  /**
   * 后台将后续 count 章缓存到 IndexedDB（默认自动缓存后续 15 章）
   */
  async function cacheUpcomingChapters(count = AUTO_OFFLINE_CACHE_AHEAD, silent = false): Promise<number> {
    if (!currentBook.value || currentChapterIndex.value === null) return 0

    const systemStore = useSystemStore()
    if (!systemStore.isServerReachable || systemStore.isOfflineMode) {
      if (!silent) toast.warning('当前处于离线模式，无法缓存新章节')
      return 0
    }

    const bookId = currentBook.value.id
    const startIndex = currentChapterIndex.value
    const endIndex = Math.min(chapters.value.length - 1, startIndex + count)
    const generation = cacheTaskGeneration

    const pendingIndices: number[] = []
    for (let idx = startIndex; idx <= endIndex; idx++) {
      if (!cachedChapterIndices.value.has(idx)) {
        pendingIndices.push(idx)
      }
    }

    if (pendingIndices.length === 0) {
      if (!silent) toast.info(`后续 ${count} 章均已缓存`)
      return 0
    }

    if (!silent) isCachingChapters.value = true

    let cachedNow = 0
    try {
      // 串行小步缓存，避免并发打满连接影响翻页
      for (const idx of pendingIndices) {
        if (generation !== cacheTaskGeneration || !currentBook.value || currentBook.value.id !== bookId) break
        if (!systemStore.isServerReachable || systemStore.isOfflineMode) break

        const existing = await getCachedChapter(bookId, idx)
        if (existing !== null) {
          markChapterCached(idx)
          continue
        }

        try {
          const content = await api.getChapterContent(bookId, idx)
          if (generation !== cacheTaskGeneration) break
          await saveCachedChapter(bookId, idx, content)
          markChapterCached(idx)
          cachedNow++
        } catch {
          break
        }
      }

      if (!silent && cachedNow > 0) {
        toast.success(`已离线缓存 ${cachedNow} 章`)
      }
    } finally {
      if (!silent) isCachingChapters.value = false
    }

    return cachedNow
  }

  // 上一章
  async function previousChapter() {
    if (!hasPreviousChapter.value || !currentBook.value) return false

    const prevIndex = currentChapterIndex.value! - 1
    return await loadChapter(prevIndex)
  }

  // 下一章
  async function nextChapter() {
    if (!hasNextChapter.value || !currentBook.value) return false

    const nextIndex = currentChapterIndex.value! + 1
    return await loadChapter(nextIndex)
  }

  // 保存进度（在线直传，离线或失败自动写入待同步队列）
  async function saveProgress(offset: number) {
    if (!currentBook.value || currentChapterIndex.value === null) return

    const book = currentBook.value
    const chapterIndex = currentChapterIndex.value
    const systemStore = useSystemStore()
    const isOffline = !systemStore.isServerReachable || systemStore.isOfflineMode

    // 先更新内存和本地缓存中的书籍进度，保证离线切出再进也能回到原页
    currentBook.value = {
      ...book,
      chapter_index: chapterIndex,
      chapter_offset: offset,
    }
    void updateCachedBookProgress(book.id, chapterIndex, offset).catch(() => {})

    if (isOffline) {
      await savePendingProgress({
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex,
        chapterOffset: offset,
        updatedAt: Date.now(),
        baseServerLastReadTime: baseServerLastReadTime.value,
      }).catch(() => {})
      return
    }

    try {
      const booksStore = useBooksStore()
      const updated = await booksStore.updateProgress(book.id, chapterIndex, offset)
      if (updated) {
        baseServerLastReadTime.value = updated.last_read_time ?? baseServerLastReadTime.value
        void updateCachedBookProgress(book.id, chapterIndex, offset, updated.last_read_time).catch(() => {})
      } else {
        // 请求失败时兜底写入离线待同步队列
        await savePendingProgress({
          bookId: book.id,
          bookTitle: book.title,
          chapterIndex,
          chapterOffset: offset,
          updatedAt: Date.now(),
          baseServerLastReadTime: baseServerLastReadTime.value,
        }).catch(() => {})
      }
    } catch {
      await savePendingProgress({
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex,
        chapterOffset: offset,
        updatedAt: Date.now(),
        baseServerLastReadTime: baseServerLastReadTime.value,
      }).catch(() => {})
    }
  }

  // 标记已读完
  async function markFinished(finished: boolean) {
    if (!currentBook.value) return
    const systemStore = useSystemStore()
    if (!systemStore.isServerReachable || systemStore.isOfflineMode) return

    const updatedBook = await api.markFinished(currentBook.value.id, finished)
    currentBook.value = updatedBook
  }

  // 重置状态
  function reset() {
    cacheTaskGeneration++
    currentBook.value = null
    chapters.value = []
    currentChapterIndex.value = null
    currentContent.value = ''
    contentCache.value.clear()
    cachedChapterIndices.value = new Set()
    baseServerLastReadTime.value = null
    isCachingChapters.value = false
  }

  return {
    currentBook,
    chapters,
    currentChapterIndex,
    currentContent,
    loading,
    cachedChapterIndices,
    isCachingChapters,
    currentChapter,
    hasPreviousChapter,
    hasNextChapter,
    loadBook,
    loadChapter,
    cacheUpcomingChapters,
    previousChapter,
    nextChapter,
    saveProgress,
    markFinished,
    reset,
  }
})
