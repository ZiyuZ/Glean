import type { PendingProgressRecord } from '@/utils/offlineDb'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { checkSystemHealth } from '@/api/system'

export interface ProgressSyncConflict {
  pending: PendingProgressRecord
  serverChapterIndex: number | null
  serverChapterOffset: number | null
  serverLastReadTime: number | null
}

export const useSystemStore = defineStore('system', () => {
  const isServerReachable = ref(true)
  const isHealthChecking = ref(false)
  const unavailableReason = ref('无法连接服务器')
  const lastUnavailableAt = ref<number | null>(null)

  // 用户在断网遮罩上通过验证（或无需密码）进入离线模式后为 true
  const isOfflineMode = ref(false)
  const isOfflineUnlocked = ref(false)

  // 重连同步时发现的跨设备进度冲突队列
  const syncConflicts = ref<ProgressSyncConflict[]>([])

  // 是否展示全屏断网遮罩：服务不可用且尚未进入离线模式
  const showUnavailableOverlay = computed(() => !isServerReachable.value && !isOfflineMode.value)

  function markServerReachable() {
    isServerReachable.value = true
    unavailableReason.value = ''
    lastUnavailableAt.value = null
    isOfflineMode.value = false
  }

  function markServerUnreachable(reason = '服务器暂时不可用') {
    if (isServerReachable.value) {
      lastUnavailableAt.value = Date.now()
    }
    isServerReachable.value = false
    unavailableReason.value = reason
  }

  function enterOfflineMode() {
    isOfflineUnlocked.value = true
    isOfflineMode.value = true
  }

  function exitOfflineMode() {
    isOfflineMode.value = false
  }

  function addSyncConflict(conflict: ProgressSyncConflict) {
    const idx = syncConflicts.value.findIndex((c) => c.pending.bookId === conflict.pending.bookId)
    if (idx !== -1) {
      syncConflicts.value[idx] = conflict
    } else {
      syncConflicts.value.push(conflict)
    }
  }

  function shiftSyncConflict() {
    syncConflicts.value.shift()
  }

  async function probeServer() {
    if (isHealthChecking.value) {
      return isServerReachable.value
    }

    isHealthChecking.value = true
    try {
      await checkSystemHealth()
      markServerReachable()
      return true
    } catch {
      markServerUnreachable('无法连接到服务器，请稍后重试')
      return false
    } finally {
      isHealthChecking.value = false
    }
  }

  return {
    isServerReachable,
    isHealthChecking,
    unavailableReason,
    lastUnavailableAt,
    isOfflineMode,
    isOfflineUnlocked,
    showUnavailableOverlay,
    syncConflicts,
    markServerReachable,
    markServerUnreachable,
    enterOfflineMode,
    exitOfflineMode,
    addSyncConflict,
    shiftSyncConflict,
    probeServer,
  }
})
