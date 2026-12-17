<script setup lang="ts">
import type { CachedBookRecord } from '@/utils/offlineDb'
import { BookOpenIcon, LockClosedIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useSystemStore } from '@/stores/system'
import { hasOfflinePasswordHash, verifyOfflinePassword } from '@/utils/offlineAuth'
import { listCachedBooks } from '@/utils/offlineDb'

interface Props {
  checking: boolean
  reason?: string
}

withDefaults(defineProps<Props>(), {
  reason: '服务器暂时不可用',
})

const emit = defineEmits<{
  retry: []
  enterOffline: []
}>()

const authStore = useAuthStore()
const systemStore = useSystemStore()

const cachedBooks = ref<CachedBookRecord[]>([])
const password = ref('')
const passwordError = ref('')
const verifying = ref(false)
const hasLocalHash = ref(false)

const needsPasswordUnlock = computed(() => authStore.isAuthEnabled && !systemStore.isOfflineUnlocked)

onMounted(async () => {
  hasLocalHash.value = hasOfflinePasswordHash()
  cachedBooks.value = await listCachedBooks()
})

function handleRetry() {
  emit('retry')
}

async function handleOfflineUnlock() {
  if (!needsPasswordUnlock.value) {
    emit('enterOffline')
    return
  }

  if (!password.value.trim()) {
    passwordError.value = '请输入访问密码'
    return
  }

  verifying.value = true
  passwordError.value = ''
  try {
    const ok = await verifyOfflinePassword(password.value)
    if (ok) {
      password.value = ''
      emit('enterOffline')
    } else {
      passwordError.value = '密码不正确，请重试'
    }
  } finally {
    verifying.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 backdrop-blur-md p-6">
    <div
      class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/95 p-6 text-slate-100 shadow-2xl"
    >
      <div class="mb-3 flex items-center gap-3">
        <div class="h-3 w-3 rounded-full bg-amber-400" />
        <h2 class="text-xl font-semibold tracking-wide">服务不可用</h2>
      </div>

      <p class="text-sm leading-6 text-slate-300">
        {{ reason }}
      </p>

      <button
        class="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="checking"
        @click="handleRetry"
      >
        {{ checking ? '检测中...' : '重试连接' }}
      </button>

      <!-- Offline Reading Entry -->
      <div class="mt-5 pt-5 border-t border-white/10">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2 text-sm font-medium text-slate-200">
            <BookOpenIcon class="w-4 h-4 text-emerald-400" />
            <span>离线阅读</span>
          </div>
          <span class="text-xs text-slate-400 tabular-nums"> 已缓存 {{ cachedBooks.length }} 本书 </span>
        </div>

        <template v-if="cachedBooks.length === 0">
          <p class="text-xs text-slate-400 leading-5">
            本地暂无已缓存的书籍。联网后打开任意书籍，系统会自动缓存后续章节供离线阅读。
          </p>
        </template>

        <template v-else-if="needsPasswordUnlock">
          <template v-if="hasLocalHash">
            <form class="space-y-3" @submit.prevent="handleOfflineUnlock">
              <div class="relative">
                <LockClosedIcon class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  v-model="password"
                  type="password"
                  placeholder="输入访问密码进入离线书架"
                  class="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60 focus:border-emerald-400"
                />
              </div>
              <p v-if="passwordError" class="text-xs text-rose-400">
                {{ passwordError }}
              </p>
              <button
                type="submit"
                :disabled="verifying"
                class="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white transition disabled:opacity-60"
              >
                {{ verifying ? '验证中...' : '验证并进入离线书架' }}
              </button>
            </form>
          </template>
          <p v-else class="text-xs text-slate-400 leading-5">
            尚未在本地记录离线验证信息，请先联网登录一次以启用离线解锁。
          </p>
        </template>

        <template v-else>
          <button
            class="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white transition"
            @click="handleOfflineUnlock"
          >
            进入离线书架
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
