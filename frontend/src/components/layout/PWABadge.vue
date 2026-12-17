<script setup lang="ts">
import { ArrowPathIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { onMounted, onUnmounted, ref } from 'vue'
import Button from '@/components/ui/Button.vue'

const CHECK_INTERVAL_MS = 30 * 60 * 1000 // 每 30 分钟检查一次
const updating = ref(false)
let swRegistration: ServiceWorkerRegistration | null = null
let checkTimer: number | null = null

async function checkForUpdate() {
  if (!swRegistration || !navigator.onLine) return
  try {
    await swRegistration.update()
  } catch {
    // 忽略网络抖动
  }
}

const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return
    swRegistration = registration
    void checkForUpdate()
    if (checkTimer !== null) window.clearInterval(checkTimer)
    checkTimer = window.setInterval(() => {
      void checkForUpdate()
    }, CHECK_INTERVAL_MS)
  },
})

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void checkForUpdate()
  }
}

async function applyUpdate() {
  if (updating.value) return
  updating.value = true
  try {
    await updateServiceWorker(true)
  } finally {
    updating.value = false
  }
}

function dismiss() {
  needRefresh.value = false
}

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (checkTimer !== null) {
    window.clearInterval(checkTimer)
    checkTimer = null
  }
})
</script>

<template>
  <transition
    enter-active-class="transition duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
    enter-from-class="-translate-y-4 opacity-0"
    enter-to-class="translate-y-0 opacity-100"
    leave-active-class="transition duration-180 ease-in"
    leave-from-class="translate-y-0 opacity-100"
    leave-to-class="-translate-y-4 opacity-0"
  >
    <div
      v-if="needRefresh"
      role="alert"
      class="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] inset-x-4 sm:left-auto sm:right-4 sm:w-80 z-[70] rounded-2xl border border-border bg-card/95 backdrop-blur-md p-3.5 shadow-xl text-card-foreground"
    >
      <div class="flex items-start gap-3">
        <div
          class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground"
        >
          <ArrowPathIcon class="h-4 w-4" :class="{ 'animate-spin': updating }" />
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-semibold text-foreground">发现新版本</p>
          <p class="mt-0.5 text-xs text-muted-foreground">刷新即可体验最新功能与优化</p>
          <div class="mt-2.5 flex items-center gap-2">
            <Button size="sm" :disabled="updating" @click="applyUpdate">
              {{ updating ? '更新中...' : '立即更新' }}
            </Button>
            <Button variant="ghost" size="sm" @click="dismiss"> 稍后 </Button>
          </div>
        </div>
        <button
          type="button"
          class="rounded-full p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
          @click="dismiss"
        >
          <XMarkIcon class="h-4 w-4" />
        </button>
      </div>
    </div>
  </transition>
</template>
