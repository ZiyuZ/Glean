<script setup lang="ts">
import { ArchiveBoxIcon, BookOpenIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import {
  ArchiveBoxIcon as ArchiveBoxIconSolid,
  BookOpenIcon as BookOpenIconSolid,
  MagnifyingGlassIcon as MagnifyingGlassIconSolid,
} from '@heroicons/vue/24/solid'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { useSystemStore } from '@/stores/system'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()

const navItems = [
  { path: '/', name: '书架', icon: BookOpenIcon, activeIcon: BookOpenIconSolid, offlineAllowed: true },
  {
    path: '/discovery',
    name: '发现',
    icon: MagnifyingGlassIcon,
    activeIcon: MagnifyingGlassIconSolid,
    offlineAllowed: false,
  },
  {
    path: '/library',
    name: '书库',
    icon: ArchiveBoxIcon,
    activeIcon: ArchiveBoxIconSolid,
    offlineAllowed: false,
  },
]

const currentPath = computed(() => route.path)

function navigate(item: (typeof navItems)[number]) {
  if (systemStore.isOfflineMode && !item.offlineAllowed) {
    toast.info(`离线模式下暂不支持访问「${item.name}」`)
    return
  }
  router.push(item.path)
}
</script>

<template>
  <nav class="w-full bg-card/90 backdrop-blur-md border-t border-border pb-[env(safe-area-inset-bottom)]">
    <div class="max-w-5xl mx-auto flex justify-around items-center h-16 px-4">
      <button
        v-for="item in navItems"
        :key="item.path"
        class="flex flex-col items-center justify-center flex-1 h-full active:scale-95 transition-all text-muted-foreground cursor-pointer"
        :class="[
          currentPath === item.path
            ? '!text-foreground font-semibold'
            : systemStore.isOfflineMode && !item.offlineAllowed
              ? 'opacity-35 cursor-not-allowed'
              : 'hover:text-foreground',
        ]"
        @click="navigate(item)"
      >
        <component
          :is="currentPath === item.path ? item.activeIcon : item.icon"
          class="w-[22px] h-[22px] mb-1"
        />
        <span class="text-xs font-medium">{{ item.name }}</span>
      </button>
    </div>
  </nav>
</template>
