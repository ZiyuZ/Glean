import type { ProgressSyncConflict } from '@/stores/system'
import { toast } from 'vue-sonner'
import * as api from '@/api'
import { useSystemStore } from '@/stores/system'
import { deletePendingProgress, listPendingProgress, updateCachedBookProgress } from '@/utils/offlineDb'

let isSyncing = false

/**
 * 重连后同步所有离线期间产生的进度
 * - 服务端未变动（或无进度）：静默覆盖并提示
 * - 服务端在另一台设备上被修改过：加入冲突队列，交由弹窗让用户选择
 */
export async function syncPendingProgress(): Promise<number> {
  if (isSyncing) return 0

  isSyncing = true
  const systemStore = useSystemStore()
  let syncedCount = 0

  try {
    const pendings = await listPendingProgress()
    if (pendings.length === 0) return 0

    for (const pending of pendings) {
      try {
        const serverBook = await api.getBook(pending.bookId)

        // 如果服务端进度已经和本地完全一致，直接清理待同步记录
        if (
          serverBook.chapter_index === pending.chapterIndex &&
          serverBook.chapter_offset === pending.chapterOffset
        ) {
          await deletePendingProgress(pending.bookId)
          continue
        }

        // 判断服务端是否被其他设备更新过
        const serverChanged =
          serverBook.last_read_time !== null &&
          pending.baseServerLastReadTime !== null &&
          Math.abs(serverBook.last_read_time - pending.baseServerLastReadTime) > 2

        if (serverChanged && serverBook.chapter_index !== null) {
          systemStore.addSyncConflict({
            pending,
            serverChapterIndex: serverBook.chapter_index,
            serverChapterOffset: serverBook.chapter_offset,
            serverLastReadTime: serverBook.last_read_time,
          })
          continue
        }

        // 无冲突：直接同步到服务端
        const updated = await api.updateProgress(pending.bookId, {
          chapter_index: pending.chapterIndex,
          chapter_offset: pending.chapterOffset,
        })
        await updateCachedBookProgress(
          pending.bookId,
          pending.chapterIndex,
          pending.chapterOffset,
          updated.last_read_time,
        )
        await deletePendingProgress(pending.bookId)
        syncedCount++
      } catch (err) {
        console.error(`Failed to sync progress for book ${pending.bookId}:`, err)
      }
    }

    if (syncedCount > 0) {
      toast.success(`已同步 ${syncedCount} 本书的离线阅读进度`)
    }
  } finally {
    isSyncing = false
  }

  return syncedCount
}

/**
 * 解决单条进度同步冲突
 */
export async function resolveSyncConflict(
  conflict: ProgressSyncConflict,
  choice: 'local' | 'server',
): Promise<void> {
  const { pending } = conflict

  if (choice === 'local') {
    const updated = await api.updateProgress(pending.bookId, {
      chapter_index: pending.chapterIndex,
      chapter_offset: pending.chapterOffset,
    })
    await updateCachedBookProgress(
      pending.bookId,
      pending.chapterIndex,
      pending.chapterOffset,
      updated.last_read_time,
    )
    toast.success(`已保留《${pending.bookTitle}》本地进度`)
  } else {
    if (conflict.serverChapterIndex !== null) {
      await updateCachedBookProgress(
        pending.bookId,
        conflict.serverChapterIndex,
        conflict.serverChapterOffset ?? 0,
        conflict.serverLastReadTime,
      )
    }
    toast.info(`已保留《${pending.bookTitle}》云端进度`)
  }

  await deletePendingProgress(pending.bookId)
}
