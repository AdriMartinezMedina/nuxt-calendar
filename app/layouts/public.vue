<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-canvas">
    <header class="border-b border-default bg-default">
      <div class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:h-16 sm:px-6 lg:px-8">
        <AppLogo />
        <nav class="ml-auto flex items-center gap-2">
          <UButton to="/login" color="neutral" variant="ghost" class="max-sm:hidden">
            {{ t('nav.login') }}
          </UButton>
          <UButton to="/register" class="max-sm:hidden">{{ t('nav.register') }}</UButton>
          <UButton to="/login" color="neutral" variant="outline" class="sm:hidden">
            {{ t('nav.login') }}
          </UButton>
        </nav>
      </div>
    </header>
    <main class="flex flex-1 items-center">
      <slot />
    </main>
  </div>
</template>
