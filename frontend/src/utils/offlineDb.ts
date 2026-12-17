import type { Book, Chapter } from '@/types/api'

const DB_NAME = 'glean-offline-db'
const DB_VERSION = 1

const STORE_BOOKS = 'books'
const STORE_CHAPTERS = 'chapters'
const STORE_PENDING_PROGRESS = 'pending_progress'

export interface CachedBookRecord {
  id: number
  book: Book
  chapters: Chapter[]
  totalChapters: number
  cachedChapterIndices: number[]
  updatedAt: number
  serverLastReadTime: number | null
}

export interface CachedChapterRecord {
  key: string // `${bookId}:${chapterIndex}`
  bookId: number
  chapterIndex: number
  content: string
  cachedAt: number
}

export interface PendingProgressRecord {
  bookId: number
  bookTitle: string
  chapterIndex: number
  chapterOffset: number
  updatedAt: number
  baseServerLastReadTime: number | null
}

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
        const chapterStore = db.createObjectStore(STORE_CHAPTERS, { keyPath: 'key' })
        chapterStore.createIndex('bookId', 'bookId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORE_PENDING_PROGRESS)) {
        db.createObjectStore(STORE_PENDING_PROGRESS, { keyPath: 'bookId' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      dbPromise = null
      reject(request.error ?? new Error('Failed to open IndexedDB'))
    }
  })

  return dbPromise
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export function chapterRecordKey(bookId: number, chapterIndex: number): string {
  return `${bookId}:${chapterIndex}`
}

export async function saveCachedBookMeta(book: Book, chapters: Chapter[]): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE_BOOKS, 'readwrite')
  const store = tx.objectStore(STORE_BOOKS)
  const existing = await reqToPromise<CachedBookRecord | undefined>(store.get(book.id))

  const record: CachedBookRecord = {
    id: book.id,
    book: { ...book },
    chapters: chapters.map((ch) => ({
      id: ch.id,
      book_id: ch.book_id,
      title: ch.title,
      order_index: ch.order_index,
    })),
    totalChapters: chapters.length,
    cachedChapterIndices: existing?.cachedChapterIndices ?? [],
    updatedAt: Date.now(),
    serverLastReadTime: book.last_read_time ?? existing?.serverLastReadTime ?? null,
  }

  store.put(record)
  await txDone(tx)
}

export async function updateCachedBookProgress(
  bookId: number,
  chapterIndex: number,
  chapterOffset: number,
  serverLastReadTime?: number | null,
): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE_BOOKS, 'readwrite')
  const store = tx.objectStore(STORE_BOOKS)
  const existing = await reqToPromise<CachedBookRecord | undefined>(store.get(bookId))
  if (!existing) return

  existing.book = {
    ...existing.book,
    chapter_index: chapterIndex,
    chapter_offset: chapterOffset,
    last_read_time: serverLastReadTime ?? Math.floor(Date.now() / 1000),
  }
  if (serverLastReadTime !== undefined) {
    existing.serverLastReadTime = serverLastReadTime
  }
  existing.updatedAt = Date.now()
  store.put(existing)
  await txDone(tx)
}

export async function getCachedBook(bookId: number): Promise<CachedBookRecord | null> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_BOOKS, 'readonly')
    const record = await reqToPromise<CachedBookRecord | undefined>(tx.objectStore(STORE_BOOKS).get(bookId))
    return record ?? null
  } catch {
    return null
  }
}

export async function listCachedBooks(): Promise<CachedBookRecord[]> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_BOOKS, 'readonly')
    const records = await reqToPromise<CachedBookRecord[]>(tx.objectStore(STORE_BOOKS).getAll())
    return records
      .filter((r) => r.cachedChapterIndices.length > 0)
      .toSorted(
        (a, b) => (b.book.last_read_time ?? 0) - (a.book.last_read_time ?? 0) || b.updatedAt - a.updatedAt,
      )
  } catch {
    return []
  }
}

export async function saveCachedChapter(
  bookId: number,
  chapterIndex: number,
  content: string,
): Promise<void> {
  const db = await openDB()
  const tx = db.transaction([STORE_CHAPTERS, STORE_BOOKS], 'readwrite')
  const chapterStore = tx.objectStore(STORE_CHAPTERS)
  const bookStore = tx.objectStore(STORE_BOOKS)

  const record: CachedChapterRecord = {
    key: chapterRecordKey(bookId, chapterIndex),
    bookId,
    chapterIndex,
    content,
    cachedAt: Date.now(),
  }
  chapterStore.put(record)

  const cachedBook = await reqToPromise<CachedBookRecord | undefined>(bookStore.get(bookId))
  if (cachedBook) {
    if (!cachedBook.cachedChapterIndices.includes(chapterIndex)) {
      cachedBook.cachedChapterIndices = [...cachedBook.cachedChapterIndices, chapterIndex].toSorted(
        (a, b) => a - b,
      )
      cachedBook.updatedAt = Date.now()
      bookStore.put(cachedBook)
    }
  }

  await txDone(tx)
}

export async function getCachedChapter(bookId: number, chapterIndex: number): Promise<string | null> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_CHAPTERS, 'readonly')
    const record = await reqToPromise<CachedChapterRecord | undefined>(
      tx.objectStore(STORE_CHAPTERS).get(chapterRecordKey(bookId, chapterIndex)),
    )
    return record?.content ?? null
  } catch {
    return null
  }
}

export async function savePendingProgress(record: PendingProgressRecord): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE_PENDING_PROGRESS, 'readwrite')
  const store = tx.objectStore(STORE_PENDING_PROGRESS)
  const existing = await reqToPromise<PendingProgressRecord | undefined>(store.get(record.bookId))

  // 保留最初的 baseServerLastReadTime，确保冲突检测以断网前的云端状态为准
  store.put({
    ...record,
    baseServerLastReadTime: existing?.baseServerLastReadTime ?? record.baseServerLastReadTime,
  })
  await txDone(tx)
}

export async function getPendingProgress(bookId: number): Promise<PendingProgressRecord | null> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_PENDING_PROGRESS, 'readonly')
    const record = await reqToPromise<PendingProgressRecord | undefined>(
      tx.objectStore(STORE_PENDING_PROGRESS).get(bookId),
    )
    return record ?? null
  } catch {
    return null
  }
}

export async function listPendingProgress(): Promise<PendingProgressRecord[]> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_PENDING_PROGRESS, 'readonly')
    return await reqToPromise<PendingProgressRecord[]>(tx.objectStore(STORE_PENDING_PROGRESS).getAll())
  } catch {
    return []
  }
}

export async function deletePendingProgress(bookId: number): Promise<void> {
  try {
    const db = await openDB()
    const tx = db.transaction(STORE_PENDING_PROGRESS, 'readwrite')
    tx.objectStore(STORE_PENDING_PROGRESS).delete(bookId)
    await txDone(tx)
  } catch {
    // ignore
  }
}
