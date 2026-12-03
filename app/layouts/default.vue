<script setup lang="ts">
const { t, locale, locales, setLocale } = useI18n()
const { user, fetch: refreshSession } = useUserSession()

const { $pwa } = useNuxtApp()

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  // Los datos cacheados para uso sin conexión son privados: se eliminan al salir.
  if ('caches' in window) await Promise.all((await caches.keys()).map((key) => caches.delete(key)))
  await refreshSession()
  await navigateTo('/login')
}

const menu = computed(() => [
  [{ label: user.value?.email ?? '', type: 'label' as const }],
  ...($pwa?.showInstallPrompt && !$pwa.isPWAInstalled
    ? [[{ label: t('pwa.install'), icon: 'i-lucide-download', onSelect: () => $pwa.install() }]]
    : []),
  (locales.value as { code: 'es' | 'en'; name: string }[]).map((item) => ({
    label: item.name,
    icon: locale.value === item.code ? 'i-lucide-check' : 'i-lucide-languages',
    onSelect: () => setLocale(item.code),
  })),
  [{ label: t('nav.logout'), icon: 'i-lucide-log-out', onSelect: logout }],
])
</script>

<template>
  <div class="min-h-dvh bg-default">
    <header class="sticky top-0 z-10 border-b border-default bg-default/90 backdrop-blur">
      <UContainer class="flex h-14 items-center justify-between gap-3">
        <NuxtLink to="/calendars" class="flex items-center gap-2 font-semibold">
          <UIcon name="i-lucide-calendar-days" class="size-5 text-primary" />
          <span class="hidden sm:inline">{{ t('app.name') }}</span>
        </NuxtLink>
        <nav class="flex items-center gap-1" :aria-label="t('nav.calendars')">
          <UButton to="/calendars" variant="ghost" color="neutral" icon="i-lucide-layout-list">
            {{ t('nav.calendars') }}
          </UButton>
          <UDropdownMenu :items="menu">
            <UButton
              variant="ghost"
              color="neutral"
              icon="i-lucide-user-round"
              :aria-label="user?.name"
              data-testid="user-menu"
            />
          </UDropdownMenu>
        </nav>
      </UContainer>
    </header>
    <AppOfflineBanner />
    <UContainer as="main" class="py-6 sm:py-8">
      <slot />
    </UContainer>
  </div>
</template>
