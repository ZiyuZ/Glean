import { createRouter, createWebHistory } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import { useSystemStore } from '@/stores/system'
import Bookshelf from '@/views/Bookshelf.vue'
import Discovery from '@/views/Discovery.vue'
import Library from '@/views/Library.vue'
import Login from '@/views/Login.vue'
import Reader from '@/views/Reader.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'bookshelf',
      component: Bookshelf,
      meta: { title: '书架' },
    },
    {
      path: '/discovery',
      name: 'discovery',
      component: Discovery,
      meta: { title: '发现' },
    },
    {
      path: '/library',
      name: 'library',
      component: Library,
      meta: { title: '书库' },
    },
    {
      path: '/reader/:bookId',
      name: 'reader',
      component: Reader,
      meta: { title: '阅读', hideNav: true },
    },
    {
      path: '/login',
      name: 'login',
      component: Login,
      meta: { title: '验证', hideNav: true },
    },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()
  const systemStore = useSystemStore()

  // 确保 Auth 状态已初始化
  if (!authStore.isInitialized) {
    await authStore.init()
  }

  // 如果需要验证且未登录（离线已解锁时允许放行到书架和阅读器）
  if (
    to.name !== 'login' &&
    authStore.isAuthEnabled &&
    !authStore.isAuthenticated &&
    !systemStore.isOfflineUnlocked
  ) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  // 如果已登录但访问登录页
  if (to.name === 'login' && authStore.isAuthenticated) {
    const redirect = to.query.redirect as string
    return redirect || '/'
  }

  document.title = to.meta.title ? `${to.meta.title} - Glean` : 'Glean'
})

export default router
