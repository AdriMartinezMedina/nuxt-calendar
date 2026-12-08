<script setup lang="ts">
import { ACCENT_SWATCHES } from '~~/shared/constants'

const { t, locale, locales, setLocale } = useI18n()
const { preferences } = usePreferences()
// Con «Tinta», el negro no se vería en modo oscuro: el avatar usa un gris medio.
const avatarColor = computed(() =>
  preferences.value.accent === 'ink' ? '#78716c' : ACCENT_SWATCHES[preferences.value.accent],
)
const { user, fetch: refreshSession } = useUserSession()

const { $pwa } = useNuxtApp()
const colorMode = useColorMode()

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  // Los datos cacheados para uso sin conexión son privados: se eliminan al salir.
  if ('caches' in window) await Promise.all((await caches.keys()).map((key) => caches.delete(key)))
  await refreshSession()
  await navigateTo('/login')
}

const menu = computed(() => [
  [{ label: user.value?.email ?? '', type: 'label' as const }],
  [
    {
      label: t('nav.account'),
      icon: 'i-lucide-user-cog',
      to: '/account',
      'data-testid': 'menu-account',
    },
    // En móvil y tablet no se ve la barra de navegación: el panel se abre desde el menú.
    ...(user.value?.isAdmin
      ? [
          {
            label: t('nav.admin'),
            icon: 'i-lucide-shield',
            to: '/admin',
            'data-testid': 'menu-admin',
          },
        ]
      : []),
    {
      label: t(colorMode.value === 'dark' ? 'nav.lightMode' : 'nav.darkMode'),
      icon: colorMode.value === 'dark' ? 'i-lucide-sun' : 'i-lucide-moon',
      onSelect: () => {
        colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
      },
    },
  ],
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
  <div class="min-h-dvh bg-canvas">
    <header class="sticky top-0 z-30 border-b border-default bg-default/95 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:h-16 sm:px-6 lg:px-8">
        <AppLogo to="/calendars" name-class="hidden sm:inline" />
        <nav class="ml-6 hidden lg:flex" :aria-label="t('nav.calendars')">
          <UButton
            to="/calendars"
            variant="ghost"
            color="neutral"
            icon="i-lucide-layout-grid"
            active-class="bg-elevated text-highlighted"
            exact
          >
            {{ t('nav.calendars') }}
          </UButton>
          <UButton
            v-if="user?.isAdmin"
            to="/admin"
            variant="ghost"
            color="neutral"
            icon="i-lucide-shield"
            active-class="bg-elevated text-highlighted"
            data-testid="nav-admin"
          >
            {{ t('nav.admin') }}
          </UButton>
        </nav>
        <UDropdownMenu :items="menu" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            class="ml-auto min-h-11 gap-1.5 rounded-full p-1.5 sm:pr-2.5"
            :aria-label="t('nav.userMenu', { name: user?.name ?? '' })"
            data-testid="user-menu"
          >
            <MemberAvatar :name="user?.name ?? '?'" :color="avatarColor" />
            <UIcon name="i-lucide-chevron-down" class="hidden size-4 text-muted sm:block" />
          </UButton>
        </UDropdownMenu>
      </div>
    </header>
    <AppOfflineBanner />
    <main class="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-12 lg:px-8">
      <slot />
    </main>
  </div>
</template>
