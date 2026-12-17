<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Toaster } from 'vue-sonner'
import BottomNav from '@/components/layout/BottomNav.vue'
import PWABadge from '@/components/layout/PWABadge.vue'
import ServiceUnavailableOverlay from '@/components/layout/ServiceUnavailableOverlay.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import Button from '@/components/ui/Button.vue'
import { useAuthStore } from '@/stores/auth'
import { useBooksStore } from '@/stores/books'
import { useSystemStore } from '@/stores/system'
import { resolveSyncConflict, syncPendingProgress } from '@/utils/offlineSync'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const booksStore = useBooksStore()
const systemStore = useSystemStore()

const showNav = computed(
  () => !route.meta.hideNav && (systemStore.isServerReachable || systemStore.isOfflineMode),
)

const activeConflict = computed(() => systemStore.syncConflicts[0] ?? null)
const resolvingConflict = ref(false)

let healthProbeTimer: number | null = null
let lastProbeAt = 0
const HEALTHY_PROBE_INTERVAL = 30000
const UNHEALTHY_PROBE_INTERVAL = 3000

function handleUnauthorized() {
  authStore.logout()
  router.push('/login')
}

function handleServerUnreachable(event: Event) {
  const detail = (event as CustomEvent<{ reason?: string }>).detail
  systemStore.markServerUnreachable(detail?.reason || '服务器暂时不可用')
}

function retryConnection() {
  void systemStore.probeServer()
}

function handleEnterOffline() {
  systemStore.enterOfflineMode()
  if (route.path !== '/' && !route.path.startsWith('/reader/')) {
    router.push('/')
  } else if (route.path === '/') {
    void booksStore.fetchBooks()
  }
}

async function handleConflictChoice(choice: 'local' | 'server') {
  if (!activeConflict.value || resolvingConflict.value) return

  resolvingConflict.value = true
  try {
    await resolveSyncConflict(activeConflict.value, choice)
    systemStore.shiftSyncConflict()
    if (route.path === '/') {
      void booksStore.fetchBooks()
    }
  } finally {
    resolvingConflict.value = false
  }
}

function triggerImmediateProbe() {
  if (!navigator.onLine) {
    handleOffline()
    return
  }
  const now = Date.now()
  if (now - lastProbeAt < 1000) {
    return
  }
  lastProbeAt = now
  void systemStore.probeServer()
}

function handleOffline() {
  systemStore.markServerUnreachable('网络已断开，无法连接服务器')
}

function handleOnline() {
  triggerImmediateProbe()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && navigator.onLine) {
    if (systemStore.isServerReachable) {
      void syncPendingProgress()
    } else {
      triggerImmediateProbe()
    }
  }
}

function scheduleNextProbe() {
  const nextInterval = systemStore.isServerReachable ? HEALTHY_PROBE_INTERVAL : UNHEALTHY_PROBE_INTERVAL

  healthProbeTimer = window.setTimeout(async () => {
    if (!navigator.onLine) {
      handleOffline()
      scheduleNextProbe()
      return
    }

    await systemStore.probeServer()
    scheduleNextProbe()
  }, nextInterval)
}

function startHealthProbe() {
  if (healthProbeTimer !== null) {
    window.clearTimeout(healthProbeTimer)
  }
  scheduleNextProbe()
}

function stopHealthProbe() {
  if (healthProbeTimer !== null) {
    window.clearTimeout(healthProbeTimer)
    healthProbeTimer = null
  }
}

watch(
  () => systemStore.isServerReachable,
  async (reachable, previous) => {
    if (reachable && previous === false) {
      await syncPendingProgress()
      // 如果用户正在阅读器内，静默恢复在线而不强制刷新中断阅读
      if (route.name !== 'reader') {
        void booksStore.fetchBooks()
      }
    }
  },
)

onMounted(() => {
  window.addEventListener('auth:unauthorized', handleUnauthorized)
  window.addEventListener('server:unreachable', handleServerUnreachable)
  window.addEventListener('server:probe-health', triggerImmediateProbe)
  window.addEventListener('offline', handleOffline)
  window.addEventListener('online', handleOnline)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  if (!navigator.onLine) {
    handleOffline()
  } else {
    void systemStore.probeServer().then((ok) => {
      if (ok) {
        void syncPendingProgress()
      }
    })
  }
  startHealthProbe()
})

onUnmounted(() => {
  window.removeEventListener('auth:unauthorized', handleUnauthorized)
  window.removeEventListener('server:unreachable', handleServerUnreachable)
  window.removeEventListener('server:probe-health', triggerImmediateProbe)
  window.removeEventListener('offline', handleOffline)
  window.removeEventListener('online', handleOnline)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  stopHealthProbe()
})
</script>

<template>
  <Toaster
    position="bottom-center"
    :offset="{ bottom: 'calc(4rem + env(safe-area-inset-bottom, 0px) + 12px)' }"
    :mobile-offset="{ bottom: 'calc(4rem + 12px)' }"
  />
  <div class="fixed inset-0 w-full flex flex-col overflow-hidden bg-background text-foreground">
    <div class="flex-1 min-h-0 w-full relative">
      <router-view v-slot="{ Component }">
        <transition name="page-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </div>
    <BottomNav v-if="showNav" class="flex-shrink-0" />
    <PWABadge />
    <ServiceUnavailableOverlay
      v-if="systemStore.showUnavailableOverlay"
      :checking="systemStore.isHealthChecking"
      :reason="systemStore.unavailableReason"
      @retry="retryConnection"
      @enter-offline="handleEnterOffline"
    />

    <!-- Progress Sync Conflict Modal -->
    <BaseModal
      :show="Boolean(activeConflict)"
      title="检测到多端阅读进度冲突"
      @close="handleConflictChoice('server')"
    >
      <div v-if="activeConflict" class="space-y-4">
        <p class="text-sm text-gray-600 dark:text-gray-300 leading-6">
          《<span class="font-medium text-gray-900 dark:text-white">{{
            activeConflict.pending.bookTitle
          }}</span
          >》在离线期间同时在其他设备上有阅读更新，请选择要保留的进度：
        </p>

        <div class="grid grid-cols-2 gap-3 text-sm">
          <div
            class="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/60 dark:bg-blue-950/30 p-3"
          >
            <p class="text-xs text-blue-600 dark:text-blue-400 font-medium mb-1">本地离线进度</p>
            <p class="font-semibold text-gray-900 dark:text-white tabular-nums">
              第 {{ activeConflict.pending.chapterIndex + 1 }} 章
            </p>
          </div>
          <div
            class="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 p-3"
          >
            <p class="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">云端最新进度</p>
            <p class="font-semibold text-gray-900 dark:text-white tabular-nums">
              第 {{ (activeConflict.serverChapterIndex ?? 0) + 1 }} 章
            </p>
          </div>
        </div>

        <div class="flex gap-2.5 pt-1">
          <Button
            variant="outline"
            :disabled="resolvingConflict"
            class="flex-1"
            @click="handleConflictChoice('server')"
          >
            保留云端
          </Button>
          <Button :disabled="resolvingConflict" class="flex-1" @click="handleConflictChoice('local')">
            同步本地
          </Button>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<style>
/* 全局样式 */
* {
  box-sizing: border-box;
}

body {
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei',
    'Helvetica Neue', Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* 滚动条样式 */
::-webkit-scrollbar {
  width: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

/* 暗色模式滚动条 */
.dark ::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
}

.dark ::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}
</style>
